import test from 'node:test';
import assert from 'node:assert/strict';
import {terrainGLSL} from '../src/terrain-shader.js';
import {fragment} from '../src/shader.js';
test('mountain relief is independent of cellular vegetation features',()=>{
 const shape=terrainGLSL.slice(terrainGLSL.indexOf('ReliefShape shapeAt('),terrainGLSL.indexOf('struct Ground'));
 assert.ok(shape.includes('ridgeBand('));
 assert.ok(!shape.includes('featureBand('));
 assert.ok(!shape.includes('featureVolume'));
});
test('satellite land and shoreline depth sample identical coordinates',()=>{
 assert.ok(fragment.includes('Material mat=material(coastUV)'));
 assert.ok(fragment.includes('shoreUnits(coastUV)'));
 assert.ok(fragment.includes('mode==0?naturalShoreUV(wn,t,fp,sourceShore):t'));
});
