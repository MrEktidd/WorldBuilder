import {project} from './geo.js';
import {vector} from './planet-model.js';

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

export class PoliticsOverlay {
  constructor(canvas, onFontReady) {
    this.canvas = canvas;
    this.context = canvas.getContext('2d');
    this.onFontReady = onFontReady;
    this.setModel(null);
  }

  setModel(model) {
    this.model = model;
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
      this.hits.find(hit => within(x, y, hit.box)) ?? null;
  }

  draw(view, visible) {
    this.canvas.hidden = !visible;
    if (!visible) return;
    const {clientWidth: width, clientHeight: height} = this.canvas;
    if (!width || !height) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const key = [width, height, dpr, view.yaw, view.pitch, view.distance, this.selected?.type, this.selected?.record.id].join(',');
    if (this.key === key) return;
    this.key = key;
    this.hits = [];
    const pixelWidth = Math.round(width * dpr), pixelHeight = Math.round(height * dpr);
    if (this.canvas.width !== pixelWidth) this.canvas.width = pixelWidth;
    if (this.canvas.height !== pixelHeight) this.canvas.height = pixelHeight;
    const context = this.context;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, width, height);
    drawBoundaries(context, this.edges, width, height, view);

    const boxes = [{left: 0, top: 0, right: Math.min(width / 3, 210), bottom: 116}];
    const drawLabel = (record, type) => {
      if (!record.position) return;
      const point = project(...record.position, width, height, view);
      if (!point || !within(point.x, point.y, {left: 0, top: 0, right: width, bottom: height})) return;
      this.drawLabel(context, record, type, point, boxes, width, height);
    };
    if (this.selected) drawLabel(this.selected.record, this.selected.type);
    for (const state of this.states) {
      if (this.selected?.record !== state) drawLabel(state, 'state');
    }
    const limit = view.distance < 1.25 ? this.burgs.length :
      view.distance < 2 ? Math.max(40, Math.ceil(this.burgs.length * .3)) : 18;
    for (const [index, burg] of this.burgs.entries()) {
      if (!burg.capital && index >= limit) break;
      if (this.selected?.record !== burg) drawLabel(burg, 'burg');
    }
  }

  drawLabel(context, record, type, point, boxes, width, height) {
    const state = type === 'state';
    const selected = this.selected?.record === record;
    const {x, y} = point;
    const text = labelText(record, type);
    context.font = labelFont(state ? 10 : record.capital ? 10 : 10);
    const textWidth = Math.min(190, context.measureText(text).width);
    const candidates = state ? [[x - textWidth / 2, y - 9], [x - textWidth / 2, y - 24]] :
      [[x + 9, y - 8], [x - textWidth - 9, y - 8], [x - textWidth / 2, y - 23]];
    for (const [left, top] of candidates) {
      const box = {left: left - 4, top: top - 2, right: left + textWidth + 4, bottom: top + 18};
      const marker = state ? null : {left: x - 5, top: y - 5, right: x + 5, bottom: y + 5};
      if (box.left < 3 || box.right > width - 3 || box.top < 3 || box.bottom > height - 3 ||
          boxes.some(other => overlaps(box, other) || (marker && overlaps(marker, other)))) continue;
      boxes.push(box);
      if (marker) {
        boxes.push(marker);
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
      context.lineJoin = 'round';
      context.textAlign = 'left';
      context.textBaseline = 'middle';
      context.lineWidth = 2.4;
      context.strokeStyle = '#141a24';
      context.fillStyle = selected ? '#a8f4e1' : state ? '#ffebbc' : '#faf7eb';
      context.strokeText(text, left, top + 8, 190);
      context.fillText(text, left, top + 8, 190);
      this.hits.push({type, record, box, marker: marker ? point : null});
      return;
    }
  }
}
