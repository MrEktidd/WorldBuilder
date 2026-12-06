// The raster is a derived render cache, not the canonical world model.
import {derivePlanet} from './planet-model.js';
import {makeRiver,fromGeoJSON,deriveRivers,applyRiverAlpha} from './river-model.js';
import {importPolitics} from './politics-model.js';
import {importGoods} from './resource-model.js?v=0.1.72';
const W=4096,H=2048;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
let current=null;
function make(name,source){return {width:W,height:H,data:new Uint8Array(W*H*4),name,source,cells:0,rivers:0,notes:[]}}
function xy(lon,lat){return [(lon+180)/360*W,(90-lat)/180*H]}
function poly(data, points, elevation, biome, type, temperature = null, temp = 0, ownership = null, state = 0) {
 if (points.length < 3) return;
 const min = clamp(Math.floor(Math.min(...points.map(p => p[1]))), 0, H - 1);
 const max = clamp(Math.ceil(Math.max(...points.map(p => p[1]))), 0, H - 1);
 for (let y = min; y <= max; y++) {
  const hits = [];
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
   const a = points[i], b = points[j], scan = y + .5;
   if ((a[1] > scan) !== (b[1] > scan)) hits.push(a[0] + (scan - a[1]) * (b[0] - a[0]) / (b[1] - a[1]));
  }
  hits.sort((a, b) => a - b);
  for (let k = 0; k + 1 < hits.length; k += 2) {
   const start = Math.max(0, Math.ceil(hits[k] - .5));
   const end = Math.min(W - 1, Math.floor(hits[k + 1] - .5));
   for (let x = start; x <= end; x++) {
    const pixel = y * W + x, i = pixel * 4;
    data[i] = elevation;
    data[i + 1] = biome;
    data[i + 2] = type;
    if (temperature) temperature[pixel] = temp;
    if (ownership) ownership[pixel] = state;
   }
  }
 }
}
function line(data,points){for(let j=1;j<points.length;j++){const a=points[j-1],b=points[j];const d=Math.ceil(Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1])));if(d>W/2)continue;for(let k=0;k<=d;k++){const t=d?k/d:0,x=Math.round(a[0]+(b[0]-a[0])*t),y=Math.round(a[1]+(b[1]-a[1])*t);if(x>=0&&x<W&&y>=0&&y<H)data[(y*W+x)*4+3]=255;}}}
function fromFMG(j){
 const s=make(j.info.mapName||'Imported world','FMG full JSON'),p=j.pack;
 const geo=j.mapCoordinates||j.settings?.options?.map?.geography?.coordinates,w=j.info.width,h=j.info.height;
 if(!geo||!Number.isFinite(w)||!Number.isFinite(h)||w<=0||h<=0||!['lonW','lonT','latN','latT'].every(key=>Number.isFinite(geo[key]))||!Array.isArray(p.vertices)||!p.cells?.length||!Array.isArray(p.cells))throw Error('Invalid FMG full export');
 const geographic=([x,y])=>[geo.lonW+x/w*geo.lonT,geo.latN-y/h*geo.latT];
 const pos=point=>xy(...geographic(point));
 s.goods=importGoods(j,geographic);
 const politics=importPolitics(p,geographic,W,H);
 if (politics) {
  s.politics = politics.model;
  const populationScale = Number(j.settings?.populationRate) * Number(j.settings?.urbanization);
  if (Number.isFinite(populationScale) && populationScale > 0) s.politics.populationScale = populationScale;
 }
 const ownership=politics?.model.ownership.length?politics.model.ownership:null;
 const grid=j.grid?.cells;
 for(const c of p.cells){
  const type=c.h>=20?1:p.features?.[c.f]?.type==='lake'?2:0;
  const value=c.temp??grid?.temp?.[c.g]??grid?.[c.g]?.temp;
  const temp=type===1&&typeof value==='number'&&Number.isFinite(value)?Math.round(clamp(value,-79,60))+81:0;
  if(temp&&!s.temperature)s.temperature=new Uint8Array(W*H);
  const state=type===1?politics?.slots.get(c.state)??0:0;
  poly(s.data,c.v.map(i=>pos(p.vertices[i].p)),clamp(c.h,0,100),c.biome||0,type,s.temperature,temp,ownership,state);
 }
 s.planet=derivePlanet(j);s.cells=p.cells.length;s.riverModel=[];
 for(const r of p.rivers||[]){
  if(!r?.cells)continue;
  const points=r.cells.map(i=>p.cells[i]?.p).filter(Boolean).map(pos);
  const record=makeRiver(r.i??r.id??'river-'+s.riverModel.length,points,r);
  if(record.nodes.length>=2)s.riverModel.push(record);
 }
 refreshRivers(s);
 s.notes.push('River centerlines approximated from FMG cell centers. Import river GeoJSON for exact paths.');
 return s;
}
function fromCells(j,name){const s=make(name,'Cell GeoJSON');for(const f of j.features){if(f.geometry?.type!=='Polygon')continue;const p=f.properties||{},type=p.type==='lake'?2:p.type==='ocean'?0:1;const v=Number(p.height)||0;const h=type===1?18+Math.sqrt(Math.max(0,v/3.28084)):clamp(19+v/100,0,19);
 const value=p.temperature??p.temp;
 const temp=type===1&&typeof value==='number'&&Number.isFinite(value)?Math.round(clamp(value,-79,60))+81:0;
 if(temp&&!s.temperature)s.temperature=new Uint8Array(W*H);
 poly(s.data,f.geometry.coordinates[0].map(p=>xy(...p)),clamp(Math.round(h),0,100),p.biome||0,type,s.temperature,temp);s.cells++;}s.riverModel=[];s.notes.push('GeoJSON elevations are approximated from exported height values; full FMG JSON is preferred.');return s}
function refreshRivers(s){const {segments,alpha}=deriveRivers(s.riverModel,s.width,s.height);applyRiverAlpha(s.data,alpha);s.riverSegments=segments;s.rivers=s.riverModel.length;s.riverEdited=false;}
function addRivers(s,j){s.riverModel=fromGeoJSON(j);refreshRivers(s);s.notes=s.notes.filter(n=>!n.startsWith('River centerlines')&&!n.startsWith('River paths from GeoJSON'));s.notes.push('Editable river paths from GeoJSON; visual widths estimated from discharge.');}
self.onmessage=async ({data})=>{
 try {
  if(Object.hasOwn(data,'restore')){current=data.restore;return;}
  const task=!Array.isArray(data);
  const files=task?data.files:data;
  let full=null,cells=null,rivers=null;
  for(const file of files){
   postMessage({progress:'Reading '+file.name});
   if(!/\.geojson$|\.json$/i.test(file.name))throw Error('Choose an Azgaar Full JSON or a compatible GeoJSON export.');
   const json=JSON.parse(await file.text());
   if(json.pack&&json.info){
    if(full||cells)throw Error('Choose one geography export per world.');
    full={json,file};
   }else if(json.type==='FeatureCollection'&&Array.isArray(json.features)){
    const type=json.features.find(feature=>feature.geometry)?.geometry.type;
    if(type==='Polygon'){
     if(full||cells)throw Error('Choose one geography export per world.');
     cells={json,file};
    }else if(type==='LineString'||json.worldbuilderLayer==='rivers'){
     if(rivers)throw Error('Choose one Rivers GeoJSON export.');
     rivers={json,file};
    }else throw Error('Unsupported GeoJSON geometry.');
   }else throw Error('Unsupported world export.');
  }
  if(task&&data.riversOnly&&(full||cells||!rivers))throw Error('Choose Rivers GeoJSON. To import another geography, create a new world.');
  postMessage({progress:'Rasterizing world geography'});
  let surface;
  if(full)surface=fromFMG(full.json);
  else if(cells)surface=fromCells(cells.json,cells.file.name.replace(/\s+Cells.*|\.geojson$/i,''));
  const base=task?data.base:current;
  if(!surface&&rivers&&base)surface={...base,data:base.data.slice(),notes:[...base.notes]};
  if(!surface)throw Error('Choose an Azgaar Full JSON or Cells GeoJSON geography export.');
  if(rivers)addRivers(surface,rivers.json);
  if(task){
   const sourceFiles=[(full??cells)?.file,rivers?.file].filter(Boolean);
   postMessage({result:{surface,sourceFiles}},[surface.data.buffer]);
  }else{
   current=surface;
   const copy=surface.data.slice();
   postMessage({surface:{...surface,data:copy}},[copy.buffer]);
  }
 }catch(error){postMessage({error:error.message});}
};
