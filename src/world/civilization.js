import {AUTHORED_SETTLEMENT_ID} from './settlements.js';

export const GROUPS={state:'Nation',culture:'Culture',religion:'Religion',province:'Province'};
export const CELL_LAYERS=['state','culture','religion','province','population'];
export const SOURCE_SYSTEMS={
 state:'Nations',province:'Provinces',burg:'Settlements',culture:'Cultures',religion:'Religions',
 population:'Population',route:'Roads and routes'
};
export const geographicId=id=>Number.isSafeInteger(id)&&id>=0||
 typeof id==='string'&&AUTHORED_SETTLEMENT_ID.test(id);
export const readGeographicId=id=>id===''?null:/^\d+$/.test(id)?Number(id):id;
const finite=value=>Number.isFinite(value)&&value>=0&&value<=1e15;
const text=(value,max)=>typeof value==='string'&&value.length<=max;
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const validators={
 name:value=>text(value,120)&&Boolean(value.trim()), shortName:value=>text(value,60),
 classification:value=>text(value,80), form:value=>text(value,80), color:value=>typeof value==='string'&&/^#[\da-f]{6}$/i.test(value),
 description:value=>text(value,5000), founded:value=>text(value,120), flag:value=>text(value,32),
 culture:value=>value===null||geographicId(value), religion:value=>value===null||geographicId(value),
 state:value=>value===null||geographicId(value), capitalSettlement:value=>value===null||geographicId(value),
 position:value=>Array.isArray(value)&&value.length===2&&value.every((v,i)=>Number.isFinite(v)&&Math.abs(v)<=[180,90][i]),
 populationMode:value=>['imported','manual','unknown','calculated'].includes(value),
 population:value=>value===null||finite(value),
 properties:value=>object(value)&&Object.entries(value).every(([key,val])=>text(key,80)&&text(val,1000))
};

export function validCivilizations(rows){
 if(!Array.isArray(rows))return false;
 const seen=new Set();
 for(const row of rows){
  if(!object(row)||typeof row.id!=='string'||seen.has(row.id))return false;
  const [kind,id,extra]=row.id.split(':');
  if(extra!==undefined||!Object.hasOwn(GROUPS,kind)||!id||!geographicId(readGeographicId(id)))return false;
  if(!Object.entries(row).every(([key,value])=>key==='id'||Object.hasOwn(validators,key)&&validators[key](value)))return false;
  if(AUTHORED_SETTLEMENT_ID.test(id)&&!row.name)return false;
  seen.add(row.id);
 }
 return true;
}

export function validTerritory(rows){
 if(!Array.isArray(rows))return false;
 const ids=new Set();
 for(const row of rows){
  if(!Array.isArray(row)||row.length!==2)return false;
  const [id,patch]=row;
  if(!Number.isInteger(id)||id<0||id>=0xffffffff||ids.has(id)||!object(patch))return false;
  const props=Object.entries(patch);
  if(!props.length||!props.every(([kind,value])=>CELL_LAYERS.includes(kind)&&
   (kind==='population'?finite(value):geographicId(value))))return false;
  ids.add(id);
 }
 return true;
}

export function validSourceMask(mask){
 return Array.isArray(mask)&&new Set(mask).size===mask.length&&mask.every(kind=>Object.hasOwn(SOURCE_SYSTEMS,kind));
}
