import test from 'node:test';
import assert from 'node:assert/strict';
import { previewBase, previewCoverage, previewRiverGuides, previewSurface } from '../src/world/map-settings-preview-worker.js';
import { RESOURCES, generateField } from '../src/resource-model.js';
import { enableEcosystem } from '../src/resource-rules.js';
import { geoPoint, toGeographic } from '../src/river-model.js';

const source={
 width:4,height:2,planet:{radiusKm:6371,seed:'preview'},name:'Imported test map',
 data:Uint8Array.from([
  60,6,1,0, 70,6,1,0, 0,0,0,0, 0,0,2,0,
  40,6,1,0, 50,6,1,0, 0,0,0,0, 0,0,2,0
 ]),
 temperature:new Uint8Array(8).fill(88)
};
const resource=id=>RESOURCES.find(resource=>resource.id===id);
const generation=()=>{
 const rules=enableEcosystem({resources:3},'preview');
 rules.rules.ecosystem.guarantee=true;
 return rules;
};

test('preview uses the imported land, sea and lake raster at matching coordinates',()=>{
 const result=previewBase(source,4,2);
 const pixel=(x,y)=>Array.from(result.slice((y*4+x)*4,(y*4+x)*4+4));
 assert.equal(result.length,32);
 assert.notDeepEqual(pixel(0,0),pixel(0,1),'elevation changes shading');
 assert.notDeepEqual(pixel(2,0),pixel(3,0),'sea and lake have distinct colors');
 assert.deepEqual(pixel(2,0),pixel(2,1));
 assert.equal(pixel(0,0)[3],255);
 assert.equal(previewCoverage(new Uint8Array(16),4,4),0);
 assert.equal(previewCoverage(new Uint8Array(16).fill(5),4,4),100);
 assert.ok(previewCoverage(Uint8Array.from({length:16},(_,i)=>i<4?1:0),4,4)<25,
  'polar hits count less than equatorial hits');
});

test('the selected ecosystem draft affects only its occurrence and river guides',()=>{
 const rules=generation();
 const original=structuredClone(rules);
 const map={...source,riverModel:[{
  nodes:[geoPoint(-120,10),geoPoint(-100,10)],properties:{discharge:60}
 }]};
 const trout=resource('trout');
 assert.equal(previewRiverGuides(map,trout,rules).length,1);
 assert.equal(previewRiverGuides(map,resource('oak'),rules).length,0);
 const hatchery=generateField(map,trout,32,16,undefined,rules);
 assert.ok(hatchery.some((value,index)=>index%32>=24&&value>0),'lake potential is in the map raster');
 assert.deepEqual(rules,original,'preview never modifies draft input');
 rules.rules.ecosystem.species.trout=0;
 assert.deepEqual(previewRiverGuides(map,trout,rules),[]);
 assert.ok(generateField(map,trout,32,16,undefined,rules).every(value=>value===0));
 assert.deepEqual(generateField(map,resource('copper'),32,16,undefined,rules),
  generateField(map,resource('copper'),32,16,undefined,original));
});


test('preview radius and placement are derived from, not written to, the imported surface',()=>{
 const river={nodes:[geoPoint(-120,10),geoPoint(-100,10)]};
 const raw={...source,riverModel:[river]};
 const before=structuredClone(raw);
 const radiusOnly=previewSurface(raw,5000,null);
 assert.equal(radiusOnly.planet.radiusKm,5000);
 assert.equal(radiusOnly.data,raw.data,'radius only leaves angular footprint unchanged');
 assert.deepEqual(radiusOnly.riverModel,[river]);
 const fitted=previewSurface(raw,5000,{version:1,scale:1.25,lon:15,lat:-5});
 assert.equal(fitted.planet.radiusKm,5000);
 assert.notEqual(fitted.data,raw.data);
 assert.equal(fitted.width*fitted.height*4,fitted.data.length);
 for(const [i,expected] of [[0,[-135,7.5]],[1,[-110,7.5]]]){
  const position=toGeographic(fitted.riverModel[0].nodes[i]);
  assert.ok(position.every((value,axis)=>Math.abs(value-expected[axis])<1e-8));
 }
 assert.deepEqual(raw,before);
});
