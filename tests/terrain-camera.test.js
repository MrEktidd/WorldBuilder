import test from 'node:test';import assert from 'node:assert/strict';import {terrainFrame,meshGrid,terrainPan,terrainBlend,estimateTarget,MAX_RELIEF,TERRAIN_START_RANGE} from '../src/terrain-camera.js';import {buildLakeLevels} from '../src/lake-levels.js';import {normalizePhoto} from '../src/photo-materials.js';
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
test('camera basis is orthonormal and looks at target safely',()=>{for(const t of [0,35,68])for(const b of [-179,0,90]){const h=.0002,c=terrainFrame({yaw:1,pitch:.7,distance:1.0012},t,b,h);for(const pair of [[c.forward,c.right],[c.forward,c.up],[c.right,c.up],[c.center,c.east],[c.center,c.north]])assert.ok(Math.abs(dot(...pair))<1e-10);assert.ok(c.eye[2]>=MAX_RELIEF+.000219);const target=[0,0,h],rel=target.map((v,i)=>v-c.eye[i]);assert.ok(Math.abs(dot(rel,c.right))<1e-10);assert.ok(Math.abs(dot(rel,c.up))<1e-10);assert.ok(dot(rel,c.forward)>0);}});
test('mesh is bounded and contains valid 16-bit indices',()=>{for(const n of [112,144,224]){const m=meshGrid(n);assert.equal(m.indices.length,n*n*6);assert.equal(m.vertices.length,(n+1)**2*2);assert.ok(m.indices.every(i=>i<(n+1)**2));}});
test('dragging down moves forward and dragging right moves left at every heading',()=>{
 const expected=[[0,1,-1,0],[1,0,0,1],[0,-1,1,0],[-1,0,0,-1]];
 for(const tilt of [0,54,68])for(const [i,[east,north,leftEast,leftNorth]] of expected.entries()){
  const focus={yaw:0,pitch:0,distance:1.02};
  const camera=terrainFrame(focus,tilt,i*90,0,()=>0);
  for(const [dx,dy,x,y] of [[0,10,east,north],[10,0,leftEast,leftNorth],[0,-10,-east,-north]]){
   const view={...focus};
   terrainPan(view,dx,dy,camera,600);
   const direction=[view.yaw,view.pitch].map(v=>Math.abs(v)<1e-10?0:Math.sign(v));
   assert.deepEqual(direction,[x||0,y||0]);
  }
 }
});
test('terrain handoff is bounded and reversible across the zoom band',()=>{
 assert.equal(terrainBlend(TERRAIN_START_RANGE),0);
 assert.ok(Math.abs(terrainBlend(.027)-.5)<1e-12);
 assert.equal(terrainBlend(.018),1);
 assert.equal(terrainBlend(.0012),1);
 const ranges=[.04,.034,.027,.02,.01];
 assert.deepEqual(ranges.map(terrainBlend),ranges.slice().reverse().map(terrainBlend).reverse());
 for(let i=1;i<ranges.length;i++)assert.ok(terrainBlend(ranges[i])>terrainBlend(ranges[i-1]));
});
test('peaks in the smooth relief field survive and flat ground allows close viewing',()=>{
 const surface={width:4,height:1,data:new Uint8Array([25,6,1,0,100,11,1,0,25,6,1,0,0,0,0,0])};
 const fields={width:4,height:1,relief:new Uint8Array([16,128,128,255,242,128,128,255,16,128,128,255,0,128,128,0])};
 const peak=estimateTarget(surface,fields,-Math.PI/4,0);
 const plain=estimateTarget(surface,fields,Math.PI/4,0);
 assert.ok(peak>plain+.002);
 assert.equal(estimateTarget(surface,fields,3*Math.PI/4,0),0);
 const view={yaw:0,pitch:0,distance:1.0012};
 assert.ok(terrainFrame(view,54,0,0,()=>0).range<.00121);
 assert.ok(terrainFrame(view,54,0,0,()=>peak).range>.006);
});
test('connected lake has flat nonzero elevation; ocean remains zero',()=>{const w=12,h=8,data=new Uint8Array(w*h*4);for(let y=1;y<7;y++)for(let x=1;x<11;x++){const i=(y*w+x)*4;data.set([52,6,1,0],i);}for(let x=4;x<8;x++)data[(3*w+x)*4+2]=2;const r=buildLakeLevels({width:w,height:h,data});assert.ok(r.data[3*w+4]>0);assert.equal(r.data[3*w+4],r.data[3*w+7]);assert.equal(r.data[0],0);});
test('photo normalization retains contrast around neutral',()=>{const p=normalizePhoto(new Uint8Array([50,50,50,255,150,150,150,255]));assert.ok(p[0]<128&&p[1]>128);});
