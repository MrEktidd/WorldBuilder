import test from 'node:test';
import assert from 'node:assert/strict';
import {measureNationGeography} from '../src/nation-geography.js';

function measure(rows){
 const height=rows.length,width=rows[0].length;
 const cells=rows.flat();
 const ownership=Uint16Array.from(cells,c=>c[0]);
 const data=Uint8Array.from(cells.flatMap(([,type=1,biome=4,level=35])=>[level,biome,type,0]));
 return measureNationGeography({width,height,data},ownership,10);
}

test('territory and biome shares use spherical area rather than counting atlas pixels',()=>{
 const [,state]=measure([[[1,1,9,30]],[[1,1,4,65]],[[1,1,255,50]],[[1,1,4,40]]]);
 assert.ok(Math.abs(state.area-4*Math.PI)<1e-12);
 assert.ok(state.biomes[4]>state.biomes[9]);
 assert.ok(Math.abs(state.biomes[9]/state.area-(1-Math.SQRT1_2)/2)<1e-12);
 assert.ok(state.biomes[0]>0,'unknown biomes keep their share of land');
 assert.equal(state.minHeight,30);
 assert.equal(state.maxHeight,65);
 assert.equal(state.coastal,false,'the poles do not introduce ocean');
});

test('shared borders are reciprocal across the map seam and exclude diagonal contacts',()=>{
 const stats=measure([[[1],[0],[0],[2]],[[0],[3],[0],[2]],[[0],[6],[0],[0]]]);
 assert.deepEqual([...stats[1].neighbours],[2]);
 assert.deepEqual([...stats[2].neighbours],[1]);
 assert.deepEqual([...stats[3].neighbours],[6]);
 assert.deepEqual([...stats[6].neighbours],[3]);
});

test('freshwater is not a coast and water does not contribute owned area',()=>{
 const stats=measure([[[1],[2,2],[3],[4,0],[5,2]]]);
 assert.equal(stats[1].coastal,false);
 assert.equal(stats[3].coastal,true);
 assert.equal(stats[2],undefined);
 assert.equal(stats[4],undefined);
 assert.deepEqual([...stats[3].neighbours],[]);
});
