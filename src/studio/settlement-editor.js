import {readGeographicId} from '../world/civilization.js';
import {AFFILIATIONS,SETTLEMENT_TYPES,settlementEdit,settlementId} from '../world/settlements.js';
import {validPosition} from './model.js';
import {$} from './dialog.js';

const labels={stateId:'Nation',provinceId:'Province',cultureId:'Culture',religionId:'Religion'};
const asId=readGeographicId;
const triState=(label,name,value)=>({label,name,value:value==null?'':String(value),choices:[
 ['','Unknown'],['true','Yes'],['false','No']
]});
const asFlag=value=>value===''?null:value==='true';
function readPosition(values){
 const position=['longitude','latitude'].map(key=>values[key]===''?NaN:Number(values[key]));
 return validPosition(position)?position:null;
}

export class SettlementEditor {
 constructor(studio){
  this.studio=studio;
  $('studio-add-settlement').onclick=()=>this.choosePoint(point=>this.open(null,point));
  $('studio-place-cancel').onclick=()=>this.cancel(true);
  $('studio-place-center').onclick=()=>this.accept(studio.api.center());
  $('studio-removed-settlements').onclick=()=>this.removed();
 }

 choosePoint(accept,cancel){
  if(!this.studio.api.startPlacement())return;
  this.studio.dialog.dialog.close();
  this.pick={accept,cancel};
  this.studio.layout.popover();
  if(this.studio.layout.mobile())this.studio.layout.navigate(this.studio.layout.section,false);
  $('studio-placebar').hidden=false;
  $('globe').classList.add('placing-settlement');
  $('globe').focus({preventScroll:true});
 }

 accept(point){
  if(!this.pick)return false;
  if(point){
   const {accept}=this.pick;
   this.cancel();
   accept(point);
  }else this.studio.notify('Choose a point on the globe.');
  return true;
 }

 cancel(returnToForm=false){
  const cancel=this.pick?.cancel;
  this.pick=null;
  $('studio-placebar').hidden=true;
  $('globe').classList.remove('placing-settlement');
  if(returnToForm)cancel?.();
 }

 open(key,position,draft) {
  const studio=this.studio;
  const {directory}=studio.api.sources();
  const record=directory.get(key)?.record;
  if(key&&!record)return;
  const current=position??record?.position;
  const needsPosition=!record||Boolean(record.position);
  const index=current?directory.cells.pick(...current):-1;
  const sourceCell=record?.source.cell==null?-1:directory.cells.row(record.source.cell);
  const affiliation=(field,type)=>{
   const value=draft?.[field]??(record?record[field]:directory.cells.value(index,type));
   const options=[...directory.entries.values()].filter(entry=>entry.type===type)
    .map(entry=>[entry.record.id??entry.record.i,entry.name]).sort((a,b)=>a[1].localeCompare(b[1]));
   if(value&& !options.some(([id])=>String(id)===String(value)))options.push([value,'Unresolved '+type+' · '+value]);
   return {label:labels[field],name:field,value:value===0?'0':value??'',choices:[
    ['','Unknown'],['0','Unassigned'],...options
   ]};
  };
  const linked=record?studio.data.articles.filter(article=>article.entity===key):[];
  const fields=[
   {label:'Name',name:'name',value:draft?.name??record?.name,required:true,max:120},
   {label:'Settlement type',name:'type',value:draft?.type??record?.type,max:70,suggestions:SETTLEMENT_TYPES},
   {label:'Population',name:'population',type:'number',value:draft?.population??record?.population??''},
   {label:'Longitude',name:'longitude',type:'number',min:-180,maxValue:180,value:current?.[0],required:needsPosition},
   {label:'Latitude',name:'latitude',type:'number',min:-90,maxValue:90,value:current?.[1],required:needsPosition},
   ...Object.entries(AFFILIATIONS).map(([field,type])=>affiliation(field,type)),
   {...triState('Capital','capital',record?.capital),value:draft?.capital??(record?.capital==null?'':String(record.capital))},
   {label:'Capital conflict',name:'replace',value:draft?.replace??'',choices:[
    ['','Keep existing capital'],['replace','Replace existing capital']
   ]},
   {...triState('Port','port',record?.port),value:draft?.port??(record?.port==null?'':String(record.port))},
   {...triState('Fortification','walls',record?.walls),value:draft?.walls??(record?.walls==null?'':String(record.walls))},
   {label:'Notes',name:'notes',type:'textarea',value:draft?.notes??record?.notes??'',max:5000},
   {label:'Associated article',name:'article',value:draft?.article??linked[0]?.id??'',choices:[
    ['','None'],[':new','Create a linked article after saving'],
    ...studio.data.articles.filter(article=>!article.entity||article.id===linked[0]?.id)
     .map(article=>[article.id,article.title])
   ]}
  ];
  const form=studio.dialog.form(record?'Edit settlement':'New settlement',fields,values=>{
   const next=readPosition(values);
   if(!next&&(needsPosition||values.longitude!==''||values.latitude!==''))throw Error('Enter longitude from −180° to 180° and latitude from −90° to 90°.');
   const id=record?.id??'wb-'+crypto.randomUUID();
   const patch={name:values.name,type:values.type||null,population:values.population===''?null:Number(values.population),
    position:next,capital:asFlag(values.capital),port:asFlag(values.port),walls:asFlag(values.walls),notes:values.notes};
   for(const field of Object.keys(AFFILIATIONS))patch[field]=asId(values[field]);
   if(patch.capital&&!directory.states.has(patch.stateId)&&!(record?.capital&&patch.stateId===record.stateId))
    throw Error('Choose a nation before designating its capital.');
   const former=patch.capital?directory.capitals.get(patch.stateId):null;
   if(former&&former.id!==id&&values.replace!=='replace')
    throw Error(former.name+' is the current capital. Choose Replace existing capital to continue.');

   // Preserve inheritance for imported values the user left as they found them.
   if(record){
    for(const [field,value] of Object.entries(patch)){
     const old=record[field];
     if(field==='position'?old?.[0]===value?.[0]&&old?.[1]===value?.[1]:old===value)delete patch[field];
    }
   }
   const change={settlements:settlementEdit(studio.data.settlements??[],id,patch,former?.id)};
   const ref='burg:'+id;
   if((linked[0]?.id??'')!==values.article){
    change.articles=studio.data.articles.map(article=>{
     if(article.id===values.article)return {...article,entity:ref};
     if(article.id===linked[0]?.id)return {...article,entity:null};
     return article;
    });
   }
   if(!studio.change(change))return false;
   studio.dialog.dialog.close();
   studio.api.openImported(ref,false);
   if(values.article===':new')studio.articleForm(null,{title:values.name,entity:ref});
   return true;
  },record?'Save':'Create settlement',record&&{
   label:'Remove settlement',
   run:()=>studio.change({settlements:settlementEdit(studio.data.settlements??[],record.id,{deleted:true})})
  });
  const {inputs,status,actions,values}=form;
  actions.parentElement.classList.add('settlement-form');
  inputs.latitude.parentElement.after(status);
  const warning=()=>{
   const p=readPosition(values());
   if(!p){status.textContent='';return;}
   const index=directory.cells.pick(...p);
   const kind=directory.cells.data?.kinds[index];
   const isWater=kind===0||kind===2||index===-1&&studio.api.waterAt(p);
   status.textContent=isWater?'This position is in water. You can still save the settlement.':
    index>=0?'Azgaar cell '+directory.cells.data.ids[index]+(sourceCell===index?' · imported site':''):'No source cell at this position.';
  };
  for(const key of ['longitude','latitude'])inputs[key].oninput=warning;
  warning();
  const map=document.createElement('button');
  map.type='button';map.textContent='Choose on globe';
  map.onclick=()=>{
   const current=values();
   this.choosePoint(point=>this.open(key,point,current),()=>this.open(key,readPosition(current),current));
  };
  status.before(map);
  map.className='studio-chip settlement-location-action';
  if(record?.imported&&(Object.keys(record.edit).length||directory.override(key))){
   const reset=document.createElement('button');
   reset.type='button';reset.textContent='Reset imported values';
   reset.onclick=()=>{
    if(!window.confirm('Reset this settlement to its imported values? You can undo this change.'))return;
    const overrides=studio.data.overrides.map(row=>row.id===key?{...row,name:null,population:null,notes:''}:row);
    if(studio.change({settlements:(studio.data.settlements??[]).filter(row=>row.id!==String(record.id)),overrides}))
     studio.dialog.dialog.close();
   };
   actions.append(reset);
  }
 }

 removed(){
  const studio=this.studio;
  const {directory}=studio.api.sources();
  studio.dialog.pick('Restore settlement',[...directory.removed.values()].map(record=>({
   name:record.name,kind:record.imported?'Imported settlement':'Authored settlement',id:record.id
  })),entry=>{
   const id=settlementId(String(entry.id));
   const record=directory.removed.get(id);
   const current=directory.capitals.get(record.stateId);
   const patch=current&&record.capital?{deleted:false,capital:false}:{deleted:false};
   if(studio.change({settlements:settlementEdit(studio.data.settlements??[],id,patch)})){
    if(current&&record.capital)studio.notify(current.name+' remains capital. Edit the restored settlement to change that assignment.');
    studio.api.openImported('burg:'+id,false);
   }
  });
 }
}
