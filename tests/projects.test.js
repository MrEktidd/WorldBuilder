import test from 'node:test';
import assert from 'node:assert/strict';
import {exportArchive,importArchive} from '../src/projects/project-archive.js';
import {defaultEdits, newProject, rasterFoundation, sourceFoundation,validateEdits,validateManifest,validateSourceFiles,MiB} from '../src/projects/project-schema.js';
import {LEGACY_RESOURCE_GENERATION} from '../src/resource-rules.js';
import {makeRiver} from '../src/river-model.js';

const surface={width:2,height:1,name:'Damia',source:'FMG full JSON',cells:2,rivers:0,notes:[],
 data:Uint8Array.of(50,4,1,0,10,0,2,0),temperature:Uint8Array.of(90,0),
 planet:{id:'demo',seed:'12345',radiusKm:8032},
 politics:{version:1,width:2,height:1,ownership:Uint16Array.of(1,0),boundaries:Float32Array.of(0,0,1,1),
  states:[{id:1,name:'West',position:[0,0],source:{color:'#272727'}}],burgs:[]},
 goods:{version:1,goods:[{i:1,name:'Gold'}],deposits:[{goodId:1,position:[0,0]}]}};

const edits={...defaultEdits(),planet:{radius:8123,units:'mi'},labels:[['state:1',[14,15]]],
 generation:{...defaultEdits().generation,rules:{layout:2,world:{frequency:120,size:70,richness:135},
  overrides:{copper:{frequency:200,size:110,richness:190}}}},
 geology:[{profile:1,position:[0,0,1,.999]}],
 paint:[{resource:'gold',radius:.02,phase:1,centers:[[0,0,1]],breaks:[]}],
 rivers:[makeRiver('r1',[[1950,1000],[1970,1020]],{name:'Rebuilt river'})]};

test('a portable migrated raster retains binary terrain, source records and authored modules',async()=>{
 const foundation=rasterFoundation(surface,'legacy-cache');
 const project=newProject({surface,foundation,description:'The Great Return'});
 const file=await exportArchive({project,foundation,edits});
 const result=await importArchive(file);
 assert.equal(result.project.id,project.id);
 assert.equal(result.project.description,'The Great Return');
 assert.deepEqual(result.surface,surface);
 assert.deepEqual(result.edits,edits);
});

test('a source archive retains the original cells and rivers independently of the authored overrides',async()=>{
 const fmg=new File(['{"pack":{"cells":[{"i":42,"v":[0,1,2]}],"vertices":[0,1,2]},"info":{}}'],'source.json');
 const rivers=new File(['{"type":"FeatureCollection","features":[]}'],'rivers.geojson');
 const foundation=sourceFoundation([fmg,rivers],surface);
 const project=newProject({surface,foundation});
 const file=await exportArchive({project,foundation,edits});
 const copy=await importArchive(file);
 assert.equal(copy.surface,undefined);
 assert.equal(copy.files[0].name,fmg.name);
 assert.equal(await copy.files[0].text(),await fmg.text());
 assert.equal(await copy.files[1].text(),await rivers.text());
 assert.deepEqual(copy.edits.rivers,edits.rivers);
});

test('a legacy resource generator remains portable and invalid rules are rejected',async()=>{
 const foundation=rasterFoundation(surface,'legacy-cache');
 const project=newProject({surface,foundation});
 const legacy={...edits,generation:{resources:LEGACY_RESOURCE_GENERATION}};
 const copy=await importArchive(await exportArchive({project,foundation,edits:legacy}));
 assert.deepEqual(copy.edits,legacy);
 const invalid=structuredClone(edits);
 invalid.generation.rules.overrides.copper.frequency=500;
 assert.throws(()=>validateEdits(invalid),/resource generation rules/);
});

test('truncation, invalid check sums, and unsupported versions are rejected',async()=>{
 const foundation=rasterFoundation(surface,'legacy-cache');
 const project=newProject({surface,foundation});
 const archive=await exportArchive({project,foundation,edits});
 await assert.rejects(importArchive(archive.slice(0,-3)),/directory/);
 const corrupt=new Uint8Array(await archive.arrayBuffer());
 const header=new DataView(corrupt.buffer);
 const directory=header.getUint32(corrupt.length-6,true);
 corrupt[directory+16]^=1;
 await assert.rejects(importArchive(new Blob([corrupt])),/Corrupt project data/);
 assert.throws(()=>validateManifest({...project,formatVersion:2}),/Unsupported world format/);
 assert.throws(()=>validateManifest({...project,modules:{...project.modules,geography:2}}),/module versions/);
});

test('source imports reserve room for authored edits in portable exports',()=>{
 assert.doesNotThrow(()=>validateSourceFiles([{size:384*MiB},{size:192*MiB}]));
 assert.throws(()=>validateSourceFiles([{size:384*MiB},{size:192*MiB+1}]),/576 MiB/);
 assert.throws(()=>validateSourceFiles([{size:384*MiB+1}]),/384 MiB/);
});

test('portable studio data preserves authored IDs, anchors, media, and relationships',async()=>{
 const foundation=rasterFoundation(surface,'legacy-cache');
 const project=newProject({surface,foundation});
 const studio={
  folders:[{id:'places',name:'Places'}],
  places:[{id:'coast',type:'region',name:'Bleeding Coast',position:[179,0],points:[[178,0],[-179,0],[179,1]]}],
  entities:[],
  articles:[
   {id:'coast-note',title:'Coast',folder:'places',entity:'region:coast',position:[179,0],blocks:[
    {id:'1',type:'article',ref:'west-note'},
    {id:'2',type:'gallery',images:[{alt:'Coast sketch',src:'data:image/png;base64,YWJj'}]},
    {id:'3',type:'text',content:['A <strong>weathered</strong> coast.']}
   ]},
   {id:'west-note',title:'Western kingdom',folder:null,entity:'state:1',position:[1,2],blocks:[
    {id:'4',type:'population',ref:'state:1'}
   ]}
  ],
  overrides:[{id:'state:1',name:'Western kingdom',population:3200,notes:'A new name',related:['region:coast']}],
  events:[{id:'treaty',title:'Treaty',date:'32',notes:'The first treaty.',article:'west-note'}]
 };
 const file=await exportArchive({project,foundation,edits:{...edits,studio}});
 const restored=await importArchive(file);
 assert.equal(restored.project.modules.studio,1);
 assert.deepEqual(restored.edits.studio,studio);
 const invalid=structuredClone(studio);
 invalid.articles[0].blocks[1].images[0].src='data:image/svg+xml;base64,YWJj';
 assert.throws(()=>validateEdits({...edits,studio:invalid}),/studio data/);
 invalid.articles[0].blocks[1]=invalid.articles[0].blocks[0];
 assert.throws(()=>validateEdits({...edits,studio:invalid}),/studio data/);
});

test('a 0.1.78 archive opens with an empty studio and retains its authored map edits',async()=>{
 const {zipSync,unzipSync}=await import('../src/vendor/fflate.js');
 const foundation=rasterFoundation(surface,'legacy-cache');
 const project=newProject({surface,foundation});
 const file=await exportArchive({project,foundation,edits});
 const entries=unzipSync(new Uint8Array(await file.arrayBuffer()));
 const legacy=JSON.parse(new TextDecoder().decode(entries['manifest.json']));
 legacy.appVersion='0.1.78';
 delete legacy.modules.studio;
 delete entries['studio/world.json'];
 entries['manifest.json']=new TextEncoder().encode(JSON.stringify(legacy));
 const restored=await importArchive(new Blob([zipSync(entries)]));
 assert.deepEqual(restored.edits,edits);
 const upgraded=await exportArchive({project:restored.project,foundation,edits:restored.edits});
 const upgradedManifest=(await importArchive(upgraded)).project;
 assert.equal(upgradedManifest.appVersion,'0.1.82');
 assert.equal(upgradedManifest.modules.studio,1);
 const required=JSON.parse(new TextDecoder().decode(entries['manifest.json']));
 required.modules.studio=1;
 entries['manifest.json']=new TextEncoder().encode(JSON.stringify(required));
 await assert.rejects(importArchive(new Blob([zipSync(entries)])),/Missing studio\/world.json/);
});
