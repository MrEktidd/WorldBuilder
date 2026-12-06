import {project} from './geo.js';
import {vector} from './planet-model.js';
import {labelKey} from './politics-model.js?v=0.1.71';

const within = (x, y, box) => x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
const labelFont = size => `600 ${size}px Spectral, Georgia, serif`;
const labelText = (record, type) => type === 'state' ? record.name.toLocaleUpperCase() : record.name;

function sphericalEdges(boundaries) {
  const result = [];
  for (let index = 0; index < boundaries.length; index += 4) {
    const [lon, lat, endLon, endLat] = boundaries.subarray(index, index + 4);
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(endLon - lon), Math.abs(endLat - lat)) / 2));
    let start = vector({lon, lat});
    for (let step = 1; step <= steps; step++) {
      const fraction = step / steps;
      const end = vector({lon: lon + (endLon - lon) * fraction, lat: lat + (endLat - lat) * fraction});
      result.push(...start, ...end);
      start = end;
    }
  }
  return Float32Array.from(result);
}

function drawBoundaries(context, edges, width, height, view) {
  const a = Math.cos(view.yaw), b = Math.sin(view.yaw);
  const c = Math.cos(view.pitch), s = Math.sin(view.pitch);
  const limb = 1 / view.distance;
  const cameraPoint = index => {
    const x = edges[index], y = edges[index + 1], z = edges[index + 2];
    const depth = b * x + a * z;
    return [a * x - b * z, c * y - s * depth, s * y + c * depth];
  };
  const clip = (outside, inside) => {
    const fraction = (limb - outside[2]) / (inside[2] - outside[2]);
    for (let axis = 0; axis < 2; axis++) outside[axis] += (inside[axis] - outside[axis]) * fraction;
    outside[2] = limb;
  };
  const screen = ([x, y, z]) => {
    const scale = height / (.96 * (view.distance - z));
    return [width / 2 + x * scale, height / 2 - y * scale];
  };

  context.beginPath();
  for (let index = 0; index < edges.length; index += 6) {
    const start = cameraPoint(index);
    const end = cameraPoint(index + 3);
    if (start[2] < limb && end[2] < limb) continue;
    if (start[2] < limb) clip(start, end);
    if (end[2] < limb) clip(end, start);
    const [x1, y1] = screen(start), [x2, y2] = screen(end);
    if (Math.max(x1, x2) < 0 || Math.min(x1, x2) > width ||
        Math.max(y1, y2) < 0 || Math.min(y1, y2) > height) continue;
    context.moveTo(x1, y1);
    context.lineTo(x2, y2);
  }
  context.lineCap = 'round';
  context.strokeStyle = '#111922b8';
  context.lineWidth = 2.6;
  context.stroke();
  context.strokeStyle = '#f4e8c5c2';
  context.lineWidth = 1.05;
  context.stroke();
}

function drawMarker(context, record, {x, y}, selected) {
  context.beginPath();
  if (record.capital) {
    context.moveTo(x, y - 5);
    context.lineTo(x + 5, y);
    context.lineTo(x, y + 5);
    context.lineTo(x - 5, y);
    context.closePath();
  } else context.arc(x, y, 2.8, 0, 2 * Math.PI);
  context.fillStyle = selected ? '#a8f4e1' : '#fff3cf';
  context.strokeStyle = '#111922';
  context.lineWidth = 1.5;
  context.fill();
  context.stroke();
}

export class PoliticsOverlay {
  constructor(canvas, onFontReady) {
    this.canvas = canvas;
    this.context = canvas.getContext('2d');
    this.onFontReady = onFontReady;
    this.setModel(null);
  }

  setModel(model, positions = new Map()) {
    this.model = model;
    this.positions = positions;
    this.preview = null;
    this.selected = null;
    this.key = null;
    this.hits = [];
    this.edges = sphericalEdges(model?.boundaries ?? new Float32Array());
    this.states = [...(model?.states ?? [])].sort((a, b) => b.area - a.area);
    this.burgs = [...(model?.burgs ?? [])].sort((a, b) =>
      Number(b.capital) - Number(a.capital) || (b.source.population || 0) - (a.source.population || 0));
    this.stateById = new Map(this.states.map(state => [state.id, state]));
    this.burgById = new Map(this.burgs.map(burg => [burg.id, burg]));
    if (model) {
      const text = this.states.map(state => labelText(state, 'state')).concat(this.burgs.map(burg => burg.name)).join(' ');
      this.canvas.ownerDocument.fonts.load('600 12px Spectral', text).then(() => {
        if (this.model !== model) return;
        this.key = null;
        this.onFontReady();
      }).catch(() => {}); // The serif fallback remains available if a font cannot load.
    }
  }

  hit(x, y) {
    if (this.canvas.hidden) return null;
    return this.hits.find(hit => hit.marker && Math.hypot(x - hit.marker.x, y - hit.marker.y) < 8) ??
      this.labelHit(x, y);
  }

  labelHit(x, y) {
    if (this.canvas.hidden) return null;
    return this.hits.find(hit => hit.box && within(x, y, hit.box)) ?? null;
  }

  placement(place) {
    return this.positions.get(labelKey(place));
  }

  setPlacement(place, position) {
    if (position) this.positions.set(labelKey(place), position);
    else this.positions.delete(labelKey(place));
    this.key = null;
  }

  previewPlacement(position) {
    this.preview = position;
    this.key = null;
  }

  draw(view, borders, labels) {
    this.canvas.hidden = !borders && !labels;
    if (this.canvas.hidden) {
      this.hits = [];
      this.key = null;
      return;
    }
    const {clientWidth: width, clientHeight: height} = this.canvas;
    if (!width || !height) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const key = [width, height, dpr, view.yaw, view.pitch, view.distance, borders, labels,
      this.selected?.type, this.selected?.record.id].join(',');
    if (this.key === key) return;
    this.key = key;
    this.hits = [];
    const pixelWidth = Math.round(width * dpr), pixelHeight = Math.round(height * dpr);
    if (this.canvas.width !== pixelWidth) this.canvas.width = pixelWidth;
    if (this.canvas.height !== pixelHeight) this.canvas.height = pixelHeight;
    const context = this.context;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, width, height);
    if (borders) drawBoundaries(context, this.edges, width, height, view);
    if (!labels) return;

    const boxes = [{left: 0, top: 0, right: Math.min(width / 3, 210), bottom: 116}];
    const viewport = {left: 0, top: 0, right: width, bottom: height};
    const screen = position => {
      const point = position && project(...position, width, height, view);
      return point && within(point.x, point.y, viewport) ? point : null;
    };
    const drawLabel = (place, position) => {
      const {type, record} = place;
      const marker = type === 'burg' ? screen(record.position) : null;
      if (position && marker) {
        drawMarker(context, record, marker, this.selected?.record === record);
        this.hits.push({...place, marker});
        boxes.push({left: marker.x - 5, top: marker.y - 5, right: marker.x + 5, bottom: marker.y + 5});
      }
      const point = screen(position ?? record.position);
      if (point) this.drawLabel(context, place, point, position ? null : marker, Boolean(position), boxes, width, height);
    };
    const limit = view.distance < 1.25 ? this.burgs.length :
      view.distance < 2 ? Math.max(40, Math.ceil(this.burgs.length * .3)) : 18;
    if (this.selected) drawLabel(this.selected, this.preview ?? this.placement(this.selected));
    for (const [key, position] of this.positions) {
      const [type, id] = key.split(':');
      const record = (type === 'state' ? this.stateById : this.burgById).get(Number(id));
      if (record && this.selected?.record !== record) drawLabel({type, record}, position);
    }
    for (const [type, records] of [['state', this.states], ['burg', this.burgs]]) {
      for (const [index, record] of records.entries()) {
        if (type === 'burg' && !record.capital && index >= limit) break;
        if (this.selected?.record === record) continue;
        const place = {type, record};
        if (!this.placement(place)) drawLabel(place);
      }
    }
  }

  drawLabel(context, place, point, markerPoint, positioned, boxes, width, height) {
    const {type, record} = place;
    const state = type === 'state';
    const selected = this.selected?.record === record;
    const {x, y} = point;
    const text = labelText(record, type);
    context.font = labelFont(state ? 10 : record.capital ? 10 : 10);
    const textWidth = Math.min(190, context.measureText(text).width);
    const candidates = positioned ? [[x - textWidth / 2, y - 8]] :
      state ? [[x - textWidth / 2, y - 9], [x - textWidth / 2, y - 24]] :
      [[x + 9, y - 8], [x - textWidth - 9, y - 8], [x - textWidth / 2, y - 23]];
    for (const [left, top] of candidates) {
      const box = {left: left - 4, top: top - 2, right: left + textWidth + 4, bottom: top + 18};
      const marker = markerPoint && {left: x - 5, top: y - 5, right: x + 5, bottom: y + 5};
      if (!positioned && (box.left < 3 || box.right > width - 3 || box.top < 3 || box.bottom > height - 3 ||
          boxes.some(other => overlaps(box, other) || (marker && overlaps(marker, other))))) continue;
      boxes.push(box);
      if (marker) {
        boxes.push(marker);
        drawMarker(context, record, markerPoint, selected);
      }
      context.lineJoin = 'round';
      context.textAlign = 'left';
      context.textBaseline = 'middle';
      context.lineWidth = 2.4;
      context.strokeStyle = '#141a24';
      context.fillStyle = selected ? '#a8f4e1' : state ? '#ffebbc' : '#faf7eb';
      context.strokeText(text, left, top + 8, 190);
      context.fillText(text, left, top + 8, 190);
      this.hits.push({...place, box, marker: markerPoint, center: {x: left + textWidth / 2, y: top + 8}});
      return;
    }
  }
}
