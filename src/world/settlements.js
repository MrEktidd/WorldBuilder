export const SETTLEMENT_TYPES=['Hamlet','Village','Town','City','Metropolis','Fort','Trading post'];
export const AFFILIATIONS={stateId:'state',provinceId:'province',cultureId:'culture',religionId:'religion'};
export const AUTHORED_SETTLEMENT_ID=/^wb-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const importedId=/^(0|[1-9]\d*)$/;
const numericId=value=>Number.isSafeInteger(value)&&value>=0;
const text=(value,limit)=>typeof value==='string'&&value.length<=limit;
const fields={
 name:value=>text(value,120)&&Boolean(value.trim()),
 type:value=>value===null||text(value,70),
 population:value=>value===null||Number.isFinite(value)&&value>=0&&value<=1e15,
 position:value=>value===null||Array.isArray(value)&&value.length===2&&
  value.every((coordinate,index)=>Number.isFinite(coordinate)&&Math.abs(coordinate)<=[180,90][index]),
 notes:value=>text(value,5000),
 deleted:value=>typeof value==='boolean',
 ...Object.fromEntries(Object.keys(AFFILIATIONS).map(key=>[key,value=>value===null||numericId(value)||typeof value==='string'&&AUTHORED_SETTLEMENT_ID.test(value)])),
 ...Object.fromEntries(['capital','port','walls'].map(key=>[key,value=>value===null||typeof value==='boolean']))
};

export function validSettlementEdits(rows) {
 if(!Array.isArray(rows))return false;
 const ids=new Set();
 for(const row of rows){
  if(!row||typeof row.id!=='string'||ids.has(row.id))return false;
  const authored=AUTHORED_SETTLEMENT_ID.test(row.id);
  if(!authored&&(!importedId.test(row.id)||!numericId(Number(row.id))))return false;
  const {id,...patch}=row;
  if(authored&&(!patch.name||!patch.position))return false;
  if(!Object.entries(patch).every(([key,value])=>Object.hasOwn(fields,key)&&fields[key](value)))return false;
  ids.add(row.id);
 }
 return true;
}

export function settlementId(id) {
 return importedId.test(id)?Number(id):id;
}

export function settlementEdit(rows,id,patch,formerCapital) {
 const edits=new Map(rows.map(row=>[row.id,row]));
 const key=String(id);
 edits.set(key,{...edits.get(key),...patch,id:key});
 if(formerCapital!=null&&formerCapital!==id){
  const key=String(formerCapital);
  edits.set(key,{...edits.get(key),id:key,capital:false});
 }
 const next=[...edits.values()];
 if(!validSettlementEdits(next))throw Error('Enter valid settlement values and coordinates.');
 return next;
}
