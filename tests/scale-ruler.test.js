import test from 'node:test';import assert from 'node:assert/strict';import {sphereHit,terrainRulerPoint} from '../src/scale-ruler.js';
const cam={eye:[0,0,.01],center:[0,0,1],east:[1,0,0],north:[0,1,0],forward:[0,0,-1],right:[1,0,0],up:[0,1,0]};
test('ray intersects near sphere, not sky or far side',()=>{assert.deepEqual(sphereHit([0,0,2],[0,0,-1],1),[0,0,1]);assert.equal(sphereHit([0,0,2],[1,0,0],1),null);assert.equal(sphereHit([0,0,.9],[0,0,-1],1),null);});
test('terrain ruler centre and opposite endpoints',()=>{assert.deepEqual(terrainRulerPoint(400,300,800,600,cam,()=>0),{lon:0,lat:0});const a=terrainRulerPoint(350,300,800,600,cam,()=>.001),b=terrainRulerPoint(450,300,800,600,cam,()=>.001);assert.ok(a.lon<0&&b.lon>0);assert.ok(Math.abs(a.lon+b.lon)<1e-10);});
