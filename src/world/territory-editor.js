import {CELL_LAYERS,GROUPS,readGeographicId} from './civilization.js';
import {nearbyCells} from './cell-index.js';
import {applyTerritory,RESTORE} from './territory.js';

const $=id=>document.getElementById(id);
const MODES={state:4,culture:5,religion:6,population:7,province:8};
const format=new Intl.NumberFormat(undefined,{maximumFractionDigits:1});

export class TerritoryEditor {
 constructor(api){
  this.api=api;
  this.panel=$('territory-editor');
  this.layer=$('territory-layer');
  this.target=$('territory-target');
  this.action=$('territory-action');
  this.brush=$('territory-brush');
  this.density=$('territory-density');
  this.layer.onchange=()=>{this.clear();this.configure();};
  this.target.onchange=this.action.onchange=this.density.oninput=()=>this.clear();
  $('territory-apply').onclick=()=>this.apply();
  $('territory-clear').onclick=()=>this.clear();
  $('territory-close').onclick=()=>this.close();
  $('territory-undo').onclick=()=>this.api.undo();
  $('territory-redo').onclick=()=>this.api.redo();
 }
 get active(){return !this.panel.hidden;}
 open(key){
  const directory=this.api.directory();
  if(!directory?.cells.data){this.api.notify('Import geographical cells to paint territory.');return;}
  if(!this.api.activate())return;
  this.panel.hidden=false;
  const [kind,id]=key?.split(':')??[];
  if(CELL_LAYERS.includes(kind))this.layer.value=kind;
  this.action.value='assign';
  this.draft=new Map();
  this.configure(id);
  $('globe').classList.add('painting-territory');
  $('globe').focus({preventScroll:true});
 }
 configure(target=this.target.value){
  const kind=this.layer.value;
  const entries=[...this.api.directory().entries.values()].filter(entry=>entry.type===kind);
  entries.sort((a,b)=>a.name.localeCompare(b.name));
  this.target.replaceChildren(new Option('Choose '+(GROUPS[kind]??'an entity').toLowerCase(),''),
   ...entries.map(entry=>new Option(entry.name,entry.record.id??entry.record.i)));
  this.target.value=entries.some(entry=>String(entry.record.id??entry.record.i)===target)?target:'';
  this.api.mode(MODES[kind]);
  this.status();
 }
 value(){
  if(this.action.value==='restore')return RESTORE;
  if(this.action.value==='erase')return 0;
  return this.layer.value==='population'?(this.density.validity.valid&&this.density.value!==''?Number(this.density.value):null):
   readGeographicId(this.target.value);
 }
 down(event){
  if(!this.active||event.altKey||event.button!==0||!event.isPrimary)return false;
  if(this.value()===null){this.api.notify('Choose a target or enter a population density.');return true;}
  this.pointer=event.pointerId;
  this.strokeRows=[];
  this.previous=[event.clientX,event.clientY];
  this.paint(event);
  return true;
 }
 move(event){
  if(this.pointer!==event.pointerId)return false;
  const [x,y]=this.previous, dx=event.clientX-x,dy=event.clientY-y;
  const steps=Math.min(90,Math.max(1,Math.ceil(Math.hypot(dx,dy)/5)));
  for(let i=1;i<=steps;i++)this.paint({clientX:x+dx*i/steps,clientY:y+dy*i/steps},false);
  this.previous=[event.clientX,event.clientY];
  this.status();
  return true;
 }
 up(event){
  if(!this.move(event))return false;
  this.pointer=null;
  this.strokeRows=null;
  return true;
 }
 cancelPointer(){
  this.pointer=null;
  if(!this.strokeRows)return;
  for(const row of this.strokeRows)this.draft.delete(row);
  this.strokeRows=null;
  if(this.active)this.status();
 }
 paint(event,refresh=true){
  const point=this.api.point(event);
  if(!point)return;
  const {cells}=this.api.directory(),kind=this.layer.value;
  const row=cells.pick(point.lon,point.lat);
  const degrees=Number(this.brush.value);
  const rows=degrees?nearbyCells(cells.data,point.lon,point.lat,degrees):new Set();
  if(row>=0)rows.add(row);
  const value=this.value();
  for(const i of rows){
   if(cells.data.kinds[i]!==1||this.draft.size>=20000||this.draft.has(i))continue;
   const patch=cells.patches.get(cells.data.ids[i]);
   if(value===RESTORE?Object.hasOwn(patch??{},kind):cells.value(i,kind)!==value||kind==='population'&&!Object.hasOwn(patch??{},kind)){
    this.draft.set(i,value);
    this.strokeRows?.push(i);
   }
  }
  if(refresh)this.status();
 }
 status(){
  const kind=this.layer.value, restored=this.action.value==='restore', assigning=this.action.value==='assign';
  $('territory-target-field').hidden=kind==='population'||!assigning;
  $('territory-density-field').hidden=kind!=='population'||!assigning;
  const directory=this.api.directory();
  let land=0,transfers=0,priorLand=0;
  const settlements=new Map();
  for(const [row,value] of this.draft??[]){
   land+=directory.cells.data.areas[row]||0;
   const previous=directory.cells.value(row,kind), next=value===RESTORE?directory.cells.base(row,kind):value;
   if(previous&&previous!==next&&kind!=='population'){
    transfers++;
    priorLand+=directory.cells.data.areas[row]||0;
   }
   for(const site of directory.settlementsAt(row))settlements.set(site.id,site.name);
  }
  const count=this.draft?.size??0;
  const area=format.format(land*this.api.radius()**2);
  const sites=[...settlements.values()];
  const touched=sites.length?' · '+sites.slice(0,3).join(', ')+(sites.length>3?' and '+(sites.length-3)+' more':''):'';
  $('territory-summary').textContent=count?format.format(count)+(count===1?' cell':' cells')+' · '+area+' km²'+touched+
   (transfers?' · '+format.format(priorLand*this.api.radius()**2)+' km² reassigned from existing territory':'')+
   (count>=20000?' · Apply to continue':''):(restored?'Select cells to restore their source assignments.':'Click or drag on land to stage changes. Alt-drag to orbit.');
  $('territory-apply').disabled=!count;
  $('territory-clear').disabled=!count;
  this.api.preview(this.draft);
 }
 discardDraft(){
  if(!this.draft?.size)return false;
  this.clear();
  return true;
 }
 clear(){
  this.pointer=null;
  this.strokeRows=null;
  this.draft=new Map();
  this.status();
 }
 close(){
  if(!this.active)return;
  this.cancelPointer();
  this.panel.hidden=true;
  this.draft=null;
  $('globe').classList.remove('painting-territory');
  this.api.preview(null);
  this.api.release();
 }
 apply(){
  if(!this.draft?.size)return;
  const cells=this.api.directory().cells;
  const next=applyTerritory(cells.rowsSource,cells,this.layer.value,this.draft);
  if(this.api.commit(next)){this.clear();this.api.notify('Territory changes applied.');}
 }
}
