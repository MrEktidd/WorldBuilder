import test from 'node:test';
import assert from 'node:assert/strict';
import {collectionKind,parseLayer,markerGlyph} from '../src/world/map-layers.js';
import {inView,routeOpacity,terrainLine} from '../src/studio/azgaar-overlay.js';
import {terrainFrame} from '../src/terrain-camera.js';
import {regionOutline} from '../src/studio/map-overlay.js';
import {WorldEntities} from '../src/world-entities.js';
import {buildCellData} from '../src/world/cell-data.js';
import {inspectorFixture} from './world-inspector-smoke.mjs';
import {archiveUsage,exportArchive,importArchive} from '../src/projects/project-archive.js';
import {defaultEdits,validateEdits,sourceFoundation,newProject} from '../src/projects/project-schema.js';

const feature=(type,coordinates,properties)=>({type:'Feature',geometry:{type,coordinates},properties});
const collection=(...features)=>({type:'FeatureCollection',features});
const road=feature('LineString',[[179,0],[-179,0]],{id:0,group:'roads',name:null});
const marker=feature('Point',[-25,16],{id:0,name:'West Gate',icon:'glyph-1f5dd-fe0f',type:'castle',
 x:470,y:204,note:'One<br>two <a href="https://invalid.example">three</a>'});
const box=(x,y,size)=>[[x,y],[x+size,y],[x+size,y+size],[x,y+size],[x,y]];
const zone=feature('MultiPolygon',[[box(-30,12,5),box(-29,13,2)],[box(-16,10,3)]],
 {id:0,name:'Bloom',cells:[10],type:'Disease',color:'url(#hatch2)'});
const sources={routes:collection(road),markers:collection(marker),zones:collection(zone)};
const layers=Object.fromEntries(Object.entries(sources).map(([kind,json])=>[kind,parseLayer(kind,json)]));

test('routes and zones cannot be mistaken for river guides or cells',()=>{
 const river=feature('LineString',road.geometry.coordinates,{group:'rivers',discharge:0,id:0});
 const cell=feature('Polygon',[box(0,0,1)],{id:0,height:0,type:'ocean'});
 assert.equal(collectionKind(collection(river)),'rivers');
 assert.equal(collectionKind(collection(cell)),'cells');
 assert.equal(collectionKind(collection({...cell,properties:zone.properties})),'zones');
 assert.equal(collectionKind(sources.routes),'routes');
 assert.throws(()=>collectionKind(collection(road,river)),/Mixed/);
 assert.throws(()=>parseLayer('zones',sources.markers),/Choose/);
 assert.throws(()=>parseLayer('routes',collection(road,road)),/duplicate/);
 assert.throws(()=>parseLayer('routes',collection({...road,geometry:{type:'LineString',coordinates:[[0,0]]}})),/two valid/);
 assert.throws(()=>parseLayer('markers',collection(feature('Point',[0,91],{id:0}))),/latitude/);
 assert.throws(()=>parseLayer('zones',collection(feature('Polygon',[[[0,0],[0,1],[1,1],[1,0]]],zone.properties))),/closed/);
});

test('spherical seam bounds, short-link detail, multipart zones and glyphs use source geometry',()=>{
 const [route]=layers.routes,[poi]=layers.markers,[area]=layers.zones;
 assert.ok(Math.abs(route.radians-2*Math.PI/180)<1e-9);
 assert.ok(inView(route,[0,0,-1],.001));
 assert.ok(!inView(route,[0,0,1],1));
 assert.equal(routeOpacity(route,350,2),0);
 assert.equal(routeOpacity(route,10000,.05),1);
 assert.equal(area.polygons.length,2);
 const solid=parseLayer('zones',collection(feature('Polygon',[box(-30,12,5)],zone.properties)))[0];
 const island=parseLayer('zones',collection(feature('Polygon',[box(-16,10,3)],zone.properties)))[0];
 assert.ok(area.area>solid.area&&area.area<solid.area+island.area);
 assert.equal(poi.glyph,'🗝️');
 assert.equal(markerGlyph('glyph-ffffff'),'◆');
 assert.deepEqual(poi.position,[-25,16]);
 assert.equal(poi.note,'One\ntwo three');
});

test('terrain paths cross a close viewport even when both original ends are far outside it',()=>{
 const path=regionOutline([[179.7,0],[-179.7,0]],false);
 for(const [distance,local] of [[1.02,false],[1.00001,true]]){
  const camera=terrainFrame({yaw:Math.PI,pitch:0,distance},38,0,0,()=>0,undefined,local);
  const points=terrainLine(path,{camera,elevation:()=>0},1000,700).filter(Boolean);
  assert.ok(points.some(p=>Math.abs(p.x-500)<1&&Math.abs(p.y-350)<1));
  assert.ok(points.length<500,'adaptive subdivision stays bounded');
 }
});

test('geographical entities share route IDs with Full JSON and keep overrides separate from authored places',()=>{
 const json=structuredClone(inspectorFixture);
 json.pack.routes=[{i:0,name:'Old Road',group:'roads'}];
 const surface={cellData:buildCellData(json,([x,y])=>[x-180,90-y])};
 const directory=new WorldEntities(null);
 const data={places:[{type:'marker',id:0,name:'Authored'}],overrides:[{id:'poi:0',name:'New Gate'}]};
 directory.update(surface,data,null,layers);
 assert.equal([...directory.entries.values()].filter(entry=>entry.type==='route').length,1);
 assert.equal(directory.entry('route:0').name,'Old Road');
 assert.ok(directory.entry('route:0').position);
 assert.equal(directory.entry('poi:0').name,'New Gate');
 assert.equal(directory.entry('marker:0').name,'Authored');
 assert.deepEqual(directory.layersAt(0).map(r=>r.key),['zone:0','poi:0']);
 directory.update(surface,{...data,sourceMask:['route']},null,layers);
 assert.equal(directory.entry('route:0'),undefined);
 directory.update(surface,data);
 assert.equal(directory.entry('poi:0'),undefined);
 assert.equal(directory.layersAt(0).length,0);
});

test('layer sources are counted in backup capacity and round-trip byte-for-byte independently of geography',async()=>{
 const surface={name:'Test',source:'FMG full JSON'};
 const foundation=sourceFoundation([new File(['{}'],'base.json')],surface);
 const project=newProject({surface,foundation});
 const edits=defaultEdits();
 const base=archiveUsage({project,foundation,edits});
 for(const [kind,json] of Object.entries(sources))edits.layers[kind]=new File([JSON.stringify(json,null,2)],kind+'.geojson');
 const usage=archiveUsage({project,foundation,edits});
 assert.equal(usage.count,base.count+3);
 assert.ok(usage.total-base.total>=Object.values(edits.layers).reduce((sum,file)=>sum+file.size,0));
 const restored=await importArchive(await exportArchive({project,foundation,edits}));
 assert.equal(restored.files.length,1);
 for(const [kind,file] of Object.entries(edits.layers)){
  assert.equal(restored.edits.layers[kind].name,file.name);
  assert.equal(await restored.edits.layers[kind].text(),await file.text());
 }
 assert.throws(()=>validateEdits({...edits,layers:{other:edits.layers.routes}}),/layers/);
});
