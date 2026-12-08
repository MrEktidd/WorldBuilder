import {labelKey} from './politics-model.js';
import {RESOURCES} from './resource-model.js?v=0.1.77-r4';
import {toGeographic} from './river-model.js';
import {ENTITY_NAMES} from './studio/model.js';
import {CellData,cellValue} from './world/cell-data.js';
import {AUTHORED_SETTLEMENT_ID,AFFILIATIONS} from './world/settlements.js';

function scaled(value, scale) {
 return Number.isFinite(value)&&value>=0&&Number.isFinite(scale)&&scale>0&&Number.isFinite(value*scale)?value*scale:null;
}
const numberOrMissing=value=>Number.isSafeInteger(value)&&value>=0?value:null;
const preferred=(patch,key,fallback)=>Object.hasOwn(patch,key)?patch[key]:fallback;
const flag=(record,key)=>record[key]==null?null:Boolean(record[key]);

export class WorldEntities {
 constructor(model,geography=[],authored=()=>null) {
  this.model=model;
  this.legacy=authored;
  this.geography=new Map((model?.states??[]).map((record,index)=>[record.id,geography[index+1]]));
  this.update(null,{});
 }

 update(surface,data,goods) {
  this.data=data;
  this.overrides=new Map((data.overrides??[]).map(record=>[record.id,record]));
  this.states=new Map((this.model?.states??[]).map(record=>[record.id,record]));
  this.burgs=new Map();
  this.importedBurgs=new Map((this.model?.burgs??[]).map(record=>[String(record.id),record]));
  if(this.cells?.data!==(surface?.cellData??null)){
   this.cells=new CellData(surface?.cellData);
   this.dominance=this.buildDominance();
  }
  const edits=new Map((data.settlements??[]).map(record=>[record.id,record]));
  this.removed=new Map();
  for(const [key,record] of this.importedBurgs)this.resolveSettlement(record.id,record,edits.get(key));
  for(const [id,edit] of edits){
   if(AUTHORED_SETTLEMENT_ID.test(id))this.resolveSettlement(id,null,edit);
  }
  this.byCell=null;
  this.settlements=new Map();
  this.capitals=new Map();
  for(const burg of this.burgs.values()){
   if(!this.settlements.has(burg.stateId))this.settlements.set(burg.stateId,[]);
   this.settlements.get(burg.stateId).push(burg);
   if(burg.capital&&this.states.has(burg.stateId)){
    const previous=this.capitals.get(burg.stateId);
    const score=this.capitalPriority(burg);
    if(!previous||score>this.capitalPriority(previous))this.capitals.set(burg.stateId,burg);
   }
  }
  for(const list of this.settlements.values()){
   for(const burg of list){
    if(burg.capital&&this.states.has(burg.stateId)&&this.capitals.get(burg.stateId)!==burg)burg.capital=false;
   }
   list.sort((a,b)=>(b.population??-1)-(a.population??-1)||a.name.localeCompare(b.name));
  }

  this.entries=new Map();
  const add=(type,id,name,record,{position=null,kind=ENTITY_NAMES[type],provenance='imported'}={})=>{
   const key=type+':'+id, override=this.override(key);
   const resolved=type==='burg'?name:override?.name??name;
   const related=override?.related??[];
   const entry={id:key,type,name:resolved,kind,position,record,related,provenance,override,
    alternateNames:[...new Set([name,record?.name,...(override?.alternateNames??[])].filter(value=>value&&value!==resolved))],
    properties:override?.properties??null,search:[name,record?.name,...(override?.alternateNames??[]),override?.notes].filter(Boolean).join(' ')};
   this.entries.set(key,entry);
   return entry;
  };
  for(const record of this.states.values())add('state',record.id,record.source.fullName||record.name,record,{position:record.position});
  for(const record of this.burgs.values())add('burg',record.id,record.name,record,{position:record.position,
   provenance:record.imported?'imported':'authored'});
  const catalogs=this.cells.data?.catalogs;
  for(const [type,kind] of [['culture','cultures'],['religion','religions'],['province','provinces'],
   ['market','markets'],['route','routes'],['feature','features']]){
   for(const record of catalogs?.[kind]??[]){
    if(record.i===0&&['culture','religion','province'].includes(type))continue;
    const index=this.cells.row(record.center??-1);
    const center=this.cells.data.centers.subarray(index*2,index*2+2);
    const position=index>=0&&Number.isFinite(center[0])?Array.from(center):null;
    add(type,record.i,record.name||ENTITY_NAMES[type]+' '+record.i,record,{position});
   }
   for(const [id,name] of Object.entries(this.model?.[kind]??{})){
    if(!this.entries.has(type+':'+id))add(type,id,name,{i:Number(id),name});
   }
  }
  for(const river of surface?.riverModel??[]){
   add('river',river.id,river.name,river,{position:toGeographic(river.nodes[Math.floor(river.nodes.length/2)])});
  }
  for(const place of data.places??[])add(place.type,place.id,place.name,place,{position:place.position,provenance:'authored'});
  for(const entity of data.entities??[])add('custom',entity.id,entity.name,entity,
   {position:entity.position,kind:entity.kind||'Entity',provenance:'authored'});
  for(const resource of RESOURCES)add('resource',resource.id,resource.name,resource,{provenance:'calculated'});
  const firstDeposit=new Map();
  for(const deposit of surface?.goods?.deposits??[]){
   const id=String(deposit.goodId);
   if(!firstDeposit.has(id))firstDeposit.set(id,deposit.position);
  }
  for(const good of goods?.values()??[]){
   const entry=add('good',good.id,good.name,good,{position:firstDeposit.get(good.id)??null});
   entry.search+=' deposit';
  }
 }

 override(key){return this.overrides.get(key)??this.legacy(key);}
 entry(key){return this.entries.get(key);}
 key(place){return labelKey(place);}
 get(key){return this.entry(key)??null;}

 resolveSettlement(id,imported,edit={}) {
  const override=this.override('burg:'+id);
  const source=imported?.source??{};
  const cell=source.cell==null?-1:this.cells.row(source.cell);
  const sourcePopulation=scaled(source.population,this.model?.populationScale);
  const population=preferred(edit,'population',override?.population??sourcePopulation);
  const record={id,imported,source,edit,sourcePopulation,population,
   populationSource:Object.hasOwn(edit,'population')||override?.population!=null?'authored':'imported',
   name:edit.name??override?.name??imported?.name,
   position:preferred(edit,'position',imported?.position??null),
   type:preferred(edit,'type',typeof source.type==='string'?source.type:null),
   capital:preferred(edit,'capital',imported?.capital??null),
   port:preferred(edit,'port',flag(source,'port')),walls:preferred(edit,'walls',flag(source,'walls')),
   notes:edit.notes??override?.notes??''};
  for(const [key,kind] of Object.entries(AFFILIATIONS)){
   record[key]=preferred(edit,key,numberOrMissing(imported?.[key]??cellValue(this.cells.data,cell,kind)));
  }
  (edit.deleted?this.removed:this.burgs).set(id,record);
 }

 capitalPriority(burg) {
  if(burg.edit.capital===true)return 2;
  return this.states.get(burg.stateId)?.source.capital===burg.id?1:0;
 }
 capital(state){return this.capitals.get(state.id);}

 populationDetails(place,sourceOnly=false) {
  const {type,record}=place;
  if(type==='burg')return sourceOnly?{value:record.sourcePopulation,provenance:'imported'}:
   {value:record.population,provenance:record.populationSource};
  const override=this.override(this.key(place));
  if(!sourceOnly&&override?.population!=null)return {value:override.population,provenance:'authored'};
  if(type!=='state')return {value:null,provenance:'imported'};
  const rural=scaled(record.source.rural,this.model?.ruralPopulationScale);
  const calculated=!sourceOnly&&override?.populationMode==='calculated';
  let urban=scaled(record.source.urban,this.model?.populationScale);
  if(calculated){
   const settlements=this.settlements.get(record.id)??[];
   urban=this.model?.settlementCoverage!==false&&settlements.every(burg=>burg.population!==null)?settlements.reduce((sum,burg)=>sum+burg.population,0):null;
  }
  return {value:rural!==null&&urban!==null&&Number.isFinite(rural+urban)?rural+urban:null,
   rural,urban,provenance:calculated?'calculated':'imported'};
 }
 population(place,sourceOnly=false){return this.populationDetails(place,sourceOnly).value;}
 name(place,short=false){
  if(place.type==='burg')return place.record.name;
  return this.override(this.key(place))?.name??(short?place.record.name:place.record.source.fullName||place.record.name);
 }
 affiliation(kind,id){
  const type={cultures:'culture',religions:'religion',provinces:'province'}[kind]??kind;
  return this.entry(type+':'+id)?.name??null;
 }

 buildDominance() {
  const data=this.cells.data, byState=new Map();
  if(!data?.columns.state)return byState;
  for(const kind of ['culture','religion']){
   const values=data.columns[kind];
   if(!values)continue;
   const counts=new Map();
   for(let i=0;i<values.length;i++){
    const state=data.columns.state[i],id=values[i],area=data.areas[i];
    if(data.kinds[i]!==1||!(state>0&&id>0&&area>0))continue;
    if(!counts.has(state))counts.set(state,new Map());
    const group=counts.get(state);
    group.set(id,(group.get(id)??0)+area);
   }
   for(const [state,group] of counts){
    let dominant=null, largest=0;
    for(const [id,area] of group)if(area>largest){dominant=id;largest=area;}
    if(!byState.has(state))byState.set(state,{});
    byState.get(state)[kind]=dominant;
   }
  }
  return byState;
 }

 settlementsAt(index){
  if(!this.byCell){
   this.byCell=new Map();
   for(const burg of this.burgs.values()){
    const importedCell=burg.source.cell;
    const cell=importedCell!=null&&!Object.hasOwn(burg.edit,'position')?this.cells.row(importedCell):
     burg.position?this.cells.pick(...burg.position):-1;
    if(cell<0)continue;
    if(!this.byCell.has(cell))this.byCell.set(cell,[]);
    this.byCell.get(cell).push(burg);
   }
  }
  return this.byCell.get(index)??[];
 }

 references(key) {
  const records=this.data.articles??[];
  return records.filter(article=>article.entity===key).map(article=>article.id);
 }
}
