import test from 'node:test';
import assert from 'node:assert/strict';
import {buildRenderFields} from '../src/render-fields.js';
import {worldSun} from '../src/environment.js';
import {shadowFrame} from '../src/terrain-shadow.js';
import {terrainFrame} from '../src/terrain-camera.js';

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
