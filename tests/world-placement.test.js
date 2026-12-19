import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectorFixture} from './world-inspector-smoke.mjs';
import {buildCellData,CellData} from '../src/world/cell-data.js';
import {mappedBounds,minimumRadius,placementFor,landSolidAngle,transformCells,mapPoint,inversePoint,resampleSurface,transformSurface,transformMapLayers,validPlacement,LAND_LATITUDE_LIMIT,MAP_LATITUDE_LIMIT} from '../src/world/world-placement.js';
import {parseLayer} from '../src/world/map-layers.js';
import {geoPoint,toGeographic,makeRiver} from '../src/river-model.js';

function fixture(){
 const source=structuredClone(inspectorFixture);
 source.pack.cells[0].c=[11];source.pack.cells[1].c=[10];
 return buildCellData(source,([x,y])=>[x-180,90-y]);
}
test('larger planet changes mapped land coverage and smaller fit expands it without clipping',()=>{
 const data=fixture(),before=structuredClone(data),bounds=mappedBounds(data),reference=6371;
 const fit=minimumRadius(bounds,reference),large=placementFor(bounds,reference,reference*2);
 assert.ok(fit<reference);
 assert.ok(landSolidAngle(data,large)<landSolidAngle(data));
 const fitted=placementFor(bounds,reference,fit);
 assert.ok(landSolidAngle(data,fitted)>landSolidAngle(data));
 assert.throws(()=>placementFor(bounds,reference,fit*.99),/too small/);
 const scaled=transformCells(data,large);
 assert.deepEqual(scaled.ids,data.ids);
 assert.deepEqual(scaled.adjacency,data.adjacency);
 assert.ok(Math.abs(landSolidAngle(scaled)-landSolidAngle(data,large))<1e-6);
 const cells=new CellData(scaled);
 const pos=mapPoint([...data.centers.subarray(0,2)],large);
 assert.equal(cells.pick(...pos),0);
 assert.deepEqual(inversePoint(pos,large),[...data.centers.subarray(0,2)]);
 const atFit=transformCells(data,fitted);
 assert.ok(atFit.bounds.every((v,i)=>Math.abs(v)<=(i%2===0?180:90)));
 assert.deepEqual(data,before);
});
test('scaled raster and imported deposits share the same placement',()=>{
 const cellData=fixture(),p=placementFor(mappedBounds(cellData),20,40),width=360,height=180;
 const data=new Uint8Array(width*height*4);
 for(let y=49;y<107;y++)for(let x=120;x<220;x++)data[(y*width+x)*4+2]=1;
 const source={name:'Fixture',source:'FMG full JSON',width,height,data,cellData,notes:[],riverModel:[],
  goods:{version:1,goods:[{i:1,name:'Moonstone'}],deposits:[{cellId:10,goodId:1,position:[-42,26]}]}};
 const before=structuredClone(source),scaled=transformSurface(source,p);
 assert.deepEqual(scaled.data,resampleSurface(source,p).data);
 const point=scaled.goods.deposits[0].position;
 assert.deepEqual(point,mapPoint([-42,26],p));
 assert.equal(new CellData(scaled.cellData).pick(...point),0);
 assert.equal(scaled.data[(Math.floor(90-point[1])*width+Math.floor(point[0]+180))*4+2],1);
 const reload=transformSurface(source,JSON.parse(JSON.stringify(p)));
 assert.deepEqual(reload,scaled);
 assert.deepEqual(source,before);
 assert.equal(validPlacement(p),true);
 assert.equal(validPlacement({version:1,scale:-1,lon:0,lat:0}),false);
});

test('fit prioritizes land over a full-globe ocean margin without deleting cells',()=>{
 const source={pack:{vertices:[],cells:[]}};
 const xs=[0,100,200,260,360],ys=[0,40,140,180];
 for(const y of ys)for(const x of xs)source.pack.vertices.push({p:[x,y]});
 for(let y=0;y<3;y++)for(let x=0;x<4;x++){
  const i=y*4+x,a=y*5+x,land=y===1&&(x===1||x===2);
  const c=[x>0?i-1:null,x<3?i+1:null,y>0?i-4:null,y<2?i+4:null].filter(n=>n!==null);
  source.pack.cells.push({i,p:[(xs[x]+xs[x+1])/2,(ys[y]+ys[y+1])/2],v:[a,a+1,a+6,a+5],h:land?40:5,c});
 }
 const data=buildCellData(source,([x,y])=>[x-180,90-y]);
 const bounds=mappedBounds(data),radius=minimumRadius(bounds,6371);
 assert.ok(radius>6371*.8&&radius<6371*.9);
 const p=placementFor(bounds,6371,radius);
 assert.ok(p.margins);
 assert.ok(validPlacement(p));
 const scaled=transformCells(data,p);
 assert.equal(scaled.ids.length,data.ids.length);
 assert.deepEqual(scaled.adjacency,data.adjacency);
 assert.ok(scaled.areas.every(a=>a>0));
 assert.ok(scaled.bounds.every((v,i)=>Math.abs(v)<=(i%2===0?180:90)));
 assert.ok(landSolidAngle(scaled)>landSolidAngle(data));
 assert.ok(Math.abs(scaled.areas.reduce((a,b)=>a+b,0)-4*Math.PI*Math.sin(MAP_LATITUDE_LIMIT*Math.PI/180))<1e-5);
 for(let i=0;i<scaled.ids.length;i++){
  const limit=scaled.kinds[i]===1?LAND_LATITUDE_LIMIT:MAP_LATITUDE_LIMIT;
  assert.ok(Math.abs(scaled.bounds[i*4+1])<=limit+1e-5);
  assert.ok(Math.abs(scaled.bounds[i*4+3])<=limit+1e-5);
 }
 const cells=new CellData(scaled);
 for(let i=0;i<data.ids.length;i++){
  const before=[...data.centers.subarray(i*2,i*2+2)],after=mapPoint(before,p);
  assert.equal(cells.pick(...after),i);
  assert.ok(inversePoint(after,p).every((n,j)=>Math.abs(n-before[j])<1e-8));
 }
});

test('polar protection recenters high-latitude land without changing cell IDs or adjacency',()=>{
 for(const sign of [-1,1]){
  const original=fixture();
  const data=transformCells(original,{version:1,scale:.3,lon:0,lat:sign*76});
  const bounds=mappedBounds(data),p=placementFor(bounds,6371,6371);
  const scaled=transformCells(data,p);
  assert.deepEqual(scaled.ids,data.ids);
  assert.deepEqual(scaled.adjacency,data.adjacency);
  assert.ok(scaled.bounds.every((value,i)=>i%2===0||Math.abs(value)<=LAND_LATITUDE_LIMIT+1e-5));
  const cells=new CellData(scaled);
  for(let i=0;i<data.ids.length;i++){
   const source=[...data.centers.subarray(i*2,i*2+2)],target=mapPoint(source,p);
   assert.equal(cells.pick(...target),i);
   assert.ok(inversePoint(target,p).every((x,j)=>Math.abs(x-source[j])<1e-8));
  }
 }
});
test('a fitted globe with land across all source latitudes reserves both polar caps',()=>{
 const bounds={west:-180,east:180,south:-90,north:90,land:{west:-180,east:180,south:-90,north:90}};
 const radius=minimumRadius(bounds,6371);
 assert.equal(radius,6371*1.5);
 const p=placementFor(bounds,6371,radius);
 assert.ok(Math.abs(mapPoint([0,-90],p)[1]+LAND_LATITUDE_LIMIT)<1e-8);
 assert.ok(Math.abs(mapPoint([0,90],p)[1]-LAND_LATITUDE_LIMIT)<1e-8);
 assert.throws(()=>placementFor(bounds,6371,6371),/polar buffers/);
 const surface={width:360,height:180,data:new Uint8Array(360*180*4)};
 for(let i=2;i<surface.data.length;i+=4)surface.data[i]=1;
 const preview=resampleSurface(surface,p,360,180);
 for(let y=0;y<180;y++){
  if(y>=30&&y<150)continue;
  for(let x=0;x<360;x++)assert.equal(preview.data[(y*360+x)*4+2],0);
 }
});

test('fitted geography keeps river, political and companion layer references aligned',()=>{
 const cellData=fixture(),p=placementFor(mappedBounds(cellData),4000,8000);
 const a=[-43,22],b=[-41,23],width=360,height=180;
 const source={width,height,cellData,notes:[],data:new Uint8Array(width*height*4),
  riverModel:[makeRiver('0',[geoPoint(...a),geoPoint(...b)])],
  politics:{width,height,states:[{id:1,position:a}],burgs:[{id:7,position:b}],
   boundaries:new Float32Array([...a,...b]),boundaryOwners:[1,2],ownership:new Uint16Array(width*height)}};
 const layer=(kind,type,coordinates,properties)=>parseLayer(kind,{
  type:'FeatureCollection',features:[{type:'Feature',geometry:{type,coordinates},properties:{id:1,...properties}}]});
 const marker=layer('markers','Point',a,{name:'Ford'});
 const route=layer('routes','LineString',[a,b],{group:'roads'});
 const zone=layer('zones','Polygon',[[a,[-41,22],b,[-43,23],a]],{name:'Vale',color:'#ffff00',cells:[10]});
 const s=transformSurface(source,p),layers=transformMapLayers({markers:marker,routes:route,zones:zone},p);
 const start=mapPoint(a,p),end=mapPoint(b,p);
 assert.deepEqual(s.politics.states[0].position,start);
 assert.deepEqual(s.politics.burgs[0].position,end);
 assert.deepEqual([...s.politics.boundaries],[...start,...end]);
 assert.deepEqual(s.politics.boundaryOwners,[1,2]);
 assert.equal(s.riverModel[0].id,'0');
 assert.ok(toGeographic(s.riverModel[0].nodes[0]).every((x,i)=>Math.abs(x-start[i])<1e-8));
 assert.deepEqual(layers.markers[0].position,start);
 assert.deepEqual(layers.routes[0].points,[start,end]);
 assert.deepEqual(layers.zones[0].polygons[0][0][0],start);
 assert.deepEqual(layers.zones[0].cells,[10]);
 assert.ok(layers.routes[0].radians<route[0].radians);
 assert.ok(layers.zones[0].area<zone[0].area);
 assert.deepEqual(marker[0].position,a);
});
