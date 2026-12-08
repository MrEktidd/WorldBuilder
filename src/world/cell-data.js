import {buildCellIndex,cellCandidates,nearLongitude,ringArea,ringContains} from './cell-index.js';

export const CELL_CACHE_VERSION=1;
const fullFields={
 elevation:'h',biome:'biome',feature:'f',river:'r',state:'state',province:'province',burg:'burg',
 culture:'culture',religion:'religion',population:'pop',sourceArea:'area',development:'development',
 prosperity:'prosperity',good:'good',market:'market',grid:'g',coast:'t',haven:'haven',harbor:'harbor',
 flux:'fl',confluence:'conf',suitability:'s'
};
const geoFields={elevation:'height',biome:'biome',state:'state',province:'province',culture:'culture',
 religion:'religion',population:'population'};
const number=value=>Number.isFinite(value)?value:NaN;
const sourceId=id=>Number.isInteger(id)&&id>=0&&id<0xffffffff;
const point=p=>Array.isArray(p)&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&Math.abs(p[1])<=90;
const indexes=values=>values.filter(sourceId);

export function buildCellData(source,geographic) {
 const full=Boolean(geographic);
 const pack=source.pack;
 const records=full?pack.cells:source.features.filter(feature=>feature?.geometry?.type==='Polygon');
 const count=records.length, ids=new Uint32Array(count), used=new Set();
 const centers=new Float32Array(count*2).fill(NaN), bounds=new Float32Array(count*4).fill(NaN);
 const areas=new Float64Array(count).fill(NaN);
 const cellRings=new Uint32Array(count+1), neighbors=new Uint32Array(count+1), routes=new Uint32Array(count+1);
 const ringStarts=[0], routeIds=[], geoVertices=[];
 const coordinatesFor=record=>full?[record.v]:record.geometry.coordinates;
 const neighborsFor=record=>full?record.c:record.properties?.neighbors;
 let vertexCapacity=0,neighborCapacity=0;
 for(const record of records){
  for(const ring of coordinatesFor(record)??[])if(Array.isArray(ring))vertexCapacity+=ring.length;
  const adjacent=neighborsFor(record);
  if(Array.isArray(adjacent))neighborCapacity+=adjacent.length;
 }
 const ringVertices=new Uint32Array(vertexCapacity), adjacency=new Uint32Array(neighborCapacity);
 let vertexCount=0,neighborCount=0;
 const vertexIndex=full&&pack.vertices.some((vertex,index)=>vertex?.i!=null&&vertex.i!==index)?
  new Map(pack.vertices.map((vertex,index)=>[vertex?.i??index,index])):null;
 const vertices=full?new Float32Array(pack.vertices.length*2):null;
 if(full){
  for(const [index,vertex] of pack.vertices.entries()){
   const position=Array.isArray(vertex?.p)?geographic(vertex.p):null;
   vertices.set(point(position)?position:[NaN,NaN],index*2);
  }
 }
 const features=new Map((pack?.features??[]).flatMap((record,index)=>record?[[record.i??index,record]]:[]));
 const water=new Map([['ocean',0],['lake',2],['land',1],['island',1],['continent',1]]);
 const kinds=new Uint8Array(count).fill(255);
 const columns={};
 const fields=Object.entries(full?fullFields:geoFields);
 const grid=source.grid?.cells;
 const gridById=Array.isArray(grid)&&grid.some((cell,index)=>cell?.i!=null&&cell.i!==index)?
  new Map(grid.map((cell,index)=>[cell?.i??index,cell])):null;
 const write=(key,index,value)=>{
  if(!Number.isFinite(value))return;
  const exact32=Math.fround(value)===value;
  let column=columns[key];
  if(!column)column=columns[key]=new (exact32?Float32Array:Float64Array)(count).fill(NaN);
  else if(!exact32&&column instanceof Float32Array)column=columns[key]=Float64Array.from(column);
  column[index]=value;
 };
 for(let i=0;i<count;i++){
  const record=records[i], p=full?record:record.properties??{};
  const id=(full?p.i:p.id??record.id)??i;
  if(!sourceId(id)||used.has(id))throw Error('Invalid or duplicate geographical cell ID.');
  used.add(id);
  ids[i]=id;
  for(const [key,field] of fields)write(key,i,p[field]);
  const h=number(p.h);
  const type=full?features.get(p.f)?.type:p.type;
  kinds[i]=full&&Number.isFinite(h)?(h>=20?1:type==='lake'?2:0):water.get(type)??255;
  const climate=gridById?gridById.get(p.g):Array.isArray(grid)?grid[p.g]:null;
  write('temperature',i,p.temp??p.temperature??climate?.temp??grid?.temp?.[p.g]);
  write('precipitation',i,p.prec??p.precipitation??climate?.prec??grid?.prec?.[p.g]);
  const adjacent=neighborsFor(record);
  if(Array.isArray(adjacent)){
   write('adjacency',i,1);
   for(const neighbor of adjacent)if(sourceId(neighbor))adjacency[neighborCount++]=neighbor;
  }
  const links=p.routes;
  if(links&&typeof links==='object'){
   write('routeLinks',i,1);
   for(const route of new Set(indexes(Object.values(links))))routeIds.push(route);
  }
  neighbors[i+1]=neighborCount;
  routes[i+1]=routeIds.length;

  const rings=coordinatesFor(record);
  let west=Infinity,south=Infinity,east=-Infinity,north=-Infinity,area=0,reference;
  for(const [ringIndex,ring] of (rings??[]).entries()){
   if(!Array.isArray(ring)||ring.length<3)break;
   const mapped=full&&vertexIndex?ring.map(id=>vertexIndex.get(id)):ring;
   if(full?mapped.some(index=>index===undefined||!Number.isFinite(vertices[index*2])):mapped.some(p=>!point(p)))break;
   const coordinates=[];
   for(const vertex of mapped){
    const rawLon=full?vertices[vertex*2]:vertex[0], lat=full?vertices[vertex*2+1]:vertex[1];
    reference??=rawLon;
    const lon=full?rawLon:nearLongitude(rawLon,coordinates.at(-2)??reference);
    coordinates.push(lon,lat);
    west=Math.min(west,lon);east=Math.max(east,lon);south=Math.min(south,lat);north=Math.max(north,lat);
    if(full)ringVertices[vertexCount++]=vertex;
    else{
     ringVertices[vertexCount++]=geoVertices.length/2;
     geoVertices.push(lon,lat);
    }
   }
   ringStarts.push(vertexCount);
   area+=(ringIndex===0?1:-1)*ringArea(coordinates);
  }
  cellRings[i+1]=ringStarts.length-1;
  if(Number.isFinite(west)){
   bounds.set([west,south,east,north],i*4);
   if(area>0)areas[i]=area;
  }
  const center=full&&Array.isArray(p.p)?geographic(p.p):null;
  if(point(center))centers.set(center,i*2);
 }
 const settings=source.settings??{}, population=settings.options?.map?.units?.population;
 const scale=Number(population?.scale??settings.populationRate);
 const catalogs={};
 for(const key of ['features','provinces','cultures','religions','markets','routes']){
  const rows=pack?.[key];
  if(!Array.isArray(rows))continue;
  catalogs[key]=rows.flatMap(record=>{
   if(!record||!sourceId(record.i)||record.removed)return [];
   const {i,name,color,type,form,code,origin,state,center,burg,feature,group}=record;
   return [{i,name,color,type,form,code,origin,state,center,burg,feature,group}];
  });
 }
 return {
  version:CELL_CACHE_VERSION, format:full?'fmg':'geojson', ids, centers, bounds, areas, kinds, columns,
  vertices:vertices??Float32Array.from(geoVertices), ringVertices:ringVertices.subarray(0,vertexCount),
  ringStarts:Uint32Array.from(ringStarts), cellRings, neighbors, adjacency:adjacency.subarray(0,neighborCount),
  routes, routeIds:Uint32Array.from(routeIds), index:buildCellIndex(bounds), catalogs,
  populationScale:full?(scale>0&&Number.isFinite(scale)?scale:null):1,
  heightUnit:settings.heightUnit??settings.options?.map?.units?.height?.unit??null,
  temperatureUnit:'°C'
 };
}

export function validCellCache(data){
 if(!data||data.version!==CELL_CACHE_VERSION||!(data.ids instanceof Uint32Array))return false;
 const count=data.ids.length;
 return data.centers instanceof Float32Array&&data.centers.length===count*2&&
  data.bounds instanceof Float32Array&&data.bounds.length===count*4&&
  data.areas instanceof Float64Array&&data.areas.length===count&&
  data.kinds instanceof Uint8Array&&data.kinds.length===count&&
  data.cellRings instanceof Uint32Array&&data.cellRings.length===count+1&&
  data.ringStarts instanceof Uint32Array&&data.ringVertices instanceof Uint32Array&&data.vertices instanceof Float32Array&&
  data.neighbors instanceof Uint32Array&&data.neighbors.length===count+1&&data.adjacency instanceof Uint32Array&&
  data.routes instanceof Uint32Array&&data.routes.length===count+1&&data.routeIds instanceof Uint32Array&&
  data.index?.offsets instanceof Uint32Array&&data.index.cells instanceof Uint32Array&&
  data.columns&&Object.values(data.columns).every(column=>
   (column instanceof Float32Array||column instanceof Float64Array)&&column.length===count);
}

export function cellValue(data,index,key) {
 const value=data?.columns[key]?.[index];
 return Number.isFinite(value)?value:null;
}

export function cellPopulation(data,index) {
 const value=cellValue(data,index,'population');
 const total=value*data.populationScale;
 return value!==null&&value>=0&&data.populationScale!==null&&Number.isFinite(total)?total:null;
}

export function cellRings(data,index) {
 const rings=[];
 for(let ring=data.cellRings[index];ring<data.cellRings[index+1];ring++){
  const start=data.ringStarts[ring],end=data.ringStarts[ring+1];
  const points=new Float64Array((end-start)*2);
  for(let i=start;i<end;i++){
   const vertex=data.ringVertices[i]*2;
   points[(i-start)*2]=data.vertices[vertex];
   points[(i-start)*2+1]=data.vertices[vertex+1];
  }
  rings.push(points);
 }
 return rings;
}

export class CellData {
 constructor(data) {this.data=data??null;}
 value(index,key){return cellValue(this.data,index,key);}
 row(id){
  // FMG usually exports sequential IDs. Sparse IDs need an index only if queried.
  if(!this.data||!sourceId(id))return -1;
  if(this.data.ids[id]===id)return id;
  this.rows??=new Map(Array.from(this.data.ids,(id,index)=>[id,index]));
  return this.rows.get(id)??-1;
 }
 neighbors(index){
  const d=this.data;
  return this.value(index,'adjacency')===null?null:d.adjacency.subarray(d.neighbors[index],d.neighbors[index+1]);
 }
 pick(lon,lat){
  const d=this.data;
  if(!d||!Number.isFinite(lon)||!Number.isFinite(lat)||Math.abs(lat)>90)return -1;
  let best=-1;
  for(const index of cellCandidates(d.index,lon,lat)){
   const start=index*4, west=d.bounds[start],east=d.bounds[start+2];
   const x=nearLongitude(lon,(west+east)/2);
   if(x<west||x>east||lat<d.bounds[start+1]||lat>d.bounds[start+3])continue;
   const [outer,...holes]=cellRings(d,index);
   if(ringContains(outer,x,lat)&&!holes.some(ring=>ringContains(ring,x,lat))&&
      (best===-1||d.ids[index]<d.ids[best]))best=index;
  }
  return best;
 }
}

export function cellTransfers(data) {
 return Object.values({...data,...data.columns,...data.index})
  .filter(ArrayBuffer.isView).map(array=>array.buffer);
}
