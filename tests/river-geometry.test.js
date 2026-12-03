import test from 'node:test';import assert from 'node:assert/strict';import {appendRiverSegments,riverWidth,buildRiverAtlas,RIVER_W,MAX_RIVER_RECORDS,RIVER_PHASE_PERIOD} from '../src/river-geometry.js';
test('width grows with discharge and distance downstream',()=>{assert.ok(riverWidth(5000,.07,1)>riverWidth(60,.05,1));assert.ok(riverWidth(500,.07,1)>riverWidth(500,.07,0));});
test('curves retain vertices and endpoints, with bounded displacement',()=>{const a=[];appendRiverSegments(a,[[100,100],[103,105],[107,103]],{discharge:400});assert.deepEqual(a.slice(0,2),[100,100]);assert.deepEqual(a.slice(-4,-2),[107,103]);assert.ok(a.some((x,i)=>i%6===2&&x===103&&a[i+1]===105));for(let i=6;i<a.length;i+=6){assert.equal(a[i],a[i-4]);assert.equal(a[i+1],a[i-3]);}});
test('dateline segments occupy both sides and no middle bins',()=>{const a=[];appendRiverSegments(a,[[4095,1024],[1,1024]],{});for(let i=0;i<a.length;i+=6)assert.ok(Math.abs(a[i]-a[i+2])<3);const r=buildRiverAtlas(new Float32Array(a));const count=(x,y)=>r.grid[(y*r.gridWidth+x)*2+1];assert.ok(count(0,128)>0);assert.ok(count(511,128)>0);assert.equal(count(256,128),0);assert.equal(r.overflow,0);});
test('empty and excessively dense bins are safe',()=>{assert.equal(buildRiverAtlas(null).gridWidth,1);const a=[];for(let i=0;i<MAX_RIVER_RECORDS+1;i++)a.push(100,100,101,101,.02,.03);const r=buildRiverAtlas(new Float32Array(a));assert.ok(r.overflow>0);assert.ok(r.grid.some(v=>v===MAX_RIVER_RECORDS+1));});
test('flow phase follows the same river across the dateline and resets at separate paths',()=>{
 const segments=[];
 appendRiverSegments(segments,[[4093,1024],[8,1024]],{});
 appendRiverSegments(segments,[[6,1025],[7,1025]],{});
 const atlas=buildRiverAtlas(new Float32Array(segments));
 const recordsByStart=new Map();
 for(const x of [atlas.gridWidth-1,0]){
  const at=(128*atlas.gridWidth+x)*2,start=atlas.grid[at],count=atlas.grid[at+1];
  for(let i=start;i<start+count;i++){
   const record=atlas.records.subarray(i*12,i*12+12);
   recordsByStart.set(record[0]+':'+record[1],record);
  }
 }
 const records=[...recordsByStart.values()];
 const flow=records.filter(r=>r[1]===1024);
 assert.ok(flow.length>=4);
 assert.equal(flow[0][6],0);
 for(let i=1;i<flow.length;i++){
  const expected=(flow[i-1][6]+flow[i-1][7])%RIVER_PHASE_PERIOD;
  assert.ok(Math.abs(flow[i][6]-expected)<1e-6);
 }
 assert.ok(flow.some((r,i)=>i>0&&r[6]<flow[i-1][6]));
 assert.equal(records.find(r=>r[1]===1025)[6],0);
});
