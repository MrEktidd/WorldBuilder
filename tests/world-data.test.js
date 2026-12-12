import assert from 'node:assert/strict';
import {test} from 'node:test';
import {performance} from 'node:perf_hooks';
import {CellData,buildCellData,cellPopulation,cellRings,cellTransfers} from '../src/world/cell-data.js';
import {cellsInView} from '../src/world/cell-index.js';
import {pick} from '../src/geo.js';
import {rasterizeCellSlots,themePixels} from '../src/world/thematic-data.js';
import {WorldEntities} from '../src/world-entities.js';
import {settlementEdit,validSettlementEdits} from '../src/world/settlements.js';
import {queryRows} from '../src/studio/world-database.js';
import {inspectorFixture} from './world-inspector-smoke.mjs';

const geographic=([x,y])=>[x-180,90-y];
const id='wb-9f466f12-bee5-417c-8e23-9f298d824b33';
const box=(x,y,width=1,height=1)=>[[x,y],[x+width,y],[x+width,y+height],[x,y+height],[x,y]];
const feature=(id,coordinates,properties={})=>({geometry:{type:'Polygon',coordinates},properties:{id,...properties}});

test('regional viewport culling includes coastal-sized polygons in every corner across the longitude seam',()=>{
 const view={yaw:179*Math.PI/180,pitch:35*Math.PI/180,distance:1.38};
 const width=1440,height=800;
 const corners=[[0,0],[width,0],[0,height],[width,height]].map(([x,y])=>pick(x,y,width,height,view));
 const features=corners.map(({lon,lat},i)=>feature(i,[box(lon-.02,lat-.02,.04,.04)]));
 features.push(feature(4,[box(0,0)]));
 const data=buildCellData({type:'FeatureCollection',features});
 const visible=cellsInView(data.index,view,width/height,10,data.bounds);
 assert.deepEqual([...visible].sort(),[0,1,2,3]);
});

test('Full JSON preserves sparse cell IDs and adjacency, grid climate and optional civilization fields',()=>{
 const json=structuredClone(inspectorFixture);
 Object.assign(json.pack.cells[0],{c:[11],g:9,pop:0,province:0,r:12,area:62,market:2,development:0,prosperity:1,routes:{11:7}});
 Object.assign(json.pack.cells[1],{c:[],g:10,pop:4});
 json.grid={cells:[{i:9,temp:0,prec:17},{i:10,temp:-12}]};
 const data=buildCellData(json,geographic);
 const cells=new CellData(data);
 assert.deepEqual([...data.ids],[10,11]);
 assert.deepEqual([...cells.neighbors(0)],[11]);
 assert.deepEqual([...cells.neighbors(1)],[]);
 assert.deepEqual([...data.routeIds],[7]);
 for(const [key,value] of Object.entries({temperature:0,precipitation:17,province:0,river:12,
  sourceArea:62,market:2,development:0,prosperity:1,good:1})){
  assert.equal(cells.value(0,key),value);
 }
 assert.equal(cells.value(1,'religion'),null);
 assert.equal(cells.value(1,'precipitation'),null);
 assert.equal(cellPopulation(data,0),0);
 assert.equal(cellPopulation(data,1),4000);
 assert.equal(cells.pick(-42,9),0);
 assert.equal(cells.pick(18,9),1);
 assert.equal(cells.pick(90,9),-1);
 assert.equal(cells.pick(NaN,9),-1);
 assert.equal(cells.pick(-5,9),0,'Boundary picking uses the lower source ID');
 assert.deepEqual([...cellRings(data,0)[0]],[-60,41,-5,41,-5,-17,-60,-17]);
 assert.equal(cells.row(11),1);
 delete json.settings.populationRate;
 assert.equal(cellPopulation(buildCellData(json,geographic),1),null);
 assert.equal(new Set(cellTransfers(data)).size,cellTransfers(data).length);
 json.pack.cells[0].i=11;
 assert.throws(()=>buildCellData(json,geographic),/duplicate geographical cell ID/);
});

test('GeoJSON preserves gaps and holes, wraps the seam and calculates latitude-weighted area',()=>{
 const geometry=[
  feature(4,[box(179,88,2,1)],{type:'island',population:4,neighbors:[9],state:0,biome:0}),
  feature(9,[box(-2,0,4,4),box(-1,1,2,2)],{type:'island',population:0}),
  feature(5,[box(1,6)],{type:'island'})
 ];
 const data=buildCellData({features:geometry}),cells=new CellData(data);
 assert.equal(cells.pick(179.5,88.5),0);
 assert.equal(cells.pick(-179.5,88.5),0);
 assert.equal(cells.pick(0,2),-1);
 assert.equal(cells.pick(1.5,2),1);
 assert.equal(cells.value(1,'culture'),null);
 assert.equal(cells.neighbors(1),null);
 assert.equal(cellPopulation(data,0),4);
 assert.equal(cellPopulation(data,1),0);
 assert.equal(cellPopulation(data,2),null);
 assert.ok(data.areas[0]<data.areas[2]/10);
 const slots=rasterizeCellSlots(data,720,360);
 assert.equal(slots[2*720],1);
 assert.equal(slots[2*720+719],1);
 assert.equal(slots[175*720+360],0);
 const empty=themePixels(data,slots,{kind:'state',radius:6371,colors:{}});
 assert.deepEqual([...empty.subarray(4*(2*720),4*(2*720)+4)],[188,183,162,255]);
 assert.deepEqual([...empty.subarray(4*(175*720+360),4*(175*720+360)+4)],[0,0,0,0]);
});

const state={id:2,name:'Aster',source:{fullName:'The Aster Republic',capital:3,rural:12,urban:2,culture:6}};
const burg={id:3,name:'Birch',position:[5,6],stateId:2,cultureId:6,capital:true,source:{population:2}};
const model={states:[state],burgs:[burg],ruralPopulationScale:100,populationScale:200,cultures:{6:'Asterfolk'}};
const newBurg={name:'Acre',position:[15,16],stateId:2,population:900,capital:true,port:true};
const empty={overrides:[],settlements:[]};

test('the registry resolves authored records, effective capital, population provenance and affiliations',()=>{
 const directory=new WorldEntities(model);
 assert.equal(directory.population(directory.get('state:2')),1600);
 const settlements=settlementEdit([],id,newBurg,3);
 const overrides=[
  {id:'state:2',name:'Star Coast',population:5000,populationMode:'calculated'},
  {id:'culture:6',name:'Asters'}, {id:'burg:3',name:'Old Birch',population:700}
 ];
 directory.update(null,{settlements,overrides});
 assert.equal(directory.get('burg:'+id).record.capital,true);
 assert.deepEqual(directory.get('burg:'+id).position,[15,16]);
 assert.equal(directory.capital(state).id,id);
 assert.equal(directory.get('burg:3').record.capital,false);
 assert.equal(directory.get('burg:3').record.sourcePopulation,400);
 assert.equal(directory.get('burg:3').record.population,700);
 assert.equal(directory.affiliation('cultures',6),'Asters');
 assert.equal(directory.population(directory.get('state:2')),5000,'Authored totals remain authoritative');
 assert.equal(burg.name,'Birch');
 assert.deepEqual(burg.position,[5,6]);
 directory.update(null,{settlements,overrides:overrides.map(row=>({...row,population:null}))});
 assert.deepEqual(directory.populationDetails(directory.get('state:2')),{value:2500,rural:1200,urban:1300,provenance:'calculated'});
 assert.equal(directory.settlements.get(2)[0].id,id);
 let moved=settlementEdit(settlements,id,{position:[-179,90],stateId:0,capital:false,population:null});
 directory.update(null,{...empty,settlements:moved});
 assert.deepEqual(directory.get('burg:'+id).position,[-179,90]);
 assert.equal(directory.get('burg:'+id).record.population,null);
 directory.update(null,{...empty,settlements:settlementEdit(moved,3,{deleted:true})});
 assert.equal(directory.get('burg:3'),null);
 assert.equal(directory.removed.get(3).imported,burg);
 directory.update(null,{...empty,settlements:settlementEdit(moved,3,{deleted:false})});
 assert.equal(directory.get('burg:3').name,'Birch');
 assert.equal(validSettlementEdits([settlements[0],settlements[0]]),false);
 assert.throws(()=>settlementEdit(settlements,id,{position:[181,0]}),/valid settlement/);
 assert.throws(()=>settlementEdit(settlements,id,{population:-1}),/valid settlement/);
 assert.throws(()=>settlementEdit([],id,{name:'No position'}),/valid settlement/);
 const sort={value:entry=>entry.record.population};
 const rows=[...directory.entries.values()].filter(entry=>entry.type==='burg');
 assert.deepEqual(queryRows(rows,'',()=>true,sort,-1).map(entry=>entry.name),['Birch','Acre']);
 assert.deepEqual(queryRows(rows,'ac',entry=>entry.record.stateId===0,sort,1).map(entry=>entry.name),['Acre']);
});

test('cell associations follow an authored move independently of territorial ownership',()=>{
 const data=buildCellData(inspectorFixture,geographic);
 const directory=new WorldEntities(model);
 directory.update({cellData:data},{...empty,settlements:settlementEdit([],id,{...newBurg,position:[-42,9]})});
 assert.equal(directory.settlementsAt(0)[0].id,id);
 directory.update({cellData:data},{...empty,settlements:settlementEdit([],id,{...newBurg,position:[18,9]})});
 assert.ok(directory.settlementsAt(1).some(record=>record.id===id));
 assert.equal(directory.settlementsAt(0).length,0);
 assert.equal(directory.cells.value(1,'state'),81);
 assert.equal(directory.get('burg:'+id).record.stateId,2);
});

test('index, picking and thematic raster pass on 200,000 shared-vertex FMG cells',t=>{
 const rows=400,cols=500,vertices=[],cells=[];
 for(let y=0;y<=rows;y++)for(let x=0;x<=cols;x++)vertices.push({p:[x,y]});
 for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
  const a=y*(cols+1)+x,i=cells.length;
  cells.push({i,v:[a,a+1,a+cols+2,a+cols+1],c:x?[i-1]:[],p:[x+.5,y+.5],h:35,biome:6,state:1,culture:1,
   religion:y%2,pop:2,g:i});
 }
 const now=performance.now();
 const data=buildCellData({pack:{vertices,cells},settings:{populationRate:100}},([x,y])=>[x*.2-50,60-y*.2]);
 const built=performance.now(),index=new CellData(data);
 for(let i=0;i<1000;i++){
  const x=i%cols,y=i%rows;
  assert.equal(index.pick((x+.5)*.2-50,60-(y+.5)*.2),y*cols+x);
 }
 const queries=performance.now();
 assert.ok(cellsInView(data.index,{yaw:0,pitch:0,distance:1.04},1,3601).size<=3601);
 const slots=rasterizeCellSlots(data,2048,1024);
 const pixels=themePixels(data,slots,{kind:'population',colors:{},radius:6371});
 assert.equal(pixels.byteLength,8*1024*1024);
 const bytes=cellTransfers(data).reduce((sum,buffer)=>sum+buffer.byteLength,0);
 assert.ok(bytes<32*1024*1024);
 t.diagnostic('200k synthetic cells · '+(bytes/1048576).toFixed(1)+' MiB typed data · build '+Math.round(built-now)+
  ' ms · 1,000 picks '+Math.round(queries-built)+' ms · thematic '+Math.round(performance.now()-queries)+' ms');
});
