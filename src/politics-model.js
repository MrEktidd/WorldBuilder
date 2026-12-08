import {toUV} from './geo.js';

export const POLITICS_VERSION = 1;
const activeRecord = record => Number.isInteger(record?.i) && record.i > 0 && !record.removed;
const isPoint = point => Array.isArray(point) && Number.isFinite(point[0]) && Number.isFinite(point[1]);

export function importPolitics(pack, position, width, height) {
  const stateRecords = Array.isArray(pack.states)?pack.states.filter(activeRecord):[];
  const burgRecords = Array.isArray(pack.burgs)?pack.burgs.filter(activeRecord):[];
  if (!stateRecords.length && !burgRecords.length) return null;

  const cells = new Map(pack.cells.map((cell, index) => [cell.i ?? index, cell]));
  const vertices = pack.vertices.some((vertex,index)=>vertex?.i!=null&&vertex.i!==index)?
    new Map(pack.vertices.map((vertex,index)=>[vertex?.i??index,index])):null;
  const vertexIndex = id => vertices ? vertices.get(id) : id;
  const point = index => pack.vertices[index]?.p;
  const slots = new Map(stateRecords.map((state, index) => [state.i, index + 1]));
  const capitals = new Map(stateRecords.map(state => [state.capital, state.i]));
  const burgs = burgRecords.map(source => {
    const point = [source.x, source.y];
    const cell = cells.get(source.cell);
    const location = isPoint(point) ? point : cell?.p;
    return {
      id: source.i,
      name: source.name || 'Burg ' + source.i,
      position: isPoint(location) ? position(location) : null,
      stateId: source.state ?? cell?.state ?? capitals.get(source.i),
      provinceId: source.province ?? cell?.province,
      cultureId: source.culture ?? cell?.culture,
      religionId: source.religion ?? cell?.religion,
      capital: Boolean(source.capital) || capitals.has(source.i),
      source
    };
  });
  const burgById = new Map(burgs.map(burg => [burg.id, burg]));
  const edges = new Map();
  const firstCell = new Map();
  const area = new Map();
  const ownership = new Uint16Array(stateRecords.length ? width * height : 0);

  for (const cell of pack.cells) {
    if (cell.h < 20 || !slots.has(cell.state)) continue;
    if (isPoint(cell.p) && !firstCell.has(cell.state)) firstCell.set(cell.state, cell.p);
    area.set(cell.state, (area.get(cell.state) ?? 0) + (cell.area || 1));
    for (let index = 0; index < (cell.v?.length??0); index++) {
      const a=vertexIndex(cell.v[index]);
      const b=vertexIndex(cell.v[(index+1)%cell.v.length]);
      if(a===b||!isPoint(point(a))||!isPoint(point(b)))continue;
      const key=Math.min(a,b)*pack.vertices.length+Math.max(a,b);
      if (!edges.has(key)) edges.set(key, {a, b, state: cell.state});
      else {
        const edge = edges.get(key);
        if (edge?.state === cell.state) edges.set(key, null);
        else if (edge) edge.neighbor = cell.state;
      }
    }
  }

  const boundaries = [], boundaryOwners = [];
  for (const edge of edges.values()) {
    if (!edge) continue;
    boundaries.push(...position(point(edge.a)), ...position(point(edge.b)));
    boundaryOwners.push(edge.state, edge.neighbor ?? 0);
  }

  const states = stateRecords.map(source => {
    const center = cells.get(source.center)?.p;
    const point = [source.pole, center].find(isPoint);
    const fallback = firstCell.get(source.i);
    return {
      id: source.i,
      name: source.name || source.fullName || 'State ' + source.i,
      position: point ? position(point) : burgById.get(source.capital)?.position ?? (fallback ? position(fallback) : null),
      area: area.get(source.i) ?? 0,
      source
    };
  });

  return {
    slots,
    model: {version: POLITICS_VERSION, width, height, states, burgs, ownership, settlementCoverage:Array.isArray(pack.burgs), boundaries: Float32Array.from(boundaries), boundaryOwners}
  };
}

export function importPoliticalDetails(model, settings, pack) {
  // Azgaar scales rural population once and urban population by both factors.
  const population = settings.options?.map?.units?.population;
  const rate = Number(population?.scale ?? settings.populationRate);
  const urbanization = Number(population?.urbanization?.rate ?? settings.urbanization);
  if (Number.isFinite(rate) && rate > 0) model.ruralPopulationScale = rate;
  const urbanScale = rate * urbanization;
  if (Number.isFinite(urbanScale) && urbanScale > 0 && rate > 0) model.populationScale = urbanScale;
  for (const kind of ['cultures', 'religions']) {
    if (!Array.isArray(pack[kind])) continue;
    model[kind] = Object.fromEntries(pack[kind].filter(record =>
      activeRecord(record) && typeof record.name === 'string').map(record => [record.i, record.name]));
  }
}

export function stateAt(model, lon, lat) {
  if (!model?.ownership.length) return null;
  const [u, v] = toUV(lon, lat);
  const x = Math.min(model.width - 1, Math.floor(u * model.width));
  const y = Math.min(model.height - 1, Math.floor(v * model.height));
  return model.states[model.ownership[y * model.width + x] - 1] ?? null;
}

export function boundaryOwnerIds(model, index) {
  if (model.boundaryOwners?.length === model.boundaries.length / 2) {
    return model.boundaryOwners.slice(index / 2, index / 2 + 2);
  }
  // Older project caches have the edges but no owner IDs. Resolve the two
  // sides against the same ownership grid used for atlas picking.
  const [lon, lat, endLon, endLat] = model.boundaries.subarray(index, index + 4);
  const dx = (endLon - lon) * model.width / 360;
  const dy = (endLat - lat) * model.height / 180;
  const length = Math.hypot(dx, dy);
  if (!length) return [];
  const nx = -dy / length * 360 / model.width;
  const ny = dx / length * 180 / model.height;
  for (const offset of [.85, 1.75]) {
    for (const t of [.5, .25, .75]) {
      const x = lon + (endLon - lon) * t, y = lat + (endLat - lat) * t;
      const left = stateAt(model, x + nx * offset, y + ny * offset)?.id ?? 0;
      const right = stateAt(model, x - nx * offset, y - ny * offset)?.id ?? 0;
      if (left !== right) return [left, right];
    }
  }
  return [];
}

export function labelKey({type, record}) {
  return type + ':' + record.id;
}

const placementKey = worldKey => 'worldbuilder.labelPositions.v1.' + worldKey;

export function loadLabelPositions(worldKey) {
  try {
    const entries = JSON.parse(localStorage.getItem(placementKey(worldKey))) ?? [];
    return new Map(entries.filter(([key, point]) => /^(?:state:\d+|burg:(?:\d+|wb-[a-f0-9-]{36}))$/.test(key) &&
      isPoint(point) && Math.abs(point[0]) <= 180 && Math.abs(point[1]) <= 90));
  } catch {
    return new Map();
  }
}

export function saveLabelPositions(worldKey, positions) {
  try {
    const key = placementKey(worldKey);
    if (positions.size) localStorage.setItem(key, JSON.stringify([...positions]));
    else localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
