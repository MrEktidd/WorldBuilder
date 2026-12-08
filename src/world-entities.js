import {labelKey} from './politics-model.js?v=0.1.78';

function nonnegative(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function scaled(value, scale) {
  return nonnegative(value) && nonnegative(scale) && scale > 0 && Number.isFinite(value * scale)
    ? value * scale : null;
}

export class WorldEntities {
  constructor(model, geography = [], authored = () => null) {
    this.authored = authored;
    this.model = model;
    this.states = new Map((model?.states ?? []).map(record => [record.id, record]));
    this.burgs = new Map((model?.burgs ?? []).map(record => [record.id, record]));
    this.geography = new Map((model?.states ?? []).map((record,index) => [record.id, geography[index+1]]));
    this.settlements = new Map();
    for (const record of this.burgs.values()) {
      if (!this.settlements.has(record.stateId)) this.settlements.set(record.stateId, []);
      this.settlements.get(record.stateId).push(record);
    }
    for (const list of this.settlements.values()) {
      list.sort((a, b) => (b.source.population ?? -1) - (a.source.population ?? -1) ||
        a.name.localeCompare(b.name));
    }
  }

  get(key) {
    const [type, id] = key.split(':');
    const records = type === 'state' ? this.states : type === 'burg' ? this.burgs : null;
    const record = records?.get(Number(id));
    return record ? {type, record} : null;
  }

  key(place) {
    return labelKey(place);
  }

  capital(state) {
    return this.burgs.get(state.source.capital) ?? this.settlements.get(state.id)?.find(burg => burg.capital);
  }

  population(place, sourceOnly = false) {
    const authored = this.authored(this.key(place))?.population;
    if (!sourceOnly && authored != null) return authored;
    const {type, record} = place;
    const urbanScale = this.model?.populationScale;
    if (type === 'burg') return scaled(record.source.population, urbanScale);
    const rural = scaled(record.source.rural, this.model?.ruralPopulationScale);
    const urban = scaled(record.source.urban, urbanScale);
    return rural !== null && urban !== null && Number.isFinite(rural + urban) ? rural + urban : null;
  }

  name(place,short=false) {
    return this.authored(this.key(place))?.name ??
      (place.type === 'state' && !short ? place.record.source.fullName || place.record.name : place.record.name);
  }

  affiliation(kind, id) {
    const names = this.model?.[kind];
    return names && Object.hasOwn(names,id) && typeof names[id] === 'string' ? names[id] : null;
  }
}
