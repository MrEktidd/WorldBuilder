import test from 'node:test';import assert from 'node:assert/strict';import {buildFeatureVolume} from '../src/feature-volume.js';
test('material atlas is deterministic, varied and correctly sized',()=>{const a=buildFeatureVolume(16,4),b=buildFeatureVolume(16,4);assert.deepEqual(a,b);assert.equal(a.data.length,16**3*4);assert.ok(new Set(a.data).size>100);});
