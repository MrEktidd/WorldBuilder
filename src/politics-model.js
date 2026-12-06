import {toUV} from './geo.js';

export const POLITICS_VERSION = 1;
const activeRecord = record => Number.isInteger(record?.i) && record.i > 0 && !record.removed;
const isPoint = point => Array.isArray(point) && Number.isFinite(point[0]) && Number.isFinite(point[1]);

export function importPolitics(pack, position, width, height) {
  const stateRecords = (pack.states ?? []).filter(activeRecord);
  const burgRecords = (pack.burgs ?? []).filter(activeRecord);
  if (!stateRecords.length && !burgRecords.length) return null;

  const cells = new Map(pack.cells.map((cell, index) => [cell.i ?? index, cell]));
  const slots = new Map(stateRecords.map((state, index) => [state.i, index + 1]));
  const capitals = new Set(stateRecords.map(state => state.capital));
  const burgs = burgRecords.map(source => {
    const point = [source.x, source.y];
    const cell = cells.get(source.cell);
    const location = isPoint(point) ? point : cell?.p;
    return {
      id: source.i,
      name: source.name || 'Burg ' + source.i,
      position: isPoint(location) ? position(location) : null,
      stateId: source.state ?? cell?.state,
      capital: Boolean(source.capital) || capitals.has(source.i),
      source
    };
  });
  const burgById = new Map(burgs.map(burg => [burg.id, burg]));
  const edges = new Map();
  const firstCell = new Map();
  const area = new Map();
  const vertexCount = pack.vertices.length;
  const ownership = new Uint16Array(stateRecords.length ? width * height : 0);

  for (const cell of pack.cells) {
    if (cell.h < 20 || !slots.has(cell.state)) continue;
    if (isPoint(cell.p) && !firstCell.has(cell.state)) firstCell.set(cell.state, cell.p);
    area.set(cell.state, (area.get(cell.state) ?? 0) + (cell.area || 1));
    for (let index = 0; index < cell.v.length; index++) {
      const a = cell.v[index];
      const b = cell.v[(index + 1) % cell.v.length];
      if (a === b || !isPoint(pack.vertices[a]?.p) || !isPoint(pack.vertices[b]?.p)) continue;
      const key = Math.min(a, b) * vertexCount + Math.max(a, b);
      if (!edges.has(key)) edges.set(key, {a, b, state: cell.state});
      else if (edges.get(key)?.state === cell.state) edges.set(key, null);
    }
  }

  const boundaries = [];
  for (const edge of edges.values()) {
    if (!edge) continue;
    boundaries.push(...position(pack.vertices[edge.a].p), ...position(pack.vertices[edge.b].p));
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
    model: {version: POLITICS_VERSION, width, height, states, burgs, ownership, boundaries: Float32Array.from(boundaries)}
  };
}

export function stateAt(model, lon, lat) {
  if (!model?.ownership.length) return null;
  const [u, v] = toUV(lon, lat);
  const x = Math.min(model.width - 1, Math.floor(u * model.width));
  const y = Math.min(model.height - 1, Math.floor(v * model.height));
  return model.states[model.ownership[y * model.width + x] - 1] ?? null;
}

export function labelKey({type, record}) {
  return type + ':' + record.id;
}

const placementKey = worldKey => 'worldbuilder.labelPositions.v1.' + worldKey;

export function loadLabelPositions(worldKey) {
  try {
    const entries = JSON.parse(localStorage.getItem(placementKey(worldKey))) ?? [];
    return new Map(entries.filter(([key, point]) => /^(state|burg):\d+$/.test(key) &&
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
