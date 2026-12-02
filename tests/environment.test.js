import test from 'node:test';
import assert from 'node:assert/strict';
import {buildRenderFields} from '../src/render-fields.js';
import {worldSun} from '../src/environment.js';
import {shadowFrame} from '../src/terrain-shadow.js';
import {terrainFrame} from '../src/terrain-camera.js';
import {ForestChunks} from '../src/terrain-vegetation.js';

test('temperature field ignores cells without temperature and keeps source elevations',()=>{
 const data=new Uint8Array(Array.from({length:32},(_,i)=>[48,6,1,0][i%4]));
 const original=data.slice();
 const source={width:4,height:2,data,temperature:new Uint8Array([0,0,81,81,0,0,81,81])};
 const {temperature}=buildRenderFields(source);
 const partial=Array.from(temperature.data).filter((_,i)=>i%2===1).some(coverage=>coverage>0&&coverage<255);
 assert.ok(partial);
 for(let i=0;i<temperature.data.length;i+=2){
  const [value,coverage]=temperature.data.subarray(i,i+2);
  if(coverage)assert.ok(Math.abs(value*255/coverage-81)<2);
 }
 assert.deepEqual(data,original);
});

test('planetary sunlight stays fixed while orbiting and casts a finite overhead projection',()=>{
 const options={celestial:true,sunLongitude:42,sunLatitude:24};
 const view={yaw:42*Math.PI/180,pitch:24*Math.PI/180,distance:1.01};
 const sun=worldSun(view,options);
 assert.deepEqual(sun,worldSun({yaw:0,pitch:0},options));
 assert.ok(shadowFrame(terrainFrame(view),sun).every(Number.isFinite));
});

test('forest chunks are deterministic across equivalent longitudes and never spawn in ocean',()=>{
 const surface={width:8,height:4,data:new Uint8Array(8*4*4)};
 const forest=new ForestChunks();
 forest.reset(surface);
 const view={yaw:-Math.PI+.001,pitch:.13};
 assert.equal(forest.update(view,'performance').length,0);
 for(let i=0;i<surface.data.length;i+=4)surface.data.set([35,7,1,0],i);
 forest.reset(surface);
 const first=forest.update(view,'performance');
 assert.ok(first.length>0);
 assert.equal(forest.update({...view,yaw:view.yaw+2*Math.PI},'performance'),null);
 forest.reset(surface);
 assert.deepEqual(forest.update(view,'performance'),first);
});
