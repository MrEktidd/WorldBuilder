import test from 'node:test';
import assert from 'node:assert/strict';
import {generateField, RESOURCES, CLASSIC_RESOURCES, visibleResources} from '../src/resource-model.js';
import {changedResourceFields, enableEcosystem, rulesFor, sameResourceRules, validResourceGeneration} from '../src/resource-rules.js';
import {occurrenceSampler} from '../src/resources/ecology.js';
import {exportArchive, importArchive} from '../src/projects/project-archive.js';
import {defaultEdits, newProject, rasterFoundation} from '../src/projects/project-schema.js';
import {geoPoint} from '../src/river-model.js';

const field=(type=1, temperature=15)=>({width:72,height:36, name:'Ecology test',
 source:'test',cells:72*36,rivers:0,notes:[],planet:{seed:'natural',radiusKm:6371},
 data:Uint8Array.from({length:72*36*4},(_,i)=>[36,6,type,0][i%4]),
 temperature:new Uint8Array(72*36).fill(temperature+81)});
const resource=id=>RESOURCES.find(r=>r.id===id);
const generate=(s,id,g)=>generateField(s,resource(id),72,36,undefined,g);
const enabled=()=>{
 const generation=enableEcosystem({resources:3},'native');
 generation.rules.ecosystem.guarantee=true;
 return generation;
};

test('ecosystems are opt-in and do not affect classic resources',()=>{
 const legacy={resources:2}, modern={resources:3};
 const s=field(), eco=enabled();
 assert.equal(visibleResources(legacy),CLASSIC_RESOURCES);
 assert.equal(visibleResources(modern),CLASSIC_RESOURCES);
 assert.ok(visibleResources(eco).includes(resource('oak')));
 assert.ok(generate(s,'oak',legacy).every(value=>value===0));
 assert.deepEqual(generate(s,'copper',eco),generate(s,'copper',legacy));
 assert.deepEqual(generate(s,'timber',eco),generate(s,'timber',modern));
 assert.deepEqual(rulesFor(eco,'copper'),rulesFor(modern,'copper'));
});

test('independent ecosystem layout, seed and species selections affect only their own cache keys',()=>{
 const s=field(), eco=enabled();
 const original=generate(s,'oak',eco);
 assert.ok(original.some(value=>value>20));
 assert.deepEqual(generate(s,'oak',eco),original);
 const changed=structuredClone(eco);
 changed.rules.ecosystem.profile.layout++;
 assert.notDeepEqual(generate(s,'oak',changed),original);
 assert.deepEqual(generate(s,'copper',changed),generate(s,'copper',eco));
 assert.ok(changedResourceFields(RESOURCES,eco,changed).every(r=>r.kind==='wild'));
 changed.rules.ecosystem.profile.layout--;
 changed.rules.ecosystem.seed='second';
 assert.notDeepEqual(generate(s,'oak',changed),original);
 changed.rules.ecosystem.seed=eco.rules.ecosystem.seed;
 changed.rules.ecosystem.species.oak=0;
 assert.deepEqual(changedResourceFields(RESOURCES,eco,changed).map(r=>r.id),['oak']);
 assert.ok(!visibleResources(changed).some(r=>r.id==='oak'));
 assert.ok(generate(s,'oak',changed).every(value=>value===0));
 assert.deepEqual(generate(s,'birch',changed),generate(s,'birch',eco));
});

test('species obey land and water habitat and use exact river guides for inspection',()=>{
 const eco=enabled(), land=field(1,7), lake=field(2,7), sea=field(0,7);
 assert.ok(generate(land,'trout',eco).every(value=>value===0));
 assert.ok(generate(lake,'trout',eco).some(value=>value>0));
 assert.ok(generate(sea,'trout',eco).every(value=>value===0));
 assert.ok(generate(sea,'cod',eco).some(value=>value>0));
 assert.ok(generate(lake,'cod',eco).every(value=>value===0));
 const riverLand={...land, riverModel:[{id:'river',nodes:[geoPoint(-1,10),geoPoint(1,10)],properties:{discharge:60}}]};
 const sample=occurrenceSampler(riverLand,resource('trout'),eco);
 assert.equal(sample(0,10)?.habitat,'river');
 assert.equal(sample(0,11),null);
});

test('ecosystem edits validate and round-trip without changing other authored modules',async()=>{
 const surface={...field(),source:'Smoke test'};
 const foundation=rasterFoundation(surface,'test');
 const project=newProject({surface,foundation});
 const paint=[{resource:'copper',radius:.01,phase:1,centers:[[0,0,1]]}];
 const generation=enabled();
 generation.rules.ecosystem.categories.Wildlife=70;
 generation.rules.ecosystem.species.trout=0;
 assert.ok(validResourceGeneration(generation));
 const edits={...defaultEdits(),generation,paint,labels:[['state:1',[0,0]]]};
 const backup=await exportArchive({project,foundation,edits});
 const restored=await importArchive(backup);
 assert.deepEqual(restored.edits,edits);
 assert.ok(sameResourceRules(restored.edits.generation,generation));
 const invalid=structuredClone(generation);
 invalid.rules.ecosystem.species.trout=2;
 assert.equal(validResourceGeneration(invalid),false);
 invalid.rules.ecosystem.species.trout=0;
 invalid.rules.ecosystem.profile.world.size=251;
 assert.equal(validResourceGeneration(invalid),false);
});
