import {WorldEntities} from './world-entities.js';

const $ = id => document.getElementById(id);
const pageSize = 40;
const formatPopulation = population => Math.round(population).toLocaleString();
const make = (tag, text, className) => {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
};

export class WorldInspector {
  constructor({onSelect, onFocus, siteDetails}) {
    this.panel = $('world-inspector');
    this.body = $('entity-content');
    this.back = $('entity-back');
    this.focus = $('entity-focus');
    this.fold = $('entity-fold');
    this.tabs = [$('entity-overview-tab'), $('entity-settlements-tab')];
    this.onSelect = onSelect;
    this.onFocus = onFocus;
    this.siteDetails = siteDetails;
    this.history = [];
    this.back.onclick = () => this.goBack();
    this.focus.onclick = () => this.onFocus(this.selection);
    this.fold.onclick = () => this.setCollapsed(this.panel.dataset.collapsed !== 'true');
    $('entity-close').onclick = () => this.close(true);
    this.tabs.forEach((button, index) => {
      button.onclick = () => this.openTab(button.dataset.tab);
      button.onkeydown = event => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const next = this.tabs[event.key === 'Home' ? 0 : event.key === 'End' ? 1 : 1 - index];
        this.openTab(next.dataset.tab);
        next.focus();
      };
    });

    const resize = $('entity-resize');
    let origin;
    resize.onpointerdown = event => {
      if (event.button !== 0) return;
      origin = {x:event.clientX, width:this.panel.offsetWidth};
      resize.setPointerCapture(event.pointerId);
    };
    resize.onpointermove = event => {
      if (origin && resize.hasPointerCapture(event.pointerId)) {
        this.setWidth(origin.width + origin.x - event.clientX);
      }
    };
    resize.onlostpointercapture = () => { origin = null; };
    resize.onkeydown = event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const width = this.panel.offsetWidth;
      this.setWidth(event.key === 'Home' ? 270 : event.key === 'End' ? 540 : width + (event.key === 'ArrowLeft' ? 16 : -16));
    };
  }

  setWidth(width) {
    const next = Math.round(Math.max(270,Math.min(540, innerWidth * .42, width)));
    this.panel.style.setProperty('--entity-width', next + 'px');
    $('entity-resize').setAttribute('aria-valuenow', String(next));
  }

  setModel(model) {
    this.close();
    this.directory = new WorldEntities(model);
  }

  setCollapsed(collapsed) {
    this.panel.dataset.collapsed = String(collapsed);
    this.fold.textContent = collapsed ? '+' : '−';
    this.fold.setAttribute('aria-label', collapsed ? 'Expand world inspector' : 'Collapse world inspector');
    this.fold.setAttribute('aria-expanded', String(!collapsed));
    if (!collapsed) $('entity-resize').setAttribute('aria-valuenow', String(this.panel.offsetWidth));
  }

  select(place, fromPanel = false) {
    const key = this.directory.key(place);
    if (this.entry?.key === key) {
      this.setCollapsed(false);
      return;
    }
    if (this.entry) {
      this.entry.scroll = this.body.scrollTop;
      this.history.push(this.entry);
      if (this.history.length > 32) this.history.shift();
    }
    this.entry = {key,tab:'overview',query:'',sort:'population',limit:pageSize,scroll:0};
    this.show(fromPanel);
  }

  goBack() {
    const entry = this.history.pop();
    if (!entry) return;
    this.entry = entry;
    this.show(true);
  }

  show(focusTitle) {
    const place = this.directory.get(this.entry.key);
    if (!place) return;
    this.selection = place;
    this.panel.hidden = false;
    this.setCollapsed(false);
    this.back.disabled = !this.history.length;
    this.focus.disabled = !place.record.position;
    this.onSelect(place);
    this.render();
    this.body.scrollTop = this.entry.scroll;
    if (focusTitle) $('entity-name').focus({preventScroll:true});
  }

  close(returnFocus = false) {
    if (this.panel.hidden) return;
    this.panel.hidden = true;
    this.history.length = 0;
    this.entry = this.selection = null;
    this.onSelect(null);
    if (returnFocus) $('globe').focus({preventScroll:true});
  }

  refreshSiteDetails() {
    if (this.selection?.type === 'burg' && !this.panel.hidden) this.render();
  }

  openTab(tab) {
    this.entry.tab = tab;
    this.render();
    this.body.scrollTop = 0;
  }

  render() {
    const place = this.selection, state = place.type === 'state';
    const {record} = place;
    const kind = state ? record.source.form || record.source.formName || 'Nation' : record.capital ? 'Capital' : 'Settlement';
    $('entity-kind').textContent = kind;
    $('entity-name').textContent = this.directory.name(place);
    const color = record.source.color ?? this.directory.states.get(record.stateId)?.source.color;
    $('entity-color').style.backgroundColor = /^#[0-9a-f]{6}$/i.test(color ?? '') ? color : '';
    $('entity-tabs').hidden = !state;
    for (const tab of this.tabs) {
      const active = tab.dataset.tab === this.entry.tab;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
    }
    const activeTab = this.tabs.find(tab => tab.dataset.tab === this.entry.tab);
    if (state) {
      this.body.setAttribute('role','tabpanel');
      this.body.setAttribute('aria-labelledby',activeTab.id);
      this.body.tabIndex = 0;
    } else {
      this.body.removeAttribute('role');
      this.body.setAttribute('aria-labelledby','entity-name');
      this.body.removeAttribute('tabindex');
    }
    this.body.replaceChildren(this.entry.tab === 'settlements' ? this.settlementList(record) :
      state ? this.nationOverview(place) : this.settlementOverview(place));
  }

  statList(rows) {
    const list = make('dl',undefined,'entity-stats');
    for (const [name,value] of rows) {
      const entry = make('div');
      const description = make('dd');
      if (value instanceof Node) description.append(value);
      else description.textContent = value;
      entry.append(make('dt',name),description);
      list.append(entry);
    }
    return list;
  }

  placeButton(type, record, label = this.directory.name({type,record})) {
    const button = make('button',label,'entity-link');
    button.type = 'button';
    button.onclick = () => this.select({type,record},true);
    return button;
  }

  nationOverview(place) {
    const {record} = place, population = this.directory.population(place);
    const settlements = this.directory.settlements.get(record.id) ?? [];
    const capital = this.directory.capital(record);
    const culture = this.directory.affiliation('cultures',record.source.culture);
    const fragment = document.createDocumentFragment();
    const rows = [];
    if (population !== null) rows.push(['Population',formatPopulation(population)]);
    rows.push(['Settlements',settlements.length.toLocaleString()]);
    if (capital) rows.push(['Capital',this.placeButton('burg',capital)]);
    if (culture) rows.push(['State culture',culture]);
    fragment.append(this.statList(rows));
    if (settlements.length) {
      const block = make('section',undefined,'entity-section');
      block.append(make('h3','Major settlements'));
      this.addSettlementRows(block,settlements.slice(0,4));
      const all = make('button','Browse settlements','entity-action');
      all.type = 'button';
      all.onclick = () => { this.openTab('settlements'); $('entity-settlement-search').focus(); };
      block.append(all);
      fragment.append(block);
    }
    this.appendDescription(fragment,record);
    return fragment;
  }

  settlementOverview(place) {
    const {record} = place, population = this.directory.population(place);
    const parent = this.directory.states.get(record.stateId);
    const rows = [];
    if (parent) rows.push(['Nation',this.placeButton('state',parent)]);
    if (population !== null) rows.push(['Population',formatPopulation(population)]);
    rows.push(...this.siteDetails(record.position));
    for (const [kind,label] of [['cultures','Culture'],['religions','Religion']]) {
      const key = label.toLowerCase();
      const name = this.directory.affiliation(kind,record[key+'Id'] ?? record.source[key]);
      if (name) rows.push([label,name]);
    }
    const fragment = document.createDocumentFragment();
    if (rows.length) fragment.append(this.statList(rows));
    const traits = [
      ['port','Port'],['walls','Walls'],['citadel','Citadel'],
      ['temple','Temple'],['plaza','Plaza'],['shanty','Outskirts']
    ].filter(([key]) => record.source[key]).map(([,label]) => label);
    if (traits.length) {
      const block = make('section',undefined,'entity-section');
      const tags = make('ul',undefined,'entity-traits');
      tags.append(...traits.map(label => make('li',label)));
      block.append(make('h3','Characteristics'),tags);
      fragment.append(block);
    }
    this.appendDescription(fragment,record);
    return fragment;
  }

  appendDescription(container, record) {
    const description = record.source.description;
    if (typeof description !== 'string' || !description.trim()) return;
    const section = make('section',undefined,'entity-section');
    section.append(make('h3','Description'),make('p',description,'entity-description'));
    container.append(section);
  }

  settlementList(state) {
    const section = make('section',undefined,'entity-settlements');
    const filters = make('div',undefined,'entity-filters');
    const search = make('input');
    search.id = 'entity-settlement-search';
    search.type = 'search';
    search.placeholder = 'Find a settlement';
    search.setAttribute('aria-label','Find a settlement');
    search.value = this.entry.query;
    const sort = make('select');
    sort.setAttribute('aria-label','Sort settlements');
    sort.append(new Option('Largest first','population'),new Option('Name A–Z','name'));
    sort.value = this.entry.sort;
    filters.append(search,sort);
    const status = make('p',undefined,'entity-result-count');
    status.setAttribute('role','status');
    const rows = make('div');
    const list = this.directory.settlements.get(state.id) ?? [];
    const sortedByName = [...list].sort((a,b) => a.name.localeCompare(b.name));
    const renderRows = () => {
      const source = this.entry.sort === 'name' ? sortedByName : list;
      const query = this.entry.query.trim().toLocaleLowerCase();
      const filtered = query ? source.filter(record => record.name.toLocaleLowerCase().includes(query)) : source;
      status.textContent = filtered.length ? filtered.length.toLocaleString() + (filtered.length === 1 ? ' settlement' : ' settlements') :
        list.length ? 'No settlements match.' : 'No imported settlements.';
      rows.replaceChildren();
      this.addSettlementRows(rows,filtered.slice(0,this.entry.limit));
      if (filtered.length > this.entry.limit) {
        const more = make('button','Show more','entity-action');
        more.type = 'button';
        more.onclick = () => {
          const next = this.entry.limit;
          this.entry.limit += pageSize;
          renderRows();
          rows.querySelectorAll('.entity-settlement')[next]?.focus();
        };
        rows.append(more);
      }
    };
    const update = () => {
      this.entry.query = search.value;
      this.entry.sort = sort.value;
      this.entry.limit = pageSize;
      renderRows();
    };
    search.oninput = update;
    sort.onchange = update;
    renderRows();
    section.append(filters,status,rows);
    return section;
  }

  addSettlementRows(container, settlements) {
    if (!settlements.length) return;
    const list = make('ul',undefined,'entity-settlement-list');
    for (const record of settlements) {
      const item = make('li'), row = make('button',undefined,'entity-settlement');
      const label = make('span',record.name);
      if (record.capital) label.append(make('small','Capital'));
      row.type = 'button';
      row.append(label);
      const population = this.directory.population({type:'burg',record});
      if (population !== null) row.append(make('span',formatPopulation(population),'entity-row-population'));
      row.onclick = () => this.select({type:'burg',record},true);
      item.append(row);
      list.append(item);
    }
    container.append(list);
  }
}
