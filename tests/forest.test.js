import test from 'node:test';import assert from 'node:assert/strict';import {visibleTiles,tileCandidates,forestBudget,classifyLOD,SPECIES,STAND_STRIDE} from '../src/forest-ecology.js';import {treeMesh,propMesh,canopyMesh,STAND_TRIANGLES} from '../src/vegetation-mesh.js';import {terrainFrame} from '../src/terrain-camera.js';
test('all mesh variants finite and bounded, LOD geometry decreases',()=>{for(let s=0;s<SPECIES.length;s++)for(let v=0;v<2;v++){const ms=[0,1,2].map(l=>treeMesh(s,l,v));for(const m of ms){assert.ok(m.vertices.every(Number.isFinite));assert.ok(m.indices.every(i=>i<m.vertices.length/8));assert.equal(m.indices.length%3,0);}assert.ok(ms[0].indices.length>ms[1].indices.length&&ms[1].indices.length>ms[2].indices.length);}for(let p=0;p<5;p++)assert.ok(propMesh(p).indices.length>0);});
test('geographic forest stable and wraps longitude',()=>{const a=visibleTiles(Math.PI,0,8032000,700),b=visibleTiles(-Math.PI,0,8032000,700);assert.deepEqual(a.map(t=>t.key).sort(),b.map(t=>t.key).sort());const p=tileCandidates(a[0],8032000,27);assert.deepEqual(p,tileCandidates(a[0],8032000,27));assert.equal(p.length,256);assert.notDeepEqual(p,tileCandidates(a[0],8032000,28));});
test('forest screen LOD and budget',()=>{const b=forestBudget('high','auto');assert.equal(classifyLOD(50,20,720,b,.5),0);assert.equal(classifyLOD(400,20,720,b,.5),1);assert.equal(classifyLOD(1500,20,720,b,.5),2);assert.ok(b.max<=7500);});
test('distant stand tiles wrap independently and have a fixed triangle cost',()=>{
 const radius=8032000,budget=forestBudget('auto','auto');
 const tiles=visibleTiles(Math.PI,0,radius,budget.standReach,STAND_STRIDE);
 const wrapped=visibleTiles(-Math.PI,0,radius,budget.standReach,STAND_STRIDE);
 assert.deepEqual(tiles.map(t=>t.key).sort(),wrapped.map(t=>t.key).sort());
 assert.ok(tiles.some(t=>t.d>budget.reach*3));
 const closeKeys=new Set(visibleTiles(Math.PI,0,radius,budget.reach).map(t=>t.key));
 assert.ok(tiles.every(t=>!closeKeys.has(t.key)));
 const trees=tileCandidates(tiles[0],radius,27,undefined,STAND_STRIDE);
 assert.deepEqual(trees,tileCandidates(tiles[0],radius,27,undefined,STAND_STRIDE));
 assert.ok(trees.every(t=>t.stand));
 for(let species=0;species<SPECIES.length;species++){
  const model=canopyMesh(species,true);
  assert.equal(model.indices.length/3,STAND_TRIANGLES);
  assert.ok(model.indices.every(i=>i<model.vertices.length/8));
  const single=canopyMesh(species,false);
  assert.ok(single.indices.length/3<=180);
  assert.ok(single.indices.every(i=>i<single.vertices.length/8));
 }
});
test('look above horizon keeps eye position',()=>{const v={yaw:0,pitch:0,distance:1.0001};const a=terrainFrame(v,68,0,0,()=>0,undefined,true),b=terrainFrame(v,175,0,0,()=>0,undefined,true);assert.deepEqual(a.eye,b.eye);assert.ok(b.forward[2]>0);assert.ok(b.eye[2]>0);});
