import test from 'node:test';import assert from 'node:assert/strict';import {pick,toUV,sample,wrap} from '../src/geo.js';
test('coordinates wrap and map north to top',()=>{assert.equal(wrap(180),-180);assert.deepEqual(toUV(0,90),[.5,0]);assert.deepEqual(toUV(0,-90),[.5,1])});
test('center picking follows camera yaw and pitch',()=>{const p=pick(400,300,800,600,{yaw:.4,pitch:.2,distance:3});assert.ok(Math.abs(p.lon-.4*180/Math.PI)<1e-8);assert.ok(Math.abs(p.lat-.2*180/Math.PI)<1e-8);assert.equal(pick(0,0,800,600,{yaw:0,pitch:0,distance:3}),null)});
test('surface sampling at seam',()=>{const s={width:2,height:1,data:new Uint8Array([20,4,1,0,5,0,0,0])};assert.equal(sample(s,180,0).biome,4);assert.equal(sample(s,90,0).type,0)});
