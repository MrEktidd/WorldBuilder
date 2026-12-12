import {$,button,node,entryButton} from './dialog.js';
import {findEntries} from './model.js';

const PAGE_SIZE=40;
const number=value=>value.toLocaleString(undefined,{maximumFractionDigits:1});
const stateType=record=>record.source.form??record.source.formName;
const status=value=>value==null?null:value?'Yes':'No';
const field=(key,label,value)=>({key,label,value});
const name=field('name','Name',entry=>entry.name);
const affiliation=(directory,type,id)=>id===0?'Unassigned':id==null?null:
 directory.entry(type+':'+id)?.name??'Unresolved · '+id;
const nation=(directory,type)=>entry=>affiliation(directory,'state',entry.record[type]);
const population=directory=>field('population','Population',entry=>directory.population(entry));
const society=(directory,type)=>entry=>affiliation(directory,type,entry.record.i??entry.record[type+'Id']);

export function queryRows(rows,query,filter,sort,direction) {
 const matching=findEntries(rows.filter(filter),query,Infinity);
 if(!sort)return matching;
 const compare=(a,b)=>{
  const first=sort.value(a),second=sort.value(b);
  if(first==null||second==null)return Number(first==null)-Number(second==null);
  return direction*(typeof first==='number'&&typeof second==='number'?first-second:
   String(first).localeCompare(String(second),undefined,{numeric:true}));
 };
 return matching.sort((a,b)=>compare(a,b)||a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
}

function columns(type,directory,planet){
 const area=entry=>{
  const radians=directory.geography.get(entry.record.id)?.area;
  return radians>0?radians*planet.radius**2:directory.cells.data?0:null;
 };
 if(type==='state')return [name,field('form','Government',entry=>stateType(entry.record)),population(directory),
  field('area','Area (km²)',area),
  field('density','People / km²',entry=>{
   const size=area(entry),people=directory.population(entry);
   return size&&people!==null?people/size:null;
  }),
  field('settlements','Settlements',entry=>directory.settlements.get(entry.record.id)?.length??0),
  field('capital','Capital',entry=>directory.capital(entry.record)?.name),
  ...['culture','religion'].map(kind=>field(kind,kind==='culture'?'Dominant culture':'Dominant religion',entry=>
   affiliation(directory,kind,directory.dominance.get(entry.record.id)?.[kind]??entry.record.source[kind])))
 ];
 if(type==='burg')return [name,field('type','Type',entry=>entry.record.type),population(directory),
  field('nation','Nation',nation(directory,'stateId')),
  ...['province','culture','religion'].map(kind=>field(kind,kind[0].toUpperCase()+kind.slice(1),society(directory,kind))),
  field('capital','Capital',entry=>status(entry.record.capital)),
  field('port','Port',entry=>status(entry.record.port)),field('walls','Fortification',entry=>status(entry.record.walls))
 ];
 const classification=field('type','Classification',entry=>entry.record.type||entry.record.group||null);
 if(type==='route')return [name,classification,field('length','Length (km)',entry=>
  entry.record.radians!=null?entry.record.radians*planet.radius:null)];
 if(type==='poi')return [name,classification,field('lat','Latitude',entry=>entry.position[1]),field('lon','Longitude',entry=>entry.position[0])];
 if(type==='zone')return [name,classification,field('cells','Cells',entry=>entry.record.cells?.length),
  field('area','Area (km²)',entry=>entry.record.area*planet.radius**2)];
 if(type==='province')return [name,field('nation','Nation',nation(directory,'state')),field('type','Classification',entry=>entry.record.classification)];
 if(['culture','religion'].includes(type))return [name,field('type','Type',entry=>entry.record.classification??entry.record.type),
  field('form','Form',entry=>entry.record.form),field('code','Code',entry=>entry.record.code)];
 return null;
}

export class WorldDatabase {
 constructor(studio){
  this.studio=studio;
  this.root=$('studio-data');
  this.kind=$('studio-data-kind');
  this.search=$('studio-data-filter');
  this.filter=$('studio-data-affiliation');
  this.properties=$('studio-data-properties');
  this.clear=$('studio-clear-filters');
  this.clear.onclick=()=>{
   this.search.value=this.filter.value=this.properties.value='';
   this.page=0;
   this.render();
   this.search.focus();
  };
  this.reset();
  this.kind.onchange=()=>{this.reset(false);this.render();};
  this.search.oninput=this.filter.onchange=this.properties.onchange=()=>{this.page=0;this.render();};
  $('studio-data-expand').onclick=()=>{
   const expanded=$('atlas-app').classList.toggle('database-expanded');
   $('studio-data-expand').setAttribute('aria-pressed',String(expanded));
   $('studio-data-expand').textContent=expanded?'Compact':'Expand';
   studio.api.redraw();
  };
 }

 reset(newWorld=true){
  this.sort=null;
  this.direction=1;
  this.page=0;
  this.selected=null;
  this.filter.value='';
  this.properties.value='';
  if(newWorld){
   $('atlas-app').classList.remove('database-expanded');
   $('studio-data-expand').setAttribute('aria-pressed','false');
   $('studio-data-expand').textContent='Expand';
  }
 }

 render(focus){
  const studio=this.studio, type=this.kind.value;
  if(!studio.world)return;
  const {directory,planet}=studio.api.sources();
  const source=type?studio.entries.filter(entry=>entry.type===type):studio.entries;
  const fields=columns(type,directory,planet);
  this.filter.hidden=type!=='burg';
  if(!this.filter.hidden){
   const before=this.filter.value;
   const nations=[...directory.states.values()].map(record=>[record.id,directory.name({type:'state',record})]);
   nations.sort((a,b)=>a[1].localeCompare(b[1]));
   this.filter.replaceChildren(new Option('All affiliations',''),new Option('Unassigned','0'),new Option('Unknown','unknown'),
    ...nations.map(([id,name])=>new Option(name,id)));
   this.filter.value=[...this.filter.options].some(option=>option.value===before)?before:'';
  }
  const filterValue=this.filter.hidden?'':this.filter.value;
  const category=type==='state'?stateType:type==='route'?record=>record.type||record.group:record=>record.type;
  const flags=[['capital','Capitals'],['port','Ports'],['walls','Fortified']];
  const categories=type==='burg'?flags:[...new Set(source.map(entry=>category(entry.record)).filter(Boolean))]
   .sort((a,b)=>a.localeCompare(b)).map(value=>[value,value]);
  const previousProperty=this.properties.value;
  this.properties.hidden=!fields||!categories.length;
  this.properties.replaceChildren(new Option(type==='burg'?'All settlement statuses':'All classifications',''),
   ...categories.map(([value,label])=>new Option(label,value)));
  if(categories.some(([value])=>value===previousProperty))this.properties.value=previousProperty;
  const property=this.properties.hidden?'':this.properties.value;
  this.clear.hidden=!(this.search.value||filterValue||property);
  const matches=entry=>(!filterValue||(filterValue==='unknown'?entry.record.stateId==null:String(entry.record.stateId)===filterValue))&&
   (!property||(type==='burg'?entry.record[property]===true:category(entry.record)===property));
  const sort=fields?.find(field=>field.key===this.sort);
  const entries=queryRows(source,this.search.value,matches,sort,this.direction);
  const pages=Math.max(1,Math.ceil(entries.length/PAGE_SIZE));
  this.page=Math.min(this.page,pages-1);
  const visible=entries.slice(this.page*PAGE_SIZE,(this.page+1)*PAGE_SIZE);
  const previousScroll=this.root.querySelector('.database-scroll');
  const scrollLeft=previousScroll?.scrollLeft??0;
  this.root.replaceChildren();
  if(!visible.some(entry=>entry.id===this.selected))this.selected=null;
  if(!visible.length){
   const empty=source.length?'No matching entities.':({
    state:'No nations in this world.',burg:'No settlements yet. Use ＋ Settlement to place one.',
    culture:'No culture records in this source.',religion:'No religion records in this source.'
   })[type]??'No entities in this view.';
   this.root.append(node('p','studio-empty',empty));
   return;
  }
  if(fields){
   const tools=node('div','database-row-actions');
   const scroll=node('div','database-scroll'),table=node('table','database-table');
   const selectRow=entry=>{
    this.selected=entry?.id??null;
    for(const row of table.tBodies[0].rows){
     const control=row.querySelector('[data-row]');
     const selected=control.dataset.row===this.selected;
     row.classList.toggle('database-selected',selected);
     control.setAttribute('aria-pressed',String(selected));
    }
    tools.replaceChildren();
    tools.hidden=!entry;
    if(!entry)return;
    const actions=node('div','studio-actions');
    const focusGlobe=button('Focus globe',()=>studio.openEntity(entry,true));
    focusGlobe.disabled=!entry.position;
    actions.append(button('Inspect',()=>studio.openEntity(entry)),focusGlobe,
     button('Edit',()=>studio.entityForm(entry.id)),button('Article',()=>studio.openEntityArticle(entry)));
    const dismiss=button('×',()=>{
     table.querySelector('[aria-pressed=true]')?.focus();
     selectRow(null);
    },'studio-icon');
    dismiss.setAttribute('aria-label','Clear selection');
    tools.append(node('strong','',entry.name),dismiss,actions);
   };
   table.setAttribute('aria-label',this.kind.selectedOptions[0].text);
   const head=table.createTHead().insertRow();
   for(const column of fields){
    const th=node('th');
    th.scope='col';
    if(sort?.key===column.key)th.setAttribute('aria-sort',this.direction===1?'ascending':'descending');
    th.append(button(column.label,()=>{
     this.direction=this.sort===column.key?-this.direction:1;
     this.sort=column.key;this.page=0;this.render(column.key);
    }));
    th.firstElementChild.dataset.sort=column.key;
    th.firstElementChild.setAttribute('aria-label',column.label);
    head.append(th);
   }
   const body=table.createTBody();
   for(const entry of visible){
    const row=body.insertRow();
    row.onclick=event=>{
     if(!event.target.closest('button')&&window.getSelection().isCollapsed)selectRow(entry);
    };
    for(const column of fields){
     const cell=row.insertCell();
     if(column.key==='name'){
      const select=button(entry.name,()=>selectRow(entry));
      select.onkeydown=event=>{
       if(event.key==='Escape'&&this.selected){
        event.preventDefault();
        selectRow(null);
       }
       if(!['ArrowDown','ArrowUp'].includes(event.key))return;
       event.preventDefault();
       const next=event.key==='ArrowDown'?row.nextElementSibling:row.previousElementSibling;
       next?.querySelector('[data-row]').focus();
      };
      select.dataset.row=entry.id;
      cell.append(select);
     }else{
      const value=column.value(entry);
      cell.textContent=value==null?'—':typeof value==='number'?number(value):value;
      if(value==null)cell.title='Unavailable';
     }
    }
   }
   scroll.append(table);
   this.root.append(tools,scroll);
   selectRow(visible.find(entry=>entry.id===this.selected));
   scroll.scrollLeft=scrollLeft;
  }else this.root.append(...visible.map(entry=>entryButton(entry,()=>studio.openEntity(entry))));

  const pagination=node('div','database-pages');
  const previous=button('Previous',()=>{this.page--;this.render('previous');});
  const next=button('Next',()=>{this.page++;this.render('next');});
  previous.dataset.page='previous';next.dataset.page='next';
  previous.disabled=this.page===0;next.disabled=this.page+1===pages;
  const count=number(entries.length)+(entries.length===1?' result':' results');
  const summary=node('span','',pages===1?count:count+' · Page '+(this.page+1)+' of '+pages);
  summary.setAttribute('role','status');
  if(pages===1)pagination.append(summary);
  else pagination.append(previous,summary,next);
  this.root.append(pagination);
  if(focus)[...this.root.querySelectorAll('button')].find(button=>
   [button.dataset.sort,button.dataset.row,button.dataset.page].includes(focus)&&!button.disabled)?.focus();
 }
}
