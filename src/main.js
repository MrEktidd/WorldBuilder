import {createUsageStats} from './projects/usage-stats.js';
import {WorldCreation} from './projects/world-creation.js';
import {transformRivers} from './world/world-placement.js';
import {PoliticalLayer} from './world/political-layer.js';
import {MapTools} from './world/map-tools.js';
import {MapSettings} from './world/map-settings.js';
import {TerritoryEditor} from './world/territory-editor.js';
import {ProjectManager,estimateArchive,importRiverGuides} from './projects/project-manager.js?v=0.1.91';
import {ProjectWorkspace} from './projects/project-workspace.js?v=0.1.91';
import {ProjectLauncher} from './projects/project-launcher.js?v=0.1.85';
import {migrateLegacyLibrary} from './projects/project-migrations.js';
import {buildRenderFields} from './render-fields.js';
import {buildRiverAtlas} from './river-geometry.js';
import {PlanetSettings} from './planet-settings.js';
import {MeasurementTool} from './measurement-tool.js';
import {minimumRange} from './terrain-lod.js';
import {ScaleRuler,terrainRulerPoint} from './scale-ruler.js';
import {EFFECTS,MAX_GEOLOGY_ZONES} from './environment.js';
import {GEOLOGY_PROFILES,geologyAtCenter} from './geology.js';
import {TerrainRenderer} from './terrain-3d-renderer.js';import {terrainPan,terrainBlend,MIN_TERRAIN_RANGE,estimateTarget} from './terrain-camera.js';
import {RiverEditor} from './river-editor.js';import {applyRiverAlpha} from './river-model.js';
import {ResourceView} from './resource-view.js?v=0.1.78-r3';
import {bindPinchZoom} from './pinch-zoom.js';
import {PoliticsOverlay} from './politics-overlay.js?v=0.1.85';
import {stateAt} from './politics-model.js?v=0.1.85';
import {WorldInspector} from './world-inspector.js?v=0.1.85-r9';
import {CellInspector} from './world/cell-inspector.js';
import {ThematicMap} from './world/thematic-map.js';
import {Studio} from './studio/studio.js?v=0.1.85-r9';
import {installAtlasDocks} from './studio/atlas-docks.js';
import {installWorkspaceAppearance,syncWorkspaceThemePicker} from './studio/workspace-appearance.js';
import {NationResources} from './nation-resources.js?v=0.1.85';
import {renderScale,adjustScale} from './render-quality.js';import {GlobeRenderer} from './renderer.js?v=0.1.85';import {BIOMES,DEFAULT_VIEW,clamp,wrap,pick,sample} from './geo.js';
// An older service worker can still deliver the previous HTML during activation.
if(!document.getElementById('azgaar-overlay')){
 const current=new URL(location.href);
 if(current.searchParams.get('release')!=='0.1.91'){
  current.searchParams.set('release','0.1.91');
  location.replace(current);
 }else document.getElementById('project-message').textContent='Reload WorldBuilder after its update finishes.';
 await new Promise(()=>{});
}

const workspaceLayers=['clouds','atmosphere','sunlight','grid','rivers','politics-borders','politics-labels','politics-colors','cell-boundaries'];
const $=id=>document.getElementById(id),canvas=$('globe'),view={...DEFAULT_VIEW},options={mode:0,clouds:true,atmosphere:true,sunlight:true,grid:false,rivers:true,sunLongitude:0,sunLatitude:15,geology:[]};let surface,renderer,spinning=false,drag=null,toastTimer,dirty=true;let quality='auto',adaptive=.72,lastMotion=-Infinity,wasMoving=false,lastDraw=0,lastAdjust=0;
let editor,terrain,latestFields,terrainActive=false,terrainSuppressed=false,terrainFailed=false;
let terrainPreparationFrames=0;
let labelDrag = null, mapRight = null;
let atlasActive = false, openingAtlas = false;
let frameRequest;
const projects=new ProjectManager((message,error,detail)=>{
 const status=$('project-save-state');
 status.textContent=message;
 status.dataset.error=String(error);
 status.title=detail??message;
 $('project-backup').classList.toggle('backup-needed',error);
});
let storageRequest=0;
async function refreshStorageUsage(){
 const active=projects.active;
 if(!active||!$('world-storage').open)return;
 const request=++storageRequest, status=$('world-storage-status');
 status.textContent='Checking expanded archive size…';
 try{
  const {project,foundation,edits}=active;
  const {total,largest,count,limit,entryLimit,maxEntries}=await estimateArchive({project,foundation,edits});
  if(request!==storageRequest||projects.active!==active)return;
  const size=value=>(value/1048576).toLocaleString(undefined,{maximumFractionDigits:1});
  const proportion=Math.max(total/limit,largest/entryLimit,count/maxEntries);
  const warning=proportion>1?' · Exceeds backup capacity':proportion>=.85?' · Approaching backup capacity':'';
  status.textContent=size(total)+' / '+size(limit)+' MiB expanded · Largest file '+size(largest)+' / '+size(entryLimit)+' MiB'+warning;
 }catch{
  if(request===storageRequest)status.textContent='Unable to estimate archive size.';
 }
}
$('world-storage').ontoggle=refreshStorageUsage;
$('world-storage-refresh').onclick=refreshStorageUsage;
const politics = new PoliticsOverlay($('politics-overlay'), () => { dirty = true; },place=>entityInspector.directory.name(place,true));
const politicalTooltip=$('political-tooltip');
const nationResources=new NationResources();
const entityInspector = new WorldInspector({
 editSettlement: key=>studio.settlementEditor.open(key),
 openEntity: entry=>studio.openEntity(entry),
 articleContent: (key,container)=>studio.entityLore(key,container),
 onSelect: place => {
  cancelLabelDrag();
  if(focusTarget)focusTarget=zoomTarget=null;
  politics.selected = place;
  clearPoliticalHover();
  if (place) {
   $('inspector').hidden = true;
   cells.clear();
   if(studio.layout.mobile())studio.layout.navigate(studio.layout.section,false);
  }
  refreshLabelControls();
  dirty = true;
 },
 onFocus: focusPlace,
 planetSettings: () => planet,
 resourceReport: id => nationResources.report(id),
 importedGoods: () => renderer.resourceView.byId,
 onResource: (id,source) => {
  setMapMode(3,true);
  renderer.resourceView.showResource(id,source);
 },
 siteDetails: position => {
  if (!position || !surface) return [];
  const [lon, lat] = position;
  const indexed=entityInspector.directory.cells;
  const cell=indexed.pick(lon,lat),data=indexed.data;
  const raster=cell<0?sample(surface,lon,lat):null;
  const type=raster?.type??data?.kinds[cell];
  const height=raster?.height??indexed.value(cell,'elevation');
  const biome=raster?.biome??indexed.value(cell,'biome');
  const rows=[];
  if(height!==null){
   if(cell>=0&&data.format==='geojson')rows.push(['Exported elevation',height.toLocaleString()]);
   else{
    const elevation=planet.elevation({height,type});
    if(elevation!==null)rows.push(['Elevation',elevation]);
   }
  }
  if(type===1&&BIOMES[biome])rows.push(['Biome',BIOMES[biome]]);
  rows.push(['Location', fmt(lat,'N','S') + ' · ' + fmt(lon,'E','W')]);
  return rows;
 }
});
const studio = new Studio({
 notify: message=>toast(message),
 redraw: ()=>{dirty=true;},
 sources: ()=>({surface,directory:entityInspector.directory,goods:renderer.resourceView.byId,planet}),
 save: data=>projects.update({studio:data}),
 center: ()=>[wrap(view.yaw*180/Math.PI),view.pitch*180/Math.PI],
 openMapCenter: origin=>{
  const rect=canvas.getBoundingClientRect();
  openMapMenu({clientX:rect.left+rect.width/2,clientY:rect.top+rect.height/2},origin);
 },
 camera: ()=>({...view,tilt:tiltTarget,bearing,mode:options.mode,suppressed:terrainSuppressed,
  layers:workspaceLayers.map(id=>$(id).checked)}),
 inspect: ([lon,lat])=>inspect({lon,lat}),
 waterAt: ([lon,lat])=>surface?sample(surface,lon,lat).type!==1:false,
 startPlacement: startSettlementPlacement,
 focusLocation,
 openImported: (key,focus)=>{
  const place=entityInspector.directory.get(key);
  if(place){entityInspector.select(place,true);if(focus)focusPlace(place);}
 },
 namesChanged: refreshResolvedPolitics,
 refreshInspector: ()=>{
  entityInspector.refreshSelection();
  if(!$('inspector').hidden&&cells.selected>=0)cells.render();
 },
 resourceReport: id=>nationResources.report(id),
 showResource: (id,source)=>{
  setMapMode(3,true);
  renderer.resourceView.showResource(id,source);
 },
 paintTerritory:key=>territory.open(key),
 discardTerritoryDraft:()=>territory.discardDraft(),
 paintResource: (id,[lon,lat])=>{
  if(editor.active||openingAtlas){toast('Finish river editing or importing first.');return;}
  if(!mapTools.activate('resource'))return;
  setMapMode(3);
  suspendTerrain();
  renderer.resourceView.showResource(id,'painted');
  renderer.resourceView.painter.paintAt(id,{lon,lat},view.distance);
  toast('Resource painted at the selected location.');
 },
 startRegion: ()=>{
  if(editor.active||openingAtlas){toast('Finish river editing or importing first.');return false;}
  return mapTools.activate('region',()=>{suspendTerrain();return true;});
 },
 selectTool: selectMapTool
});
const thematic=new ThematicMap(()=>{dirty=true;},key=>studio.openEntity(studio.entry(key)));
const cells=new CellInspector($('cell-overlay'),{
 redraw:()=>{dirty=true;},remember:()=>studio.remember(),planet:()=>planet,
 directory:()=>entityInspector.directory,coordinates:coords,open:entry=>studio.openEntity(entry),
 settlements:index=>entityInspector.directory.settlementsAt(index),
 painted:position=>{
  const painter=renderer.resourceView.painter;
  return painter.valuesAt(position,new Set(painter.strokes.map(stroke=>stroke.resource)));
 }
});
const planet=new PlanetSettings(profile=>{entityInspector.directory?.refreshGeography(planet.radius);if(terrain){terrain.profile=profile;terrain.shadow.key=null;terrain.patch=null;}entityInspector.refreshMeasurements();if(surface)renderer?.resourceView.setEcologyGeography(surface,planet.radius);if(cells.selected>=0)cells.render();studio.database.render();thematic.switch(options.mode,entityInspector.directory,planet.radius);studio.editor.refreshCards();dirty=true;},message=>toast(message),settings=>projects.update({planet:{...projects.active?.edits.planet,...settings}}));
const measure=new MeasurementTool({canvas,view,planet,surface:()=>surface,notify:toast,onToggle:active=>{
 if(!active){mapTools.release('measure');dirty=true;return true;}
 if(!surface||editor?.active){toast('Finish river editing first.');return false;}
 return mapTools.activate('measure',()=>{suspendTerrain();return true;});
}});
const mapTools=new MapTools(cancelMapInteractions);
const territory=new TerritoryEditor({
 directory:()=>entityInspector.directory,point,radius:()=>planet.radius,notify:toast,
 activate:()=>!openingAtlas&&mapTools.activate('territory',()=>{
  studio.layout.popover();
  if(studio.layout.mobile())studio.layout.navigate(studio.layout.section,false);
  entityInspector.close();
  suspendTerrain();
  return true;
 }),
 release:()=>mapTools.release('territory'), mode:setMapMode,
 preview:draft=>cells.preview(draft),commit:territory=>studio.change({territory}),
 undo:()=>studio.replay(),redo:()=>studio.replay(true)
});
const politicalLayer=new PoliticalLayer(installResolvedPolitics,toast,()=>{
 const current=politics.model;
 if(current)installResolvedPolitics({...current,states:[...entityInspector.directory.states.values()],ownership:new Uint16Array(),boundaries:new Float32Array(),boundaryOwners:[]});
});
$('territory-open').onclick=$('territory-tools').onclick=()=>territory.open(entityInspector.entry?.key);

const ruler=new ScaleRuler({canvas,view,planet,zoom,stopSpin:()=>{spinning=false;$('spin').textContent='▷';dirty=true;},terrain:terrainPicking});
const DEFAULT_TERRAIN_TILT=60;
let terrainSettingsOpen=false,tilt=DEFAULT_TERRAIN_TILT,tiltTarget=DEFAULT_TERRAIN_TILT,bearing=0,blend=0,zoomTarget=null,focusTarget=null;
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
const touchControls=matchMedia('(pointer: coarse)').matches;
const orbitHint=touchControls?'Drag to orbit · Pinch to zoom · Tap to inspect':'Drag to orbit · Scroll to zoom · Right-click for map actions';
const terrainHint=touchControls?'Drag to explore · Pinch to zoom · Tap to inspect':'Drag to explore · Right-drag to tilt · Right-click for map actions';
$('hint').textContent=orbitHint;

function showTerrainSettings(open){
 terrainSettingsOpen=open;
 const button=$('terrain-settings'),visible=terrainActive&&open;
 button.hidden=!terrainActive;
 button.classList.toggle('active',visible);
 button.setAttribute('aria-expanded',String(visible));
 $('terrain-panel').hidden=!visible;
}
function updateTerrainControls(){
 $('terrain-angle').value=Math.round(tiltTarget);
 $('terrain-angle-value').textContent=Math.round(tiltTarget)+'°';
 const heading=Math.round(bearing===180?180:wrap(bearing));
 $('terrain-heading').value=heading;
 $('terrain-heading-value').textContent=heading+'°';
}
function setTerrainActive(active){
 if(terrainActive===active)return;
 terrainActive=active;
 drag=null;
 showTerrainSettings(terrainSettingsOpen);
 $('view-kind').textContent=active?'3D TERRAIN':'ORBITAL VIEW';
 $('hint').textContent=active?terrainHint:orbitHint;
 $('coordinates').textContent=active?'3D · CENTER LOCATION':'LAT —   LON —';
 if(active){
  cancelLabelDrag();
  clearPoliticalHover();
  $('inspector').hidden=true;
  spinning=false;
  $('spin').textContent='▷';
  updateTerrainControls();
 }
 dirty=true;
}
function finishTerrainPreparation(){
 if(!terrainPreparationFrames)return;
 terrainPreparationFrames=0;
 $('terrain-loading').hidden=true;
}
function suspendTerrain(){
 finishTerrainPreparation();
 terrainSuppressed=true;
 blend=0;
 bearing=wrap(bearing);
 setTerrainActive(false);
}
function loadTerrainPhotos(){
 renderer.photos.load(message=>{$('terrain-material-status').textContent=message;dirty=true;});
}
function terrainError(error){
 terrainFailed=true;
 suspendTerrain();
 const gl=renderer.gl;
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 gl.bindVertexArray(null);
 gl.disable(gl.DEPTH_TEST);
 gl.disable(gl.BLEND);
 gl.activeTexture(gl.TEXTURE0);
 gl.useProgram(renderer.program);
 toast('3D terrain unavailable: '+error.message);
 console.error(error);
}
function terrainAvailable(){
 return surface&&!measure.active&&options.mode===0&&!editor?.active&&!$('import').disabled&&!terrainSuppressed&&!terrainFailed;
}
function updateTerrain(){
 const next=terrainAvailable()?terrainBlend(view.distance-1):0;
 if(!next)finishTerrainPreparation();
 if(next===blend)return;
 if(next&&!terrain){
  if(!terrainPreparationFrames){
   $('terrain-loading').hidden=false;
   terrainPreparationFrames=2;
   return;
  }
  // Give the browser a chance to paint the message before compiling shaders.
  if(terrainPreparationFrames>1){
   terrainPreparationFrames--;
   return;
  }
 }
 blend=next;
 if(!blend){
  bearing=wrap(bearing);
  setTerrainActive(false);
 }else if(!terrainActive){
  try{
   if(!terrain){
    terrain=new TerrainRenderer(renderer);terrain.onForestAssetsReady=()=>{dirty=true;};
    terrain.setSurface(surface,latestFields);terrain.profile=planet.profile();
   }
   setTerrainActive(true);
  }catch(error){terrainError(error);}
 }
 dirty=true;
}

function motion(){lastMotion=performance.now();dirty=true;studio.remember();}
function prepareFields(s,settings,regenerateRivers,politicalGeography){
 return new Promise((resolve,reject)=>{
  const w=new Worker(new URL('./render-worker.js?v=0.1.91',import.meta.url),{type:'module'});
  w.onmessage=e=>{
   if(e.data.progress){reportAtlasLoading(e.data.progress);return;}
   w.terminate();e.data.error?reject(Error(e.data.error)):resolve(e.data.fields);
  };
  w.onerror=e=>{w.terminate();reject(Error(e.message||'Terrain preparation failed'));};
  const model=politicalGeography?s.politics:null;
  w.postMessage({width:s.width,height:s.height,data:s.data,temperature:s.temperature,riverSegments:s.riverSegments,riverModel:s.riverModel,regenerateRivers,profile:s.riverModel?.length?planet.profileFor(s,settings):null,
   ownership:model?.ownership,stateCount:model?.states.length});
 });
}
function toast(message){$('toast').textContent=message;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,6500)}
function installSurface(source,fields,riverOnly=false){
 const flow=fields.routing;
 const active=flow?{...source,data:source.data.slice(),routedRivers:flow.model}:source;
 if(flow)applyRiverAlpha(active.data,flow.alpha);
 if(riverOnly){
  renderer.updateRiverLayer(active,fields.riverAtlas,fields.poolAtlas);
  terrain?.updateRiverLayer(active);
 }else renderer.setSurface(active,fields);
 surface=active;
 $('river-count').textContent=active.rivers?active.rivers.toLocaleString():'Not loaded';
 const notes=[...active.notes];
 if(!active.cellData)notes.push('Source cell inspection and cell-based map themes require Full JSON or Cells GeoJSON.');
 else if(active.cellData.format==='geojson')notes.push('Named civilization records and climate fields may be unavailable in Cells GeoJSON.');
 if(active.rivers&&!Array.isArray(active.riverModel))notes.push('Import just the Rivers GeoJSON once to unlock river editing.');
 if(flow){
  notes.push(flow.routed+' terrain-routed rivers. '+flow.lakeCount+' closed depressions filled to their spill elevations.');
  if(flow.routed<active.rivers)notes.push('Some routes still use their original guides.');
  if(flow.regional)notes.push('Routing used regional terrain.');
 }
 if(fields.routingNote)notes.push(fields.routingNote);
 if(fields.poolAtlas?.truncated)notes.push('Some lake shorelines exceeded the display atlas capacity.');
 if(fields.riverAtlas.overflow)notes.push('Some dense river areas use the legacy raster fallback.');
 $('source-note').textContent=notes.join(' ')||'Derived surface cache. Original source data is unchanged.';
 dirty=true;
}
async function prepareProjectSurface(base,edits,politicalGeography=false){
 const override=edits.rivers!==null;
 const working=override?{...base,data:base.data.slice(),riverModel:edits.rivers,rivers:edits.rivers.length,riverEdited:true}:base;
 const fields=await prepareFields(working,edits.planet,override,politicalGeography);
 if(fields.sourceRiver){
  applyRiverAlpha(working.data,fields.sourceRiver.alpha);
  working.riverSegments=fields.sourceRiver.segments;
  delete fields.sourceRiver;
 }
 return {working,fields};
}
async function setSurface(record){
 $('import').disabled=true;$('edit-rivers').disabled=true;
 try{
  const {working,fields}=await prepareProjectSurface(record.surface,record.edits,true);
  reportAtlasLoading('Assembling the atlas…');
  installSurface(working,fields);
  ruler.release();measure.toggle(false);planet.setSurface(working,record.edits.planet);
  options.geology=record.edits.geology;refreshGeology();
  nationResources.setWorld(record.surface,fields.coast,record.edits);
  installPolitics(working.politics??null,record.edits.labels,fields.nationGeography);
  renderer.resourceView.setSurface(record.surface,fields.coast,record.edits);
  renderer.resourceView.setEcologyGeography(surface,planet.radius);
  latestFields={width:fields.width,height:fields.height,relief:fields.relief,lakes:fields.lakes};
  if(terrain){terrain.setSurface(surface,latestFields);terrain.profile=planet.profile();}
  editor?.reset();
  for(const id of ['world-name','view-name'])$(id).textContent=record.project.name;
  $('source').textContent=working.source;
  $('cell-count').textContent=working.cells.toLocaleString();
  $('resolution').textContent=working.width+' × '+working.height;
  $('status').textContent='Atlas ready';
  $('loading').hidden=true;
  $('inspector').hidden=true;
  $('inspect-title').textContent='Select a location';$('inspect-data').textContent='Click anywhere on the globe.';
 }finally{$('import').disabled=false;$('edit-rivers').disabled=false;}
}
function terrainPicking(){
 const camera=terrainActive&&terrain?.lastCamera;
 if(!camera)return null;
 return {camera,elevation:(lon,lat)=>camera.local?camera.targetHeight:
  estimateTarget(terrain.surface,terrain.fields,lon,lat,false,renderer.relief,terrain.profile)};
}
function point(e){
 const rect=canvas.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;
 const local=terrainPicking();
 return local?terrainRulerPoint(x,y,rect.width,rect.height,local.camera,local.elevation):
  pick(x,y,rect.width,rect.height,view);
}
function fmt(v,pos,neg){return Math.abs(v).toFixed(2)+'° '+(v>=0?pos:neg)}
function coords(p){return 'LAT '+fmt(p.lat,'N','S')+'   LON '+fmt(p.lon,'E','W')}
function showInspection(title, details) {
 $('inspector').hidden = false;
 $('inspect-title').textContent = title;
 $('inspector').dataset.cell='false';
 $('inspect-data').replaceChildren(...details.map(text => {
  const line = document.createElement('div');
  line.textContent = text;
  return line;
 }));
 refreshLabelControls();
}

function surfaceDetails(cell) {
 return ['Relative elevation: ' + cell.height + ' / 100',
  ...(planet.elevation(cell) ? ['Source elevation: ' + planet.elevation(cell)] : []),
  cell.river ? 'River present' : 'Source surface sample · visual detail is procedural'];
}

function inspect(p) {
 if (!p || !surface) return;
 entityInspector.close();
 dirty = true;
 if(cells.inspect(p)){
  $('inspector').hidden=false;
  cells.render();
  refreshLabelControls();
  return;
 }
 const cell = sample(surface, p.lon, p.lat);
 const title = cell.type === 1 ? BIOMES[cell.biome] || 'Land' : cell.type === 2 ? 'Inland water' : 'Ocean';
 showInspection(title, [coords(p), ...surfaceDetails(cell), ...renderer.resourceView.details(p),
  cells.cells?.data?'No source cell at this location.':'Source cell data is unavailable for this world.']);
}

function politicalOverlayVisible() {
 return Boolean((politics.model||politics.burgs.length) && !terrainActive && !editor?.active);
}

function labelsVisible() {
 return politicalOverlayVisible() && $('politics-labels').checked;
}

function refreshLabelControls() {
 const selected = politics.selected;
 $('label-placement').hidden = !selected || !labelsVisible() || measure.active;
 $('label-reset').hidden = !selected || !politics.placement(selected);
}

function selectedLabelAt(event) {
 if (!labelsVisible() || measure.active || !politics.selected || $('import').disabled) return null;
 const rect = canvas.getBoundingClientRect();
 const x=event.clientX-rect.left,y=event.clientY-rect.top;
 const marker=politics.markerHit(x,y);
 if (marker && marker.record !== politics.selected.record) return null;
 const hit = politics.labelHit(x,y);
 return hit?.record === politics.selected.record ? hit : null;
}

function startLabelDrag(event) {
 const hit = selectedLabelAt(event);
 if (!hit) return false;
 const rect = canvas.getBoundingClientRect();
 labelDrag = {
  pointerId: event.pointerId,
  place: politics.selected,
  startX: event.clientX,
  startY: event.clientY,
  offsetX: event.clientX - rect.left - hit.center.x,
  offsetY: event.clientY - rect.top - hit.center.y,
  moved: false
 };
 focusTarget=zoomTarget=null;
 canvas.classList.add('label-drag');
 return true;
}

function labelDragPosition(event) {
 const {startX, startY, offsetX, offsetY} = labelDrag;
 if (!labelDrag.moved && Math.hypot(event.clientX - startX, event.clientY - startY) <= 4) return null;
 labelDrag.moved = true;
 const rect = canvas.getBoundingClientRect();
 const x = event.clientX - rect.left - offsetX;
 const y = event.clientY - rect.top - offsetY;
 if (x < 0 || x >= rect.width || y < 0 || y >= rect.height) return null;
 const point = pick(x, y, rect.width, rect.height, view);
 return point ? [point.lon, point.lat] : null;
}

function cancelLabelDrag(releaseCapture = true) {
 if (!labelDrag) return;
 const {pointerId} = labelDrag;
 labelDrag = null;
 politics.previewPlacement(null);
 canvas.classList.remove('label-drag', 'label-hover');
 if (releaseCapture && canvas.hasPointerCapture(pointerId)) canvas.releasePointerCapture(pointerId);
 dirty = true;
}

function savePlacement(place, position) {
 politics.setPlacement(place, position);
 projects.update({labels:[...politics.positions]});
 refreshLabelControls();
 dirty = true;
}

$('label-reset').onclick = () => {
 if (!politics.selected) return;
 cancelLabelDrag();
 savePlacement(politics.selected, null);
};

function inspectAtlas(event, location) {
 if(labelsVisible())politics.draw(view,$('politics-borders').checked,true);
 const rect = canvas.getBoundingClientRect();
 const saved = studio.mapEntry(event.clientX,event.clientY);
 if(saved){studio.openEntity(saved);return;}
 const hit = labelsVisible() && politics.hit(event.clientX - rect.left, event.clientY - rect.top);
 if (hit) {
  entityInspector.select(hit);
  return;
 }
 if(!cells.active){
  const feature=studio.entry(studio.imported.hit(event.clientX-rect.left,event.clientY-rect.top));
  if(feature){studio.openEntity(feature);return;}
 }
 if(location&&(options.mode>=5||cells.active)){inspect(location);return;}
 if (location && politics.model && !editor?.active) {
  const state = nationAt(location);
  if (state) {
   entityInspector.select({type:'state',record:state});
   return;
  }
 }
 if (location) inspect(location);
 else {entityInspector.close();$('inspector').hidden=true;cells.clear();}
}

function clearPoliticalHover() {
 if(politics.hovered){politics.hovered=null;dirty=true;}
 politicalTooltip.hidden=true;
 cells.hoverAt(null);
 canvas.classList.remove('label-hover','place-hover');
}

function updatePoliticalHover(event, location) {
 const rect=canvas.getBoundingClientRect(),x=event.clientX-rect.left,y=event.clientY-rect.top;
 const label=labelsVisible()&&politics.hit(x,y);
 const state=label ? (label.type==='state'?label.record:politics.stateById.get(label.record.stateId)) :
  location && nationAt(location);
 if(politics.hovered!==state){politics.hovered=state;dirty=true;}
 const feature=!label&&!cells.active&&studio.entry(studio.imported.hit(x,y));
 const name=feature?.name??(label?.type==='burg'?entityInspector.directory.name(label):state?entityInspector.directory.name({type:'state',record:state}):null);
 politicalTooltip.hidden=!name;
 if(name){
  if(politicalTooltip.textContent!==name)politicalTooltip.textContent=name;
  politicalTooltip.style.left=Math.min(x+12,Math.max(0,rect.width-180))+'px';
  politicalTooltip.style.top=Math.min(y+16,rect.height-34)+'px';
 }
 const canDrag=Boolean(selectedLabelAt(event));
 canvas.classList.toggle('label-hover',canDrag);
 canvas.classList.toggle('place-hover',Boolean(name)&&!canDrag);
}

function updatePlaceResults() {
 const query = $('place-search').value.trim().toLocaleLowerCase();
 const currentName=(type,record)=>entityInspector.directory.name({type,record});
 const matching = (type,records) => records.filter(record => record.position &&
  [currentName(type,record),record.name,record.source.fullName].some(name => name?.toLocaleLowerCase().includes(query)));
 const states = matching('state',politics.states);
 const burgs = matching('burg',politics.burgs);
 const results = $('place-results');
 results.replaceChildren(new Option(states.length || burgs.length ? 'Select a place…' : 'No matching places', ''));
 for (const [type, records] of [['state', states], ['burg', burgs]]) {
  if (!records.length) continue;
  const group = document.createElement('optgroup');
  group.label = type === 'state' ? 'States' : 'Burgs';
  for (const record of records.slice(0, 60)) {
   const state = type === 'burg' ? politics.stateById.get(record.stateId) : null;
   const label = currentName(type,record) + (state ? ' · ' + currentName('state',state) : '');
   group.append(new Option(label, type + ':' + record.id));
  }
  results.append(group);
 }
 $('place-focus').disabled = !states.length && !burgs.length;
}

function refreshPoliticalControls() {
 $('politics-borders-label').hidden = !politics.states.length;
 $('politics-colors-label').hidden = !politics.states.length;
 if (!labelsVisible()) {
  cancelLabelDrag();
  clearPoliticalHover();
 }
 refreshLabelControls();
 dirty = true;
}

function refreshResolvedPolitics(){
 const directory=entityInspector.directory;
 directory.refreshGeography(planet.radius);
 politicalLayer.update(directory);
 politics.setSettlements(directory.burgs.values());
 refreshPoliticalUI();
 thematic.switch(options.mode,directory,planet.radius);
}
function installResolvedPolitics(model){
 const directory=entityInspector.directory;
 const previous=nationResources.model?.ownership;
 politics.setModel({...model,burgs:[...directory.burgs.values()]},politics.positions);
 renderer.politicalTint.setModel(model);
 nationResources.setPolitics(model);
 refreshPoliticalUI();
 if(previous!==model.ownership){
  entityInspector.refreshResources();
  studio.editor.refreshCards();
 }
}
function refreshPoliticalUI(){
 const selected=entityInspector.entry?.key;
 politics.selected=selected?entityInspector.directory.get(selected)??null:null;
 const available=Boolean(politics.states.length||politics.burgs.length);
 $('politics-source').hidden=available;
 $('politics-options').hidden=!available;
 $('studio-place-finder').hidden=!available;
 clearPoliticalHover();
 updatePlaceResults();
 refreshPoliticalControls();
}
function nationAt(location){
 const directory=entityInspector.directory, index=directory.cells.pick(location.lon,location.lat);
 if(index>=0)return directory.states.get(directory.cells.value(index,'state'));
 if(directory.cells.layers.has('state'))return null;
 return stateAt(politics.model,location.lon,location.lat);
}
function installPolitics(model, labels = [], geography) {
 cancelLabelDrag();
 clearPoliticalHover();
 politics.setModel(model, new Map(labels));
 entityInspector.setModel(model,geography);
 if(!model&&!surface)nationResources.setWorld(null);
 renderer.politicalTint.setModel(model);
 $('politics-source').hidden = Boolean(model);
 $('studio-place-finder').hidden = !model || !(model.states.length || model.burgs.length);
 $('politics-options').hidden = !model;
 $('place-search').value = '';
 updatePlaceResults();
 refreshPoliticalControls();
}

for (const id of ['politics-borders', 'politics-labels', 'politics-colors']) $(id).onchange = ()=>{refreshPoliticalControls();studio.remember();};
$('place-search').oninput = updatePlaceResults;
$('place-search-form').onsubmit = event => {
 event.preventDefault();
 const results = $('place-results');
 const place=entityInspector.directory.get(results.value||results.options[1]?.value||'');
 if(!place?.record.position||editor?.active||$('import').disabled)return;
 entityInspector.select(place);
 focusPlace(place);
};

function focusPlace(place) {
 if (!place?.record.position || editor?.active || $('import').disabled) return;
 const [lon,lat]=place.record.position;
 const distance=politics.focusDistance(place,canvas.clientWidth/Math.max(1,canvas.clientHeight));
 focusLocation([lon,lat],distance);
}

function focusLocation([lon,lat],distance=Math.min(view.distance,1.65)) {
 if(editor?.active||$('import').disabled)return;
 studio.cancelRegion();
 cancelLabelDrag();
 clearPoliticalHover();
 renderer?.resourceView.stopPainting();
 measure.toggle(false);
 suspendTerrain();
 spinning=false;
 $('spin').textContent='▷';
 const target={yaw:lon*Math.PI/180,pitch:clamp(lat*Math.PI/180,-1.53,1.53),distance};
 if(reducedMotion.matches){
  Object.assign(view,target);
  focusTarget=zoomTarget=null;
 }else{
  focusTarget=target;
  zoomTarget=distance;
 }
 motion();
}

function zoom(factor){
 if(labelDrag||renderer?.resourceView.painter.stroke)return;
 focusTarget=null;
 clearPoliticalHover();
 const range=(zoomTarget??view.distance)-1;
 const previewMin=options.mode===0?.0075:.045;
 const min=options.mode===0&&!measure.active&&!editor?.active&&!terrain?.localUnavailable?Math.max(minimumRange(planet.radius*1000),surface?.width>=4096?0:500/(planet.radius*1000)):surface?.width>=4096?MIN_TERRAIN_RANGE:previewMin;
 zoomTarget=1+clamp(range*factor,Math.min(range,min),5);
 if(factor<1&&options.mode===0&&!editor?.active&&!studio.draft&&!$('import').disabled)terrainSuppressed=false;
 motion();
}
function reset(){
 renderer?.resourceView.painter.cancel();
 cancelLabelDrag();
 suspendTerrain();
 focusTarget=zoomTarget=null;
 clearPoliticalHover();
 Object.assign(view,DEFAULT_VIEW);
 bearing=0;
 tilt=tiltTarget=DEFAULT_TERRAIN_TILT;
 dirty=true;
 studio.remember();
}
bindPinchZoom(canvas, {
 start() {
  territory.cancelPointer();
  drag = mapRight = null;
  cancelLabelDrag(false);
  editor?.cancelPointer();
  const painter = renderer?.resourceView.painter;
  if (painter) {
   painter.cancel();
   painter.cursor = null;
  }
  clearPoliticalHover();
  focusTarget=zoomTarget=null;
  spinning = false;
  $('spin').textContent = '▷';
  motion();
 },
 zoom
});
canvas.addEventListener('pointerdown', e => {
 const painter = renderer?.resourceView.painter;
 if(e.isPrimary&&e.button===2){
  mapRight={x:e.clientX,y:e.clientY,moved:false};
  if(!labelDrag&&!painter?.stroke)canvas.setPointerCapture(e.pointerId);
  if(!terrainActive)return;
 }
 if (labelDrag || painter?.stroke || !e.isPrimary || (e.button !== 0 && !(terrainActive && e.button === 2))) return;
 focusTarget=zoomTarget=null;
 clearPoliticalHover();
 canvas.setPointerCapture(e.pointerId);
 if (terrainActive) {
  drag = {x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY,moved:false,tilting:e.button===2||e.shiftKey};
  return;
 }
 spinning = false;
 $('spin').textContent = '▷';
 if (territory.down(e)||editor?.down(e))return;
 if (canPaint() && painter.resource) {
  if (!e.altKey) {
   zoomTarget = null;
   painter.begin(e,canvas,view);
   return;
  }
  painter.cursor = null;
  dirty = true;
 } else if (!territory.active&&!studio.draft&&!studio.settlementEditor.pick&&startLabelDrag(e)) return;
 drag = {x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY,moved:false};
});
canvas.addEventListener('pointermove',e=>{
 if(mapRight&&Math.hypot(e.clientX-mapRight.x,e.clientY-mapRight.y)>4)mapRight.moved=true;
 const painter = renderer?.resourceView.painter;
 if (painter?.stroke) {
  if (painter.stroke.pointerId === e.pointerId) painter.move(e,canvas,view);
  return;
 }
 if (labelDrag) {
  if (e.pointerId !== labelDrag.pointerId) return;
  const position = labelDragPosition(e);
  if (position) {
   politics.previewPlacement(position);
   dirty = true;
  }
  return;
 }
 if(territory.move(e)||editor?.move(e))return;
 if(drag&&(drag.moved||Math.hypot(e.clientX-drag.sx,e.clientY-drag.sy)>4)){
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(terrainActive){
   if(drag.tilting){
    tiltTarget=clamp(tiltTarget-dy*.22,0,175);
    bearing-=dx*.30;
    if(blend===1)bearing=wrap(bearing);
    updateTerrainControls();
   }else{
    const camera=terrain.lastCamera??terrain.camera(view,tilt,bearing,blend);
    terrainPan(view,dx,dy,camera,canvas.clientHeight);
   }
  }else{
   const factor=.005*Math.min(1,(view.distance-1)/1.6);
   view.yaw-=dx*factor;
   view.pitch=clamp(view.pitch+dy*factor,-1.53,1.53);
  }
  drag.moved=true;
  drag.x=e.clientX;
  drag.y=e.clientY;
  motion();
 }
 if(terrainActive)return;
 if (!drag && canPaint() && painter.resource) painter.move(e,canvas,view);
 const p=point(e);
 if(!touchControls&&!drag&&!studio.settlementEditor.pick&&!measure.active&&!painter?.resource)cells.hoverAt(p);
 if (!touchControls && !drag && !spinning && !focusTarget && zoomTarget===null && !measure.active &&
     !painter?.resource && (politicalOverlayVisible()||!$('azgaar-overlay').hidden)) updatePoliticalHover(e,p);
 $('coordinates').textContent=p?coords(p):'LAT —   LON —';
});
canvas.addEventListener('pointerup',e=>{
 if(e.button===2){
  const right=mapRight;
  mapRight=null;
  drag=null;
  if(right&&!right.moved&&Math.hypot(e.clientX-right.x,e.clientY-right.y)<=4)openMapMenu(e);
  return;
 }
 const painter = renderer?.resourceView.painter;
 if (painter?.stroke) {painter.finish(e,canvas,view);return;}
 if (labelDrag) {
  if (e.pointerId !== labelDrag.pointerId) return;
  const place = labelDrag.place;
  const position = labelDragPosition(e);
  const moved=labelDrag.moved;
  cancelLabelDrag();
  if (position) savePlacement(place, position);
  else if(!moved)inspectAtlas(e,point(e));
  return;
 }
 if(territory.up(e)||editor?.up(e))return;
 if(e.isPrimary&&e.button===0&&drag&&!drag.moved&&Math.hypot(e.clientX-drag.sx,e.clientY-drag.sy)<=4&&!editor?.click(e)){
  const p=point(e);
  if(territory.active){drag=null;return;}
  if(studio.settlementEditor.accept(p?[p.lon,p.lat]:null)){drag=null;return;}
  if(studio.addRegionPoint(p?[p.lon,p.lat]:null)){drag=null;return;}
  if(measure.active)measure.add(p);
  else inspectAtlas(e,p);
 }
 drag=null;
});
canvas.addEventListener('pointercancel',e=>{
 territory.cancelPointer();
 const painter=renderer?.resourceView.painter;
 if(painter?.stroke?.pointerId===e.pointerId)painter.cancel();
 if(labelDrag?.pointerId===e.pointerId)cancelLabelDrag();
 drag=mapRight=null;editor?.cancelPointer();
});
canvas.addEventListener('lostpointercapture',e=>{
 if(territory.pointer===e.pointerId)territory.cancelPointer();
 const painter=renderer?.resourceView.painter;
 if(painter?.stroke?.pointerId===e.pointerId)painter.cancel();
 if(labelDrag?.pointerId===e.pointerId)cancelLabelDrag();
});
canvas.addEventListener('pointerleave',()=>{
 clearPoliticalHover();
 const painter=renderer?.resourceView.painter;
 if(painter?.cursor){painter.cursor=null;dirty=true;}
});
function openMapMenu(event,origin=canvas){
 if(!atlasActive||openingAtlas||studio.settlementEditor.pick||territory.active)return;
 const location=point(event);
 const rect=canvas.getBoundingClientRect();
 const hit=labelsVisible()&&politics.hit(event.clientX-rect.left,event.clientY-rect.top);
 const state=location&&nationAt(location);
 const layer=studio.imported.hit(event.clientX-rect.left,event.clientY-rect.top);
 const id=hit?entityInspector.directory.key(hit):layer??(state?'state:'+state.id:undefined);
 clearPoliticalHover();
 studio.mapMenu(event.clientX,event.clientY,location?[location.lon,location.lat]:null,origin,id);
}
canvas.addEventListener('contextmenu',event=>event.preventDefault());
canvas.addEventListener('keydown',event=>{
 if(event.key!=='ContextMenu'&&!(event.shiftKey&&event.key==='F10'))return;
 event.preventDefault();
 $('studio-map-actions').click();
});
canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(clamp(e.deltaY,-100,100)*.0028))},{passive:false});
function canPaint(){
 return options.mode===3&&!territory.active&&!terrainActive&&!editor?.active&&!measure.active&&!studio.draft&&!studio.settlementEditor.pick&&!$('import').disabled;
}
function activateBrush(){
 if(editor.active){toast('Close the river editor before painting resources.');return false;}
 return !$('import').disabled&&mapTools.activate('resource',()=>{studio.layout.popover();return true;});
}
document.addEventListener('keydown',e=>{
 if(e.key!=='Escape'||e.defaultPrevented||document.querySelector('dialog[open]'))return;
 if(territory.active){e.preventDefault();territory.close();}
 else if(renderer?.resourceView.painter.resource){e.preventDefault();renderer.resourceView.stopPainting();}
 else if(labelDrag){e.preventDefault();cancelLabelDrag();}
 else if(studio.settlementEditor.pick){e.preventDefault();studio.settlementEditor.cancel(true);}
 else if(studio.draft){e.preventDefault();studio.cancelRegion();}
 else if(cells.active){e.preventDefault();cells.toggleTool(false);}
 else if(!entityInspector.panel.hidden){e.preventDefault();entityInspector.close(true);}
});
$('zoom-in').onclick=()=>zoom(.72);$('zoom-out').onclick=()=>zoom(1.4);$('reset').onclick=reset;$('spin').onclick=()=>{if(labelDrag||renderer?.resourceView.painter.stroke)return;if(terrainActive){toast('Return to orbital view for automatic rotation.');return;}focusTarget=null;clearPoliticalHover();spinning=!spinning;$('spin').textContent=spinning?'Ⅱ':'▷';motion()};
for(const key of ['clouds','atmosphere','sunlight','grid','rivers',...EFFECTS]){
 options[key]=$(key).checked;
 $(key).onchange=e=>{
  options[key]=e.target.checked;
  if(key==='celestial')$('sun-position').hidden=!options.celestial;
  dirty=true;
  studio.remember();
 };
}
for(const [id,key] of [['sun-longitude','sunLongitude'],['sun-latitude','sunLatitude']]){
 $(id).oninput=e=>{
  options[key]=+e.target.value;
  $(id+'-value').textContent=e.target.value+'°';
  dirty=true;
 };
}
function refreshGeology(){
 const select=$('geology-zones');
 select.replaceChildren();
 for(const [index,zone] of options.geology.entries()){
  const [x,y,z]=zone.position;
  const label=GEOLOGY_PROFILES[zone.profile-1]+' · '+fmt(Math.asin(y)*180/Math.PI,'N','S')+' '+fmt(Math.atan2(x,z)*180/Math.PI,'E','W');
  select.add(new Option(label,String(index)));
 }
 select.disabled=$('geology-remove').disabled=!options.geology.length;
 $('geology-add').disabled=options.geology.length>=MAX_GEOLOGY_ZONES;
}
function applyGeology(){
 projects.update({geology:options.geology});
 refreshGeology();
 dirty=true;
}
$('geology-add').onclick=()=>{
 const radius=$('geology-radius');
 if(!surface||options.geology.length>=MAX_GEOLOGY_ZONES||!radius.reportValidity())return;
 options.geology=[...options.geology,geologyAtCenter(view,radius.valueAsNumber,+$('geology-profile').value)];
 applyGeology();
};
$('geology-remove').onclick=()=>{
 const index=$('geology-zones').selectedIndex;
 if(index<0)return;
 options.geology=options.geology.filter((_,i)=>i!==index);
 applyGeology();
};
function setMapMode(mode,openFilters=false){
 options.mode=mode;
 if(mode!==0)suspendTerrain();
 else if(!editor?.active&&!studio.draft)terrainSuppressed=false;
 for(const control of document.querySelectorAll('[data-mode]')){
  control.setAttribute('aria-pressed',String(Number(control.dataset.mode)===mode));
 }
 $('mode-label').textContent=['SATELLITE','ELEVATION','BIOMES','RESOURCES','POLITICAL','CULTURES','RELIGIONS','POPULATION DENSITY','PROVINCES'][mode];
 $('atlas-thematic-mode').value=mode>=4?String(mode):'';
 syncWorkspaceThemePicker();
 thematic.switch(mode,entityInspector.directory,planet.radius);
 renderer?.resourceView.setEnabled(mode===3);
 studio.layout.setMode(mode,openFilters);
 dirty=true;
 studio.remember();
}
for(const button of document.querySelectorAll('[data-mode]'))button.onclick=()=>{
 territory.close();
 const mode=Number(button.dataset.mode);
 if(mode===3&&options.mode===3)studio.layout.popover($('studio-resource-panel').hidden?'studio-resource-toggle':null);
 else setMapMode(mode,true);
};
$('atlas-thematic-mode').onchange=event=>{territory.close();setMapMode(Number(event.target.value),true);};
function startSettlementPlacement(){
 if(openingAtlas||$('import').disabled&&!editor?.active)return false;
 return mapTools.activate('settlement',()=>{suspendTerrain();return true;});
}
function selectMapTool(){return mapTools.activate('select');}
function cancelMapInteractions(tool){
 if(tool!=='rivers'&&editor?.active){
  if(editor.busy||!editor.discard())return false;
  editor.clear();
  editor.toggle(false);
 }
 if(tool!=='territory')territory.close();
 if(tool!=='resource')renderer?.resourceView.stopPainting();
 studio.cancelRegion();
 studio.settlementEditor.cancel();
 cells.toggleTool(false);
 if(tool!=='measure')measure.toggle(false);
 cancelLabelDrag();
 clearPoliticalHover();
 drag=mapRight=null;
 focusTarget=zoomTarget=null;
 spinning=false;
 $('spin').textContent='▷';
 return true;
}
$('close-inspector').onclick=()=>{
 $('inspector').hidden=true;
 cells.clear();
};
$('cell-inspect-mode').onclick=()=>{
 if(cells.active){cells.toggleTool(false);return;}
 if(startSettlementPlacement()){
  cells.toggleTool(true);
  $('globe').focus();
  toast('Select a point on the globe to inspect its cell.');
 }
};
$('show-info').onclick=()=>{
 if(entityInspector.selection){
  if(entityInspector.panel.dataset.collapsed==='true')entityInspector.setCollapsed(false);
  else entityInspector.setCollapsed(true);
  return;
 }
 if(terrainActive){
  suspendTerrain();
  zoomTarget=null;
  inspect({lon:view.yaw*180/Math.PI,lat:view.pitch*180/Math.PI});
 }else if($('inspector').hidden)inspect({lon:view.yaw*180/Math.PI,lat:view.pitch*180/Math.PI});
 else {$('inspector').hidden=true;cells.clear();}
};
$('help').onclick=()=>toast(touchControls?'Drag with one finger to move, pinch with two fingers to zoom, and tap to inspect in orbit. Zoom in on Satellite view to explore 3D terrain.':'Drag to move. Scroll or use + / − to zoom into 3D terrain in Satellite view. Right-drag to tilt and turn in 3D. Right-click for map actions.');
$('quality').onchange=e=>{quality=e.target.value;dirty=true};
for(const id of ['forest3d','forestProps','forestWind','forestTranslucency','forestShadows']){options[id]=$(id).checked;$(id).onchange=e=>{options[id]=e.target.checked;dirty=true;};}
options.forestQuality='auto';$('forest-quality').onchange=e=>{options.forestQuality=e.target.value;dirty=true;};
options.forestDensity=100;$('forest-density').oninput=e=>{options.forestDensity=+e.target.value;$('forest-density-value').textContent=e.target.value+'%';dirty=true;};
$('diagnostics-toggle').onchange=e=>{$('terrain-diagnostics').hidden=!e.target.checked;dirty=true;};
$('terrain-settings').onclick=()=>showTerrainSettings(!terrainSettingsOpen);
$('terrain-close').onclick=()=>{showTerrainSettings(false);$('terrain-settings').focus();};
$('terrain-angle').oninput=e=>{tiltTarget=+e.target.value;updateTerrainControls();motion();};
$('terrain-heading').oninput=e=>{bearing=+e.target.value;updateTerrainControls();motion();};
$('orbit-background-toggle').onchange=e=>{if(renderer){renderer.background.enabled=e.target.checked;dirty=true;}try{localStorage.setItem('worldbuilder.orbitBackground.enabled',String(e.target.checked));}catch{}};
$('orbit-background-choose').onclick=()=>$('orbit-background-file').click();
$('orbit-background-file').onchange=async e=>{const file=e.target.files[0];e.target.value='';if(!file||!renderer)return;try{const result=await renderer.background.choose(file);if(!result)return;$('orbit-background-status').textContent=result.name+(result.saved?' · saved locally':' · session only');$('orbit-background-toggle').checked=true;$('orbit-background-toggle').onchange({target:$('orbit-background-toggle')});dirty=true;if(!result.saved)toast('Background loaded, but local storage was unavailable.');}catch(error){toast(error.message);}};
$('orbit-background-reset').onclick=async()=>{if(!renderer)return;$('orbit-background-status').textContent=await renderer.background.reset();dirty=true;};
$('terrain-photos').onchange=e=>{
 if(!renderer)return;
 renderer.photos.enabled=e.target.checked;
 dirty=true;
};

const importDialog=$('world-import-dialog');
const importStatus=$('world-import-status');
let importing=false;
const layerKinds=['routes','markers','zones'];
const sourceInputs={full:'import-full-file',cells:'import-cells-file',rivers:'files',
 ...Object.fromEntries(layerKinds.map(kind=>[kind,'import-'+kind+'-file']))};
function reportAtlasLoading(message){
 $('loading-detail').textContent=message;
 worldCreation.progress(message);
 if(importing&&importDialog.open)importStatus.textContent=message;
}
function renderImportSources(active){
 const {foundation,edits}=active;
 const [geography,rivers]=foundation.files??[];
 const history=active.project.geographyImports;
 const previous=kind=>history?.[kind]?'✓ Previously imported · '+history[kind]:null;
 $('world-import-source').textContent='Current geography · '+(geography?.name??active.surface.source);
 const sources=[
  ['import-full-file',foundation.provider==='azgaar'?geography:null,previous('full')],
  ['import-cells-file',foundation.provider==='cells-geojson'?geography:null,previous('cells')],
  ['files',rivers,edits.rivers!==null?'✓ Saved river guides':null],
  ...layerKinds.map(kind=>['import-'+kind+'-file',edits.layers?.[kind],null,kind])
 ];
 for(const [id,file,indicator,kind] of sources){
  const row=$(id).parentElement;
  row.querySelector('.world-import-file')?.remove();
  const status=document.createElement('div'),label=document.createElement('span');
  status.className='world-import-file';
  label.className=file||indicator?'imported':'';
  label.textContent=file?'✓ Imported · '+file.name:indicator??'Not imported';
  status.append(label);
  if(kind&&file){
   const remove=document.createElement('button');
   remove.type='button';
   remove.textContent='Remove '+kind;
   remove.onclick=()=>{
    if(confirm('Remove '+kind+' from this world? Authored notes and articles will stay, but links to missing features will be unresolved.'))
     updateWorldSource(kind,'remove');
   };
   status.append(remove);
  }
  row.append(status);
 }
}
function openImport(){
 const {active}=projects;
 if(!active||openingAtlas||editor.active||importDialog.open)return;
 renderImportSources(active);
 importStatus.textContent='';
 importStatus.classList.remove('studio-form-error');
 importDialog.showModal();
}
$('import').onclick=$('import-settings').onclick=openImport;
importDialog.addEventListener('cancel',event=>{if(importing)event.preventDefault();});
for(const button of importDialog.querySelectorAll('[data-world-import]')){
 button.onclick=()=>$(button.dataset.worldImport).click();
}
for(const [kind,id] of Object.entries(sourceInputs)){
 $(id).onchange=event=>{
  const file=event.target.files[0];
  event.target.value='';
  if(file)updateWorldSource(file,kind);
 };
}
async function updateWorldSource(file,kind){
 const {active}=projects;
 if(!active||openingAtlas||editor.active)return;
 const rivers=kind==='rivers';
 const layer=layerKinds.includes(kind);
 if(rivers&&active.edits.rivers!==null&&!confirm('Replace the current river edits with these guides?'))return;
 importing=openingAtlas=true;
 for(const button of importDialog.querySelectorAll('button'))button.disabled=true;
 $('projects-back').disabled=$('import').disabled=$('edit-rivers').disabled=true;
 $('loading').hidden=false;
 importStatus.classList.remove('studio-form-error');
 const row=$(sourceInputs[kind==='remove'?file:kind]).parentElement;
 row.append(importStatus);
 const progress=reportAtlasLoading;
 let success=rivers?'River guides updated.':'Opened the updated source copy.';
 progress(kind==='remove'?'Removing layer…':layer?'Reading GeoJSON layers…':rivers?'Reading river guides…':'Reading world geography…');
 importStatus.scrollIntoView({block:'nearest'});
 try {
  await projects.flush();
  if(kind==='remove'){
   await projects.removeLayer(file);
   studio.layersChanged();
   success='Removed '+file+' from this world.';
  }else if(layer){
   const added=await projects.updateLayers([file],progress,keys=>confirm('Replace '+keys.join(', ')+' in this world? Names, notes and links follow matching Azgaar IDs. Use exports from the same map.'),[kind]);
   if(!added){importStatus.textContent='No layers changed.';return;}
   studio.layersChanged();
   dirty=true;
   success='Imported '+Object.entries(added).map(([key,rows])=>rows.length.toLocaleString()+' '+key).join(' · ')+'.';
   if(added.routes&&active.edits.studio.sourceMask.includes('route'))success+=' Routes are inactive in this world.';
  }else if(rivers){
   if(file.size>384*1024*1024)throw Error('Choose a Rivers GeoJSON file up to 384 MiB.');
   const placement=active.edits.planet.placement;
   const {rivers:guides,projected}=await importRiverGuides(file,progress,placement);
   renderer.resourceView.stopPainting();cancelLabelDrag();suspendTerrain();zoomTarget=null;
   await installRiverEdits(projected?guides:transformRivers(guides,placement));
   await projects.flush();
  }else{
   const record=await workspace.copyWithGeography(active,file,kind,progress);
   studio.saveLayout(record.project.id);
   territory.close();
   studio.unmount();
   await mountProject(record);
  }
  if(importDialog.open){
   renderImportSources(projects.active);
   row.append(importStatus);
   importStatus.textContent=success;
  }
  toast(success);
 }catch(error){
  if(importDialog.open){
   importStatus.classList.add('studio-form-error');
   importStatus.textContent=error.message;
  }else toast(error.message);
 }finally{
  importing=openingAtlas=false;
  for(const button of importDialog.querySelectorAll('button'))button.disabled=false;
  $('loading').hidden=true;
  $('projects-back').disabled=$('import').disabled=$('edit-rivers').disabled=false;
 }
}
reducedMotion.addEventListener('change',()=>{dirty=true;});
new ResizeObserver(()=>{dirty=true;editor?.draw();}).observe(canvas);canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();$('status').textContent='Renderer lost — reload to recover';toast('Graphics context lost. Reload the page to recover.');});
let last=0,weatherTime=0,riverTime=0;
function frame(ms){
 if(!atlasActive||!surface)return;
 frameRequest=requestAnimationFrame(frame);
 if(!canvas.clientWidth||!canvas.clientHeight){last=ms;return;}
 const elapsed=last?ms-last:16.7,dt=Math.min(elapsed/1000,.05);
 last=ms;
 if(focusTarget){
  const dyaw=((focusTarget.yaw-view.yaw+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI;
  const dpitch=focusTarget.pitch-view.pitch;
  const amount=1-Math.exp(-dt*14);
  if(Math.abs(dyaw)+Math.abs(dpitch)<.001){
   view.yaw=focusTarget.yaw;
   view.pitch=focusTarget.pitch;
   focusTarget=null;
  }else{
   view.yaw+=dyaw*amount;
   view.pitch+=dpitch*amount;
  }
  lastMotion=ms;dirty=true;
 }
 if(zoomTarget!==null){
  const delta=zoomTarget-view.distance;
  if(Math.abs(delta)<(zoomTarget-1)*.002){
   view.distance=zoomTarget;
   zoomTarget=null;
  }else view.distance+=delta*(1-Math.exp(-dt*18));
  lastMotion=ms;dirty=true;
 }
 if(renderer?.photos.enabled&&!renderer.photos.loading&&options.mode===0&&view.distance<1.28)loadTerrainPhotos();
 updateTerrain();
 if(spinning){view.yaw+=dt*.06;dirty=true;lastMotion=ms;}
 if(terrainActive&&Math.abs(tilt-tiltTarget)>.025){
  tilt+=(tiltTarget-tilt)*(1-Math.exp(-dt*10));
  dirty=true;lastMotion=ms;
 }
 const moving=spinning||!!drag||ms-lastMotion<180;
 if(moving!==wasMoving){dirty=true;wasMoving=moving;if(!moving)studio.remember();}
 if(moving&&quality==='auto'&&lastDraw&&ms-lastDraw<300&&ms-lastAdjust>220){
  adaptive=adjustScale(adaptive,elapsed);lastAdjust=ms;
 }
 const animate=!reducedMotion.matches&&quality!=='performance'&&options.mode===0;
 if(animate)weatherTime+=Math.min(elapsed,200)/1000;
 const animateRivers=!reducedMotion.matches&&terrainActive&&options.rivers&&options.waterMotion;
 if(animateRivers)riverTime+=Math.min(elapsed,200)/1000;
 const weather=options.clouds||(options.waterMotion&&view.distance<1.16);
 const interval=terrainActive?(quality==='high'?105:145):view.distance<1.16?140:270;
 const forest=terrainActive?terrain?.diagnostics?.forest:null;
 const wind=options.forestWind!==false&&(forest?.near||forest?.mid||forest?.props);
 const weatherTick=animate&&(weather||wind)&&ms-lastDraw>=interval;
 const riverTick=animateRivers&&terrain?.diagnostics?.riverMotion&&ms-lastDraw>=(quality==='performance'?83:quality==='high'?33:42);
 const forestTick=terrainActive&&(terrain?.diagnostics?.forest?.pending??0)>0&&ms-lastDraw>=80;
 if(renderer&&surface&&(dirty||weatherTick||forestTick||riverTick)){
  const scale=renderScale(quality,moving,Math.round(adaptive*10)/10);
  const time=weatherTime;
  const showPolitics = politicalOverlayVisible();
  options.politicalColors = showPolitics&&(options.mode<3&&$('politics-colors').checked||
   options.mode===4&&!thematic.cells?.columns.state);
  options.thematic=thematic.texture;
  options.thematicPolygons=cells.draw(view,!terrainActive&&!editor.active,options.thematic?.cellColors);
  if(terrainActive){
   try{terrain.render(view,options,time,scale,tilt,bearing,quality,moving,blend,riverTime);}
   catch(error){terrainError(error);renderer.render(view,options,time,scale);}
   finally{finishTerrainPreparation();}
  }else renderer.render(view,options,time,scale);
  renderer.resourceView.draw(view,options.mode===3&&!terrainActive&&!editor?.active);
  politics.draw(view, showPolitics && $('politics-borders').checked, showPolitics && $('politics-labels').checked, showPolitics);
  refreshLabelControls();
  studio.draw(view,terrainPicking(),!editor.active&&!territory.active&&!renderer.resourceView.painter.resource,terrainAvailable());
  $('studio-active-tool').textContent=territory.active?'PAINT TERRITORY':studio.settlementEditor.pick?'PLACE SETTLEMENT':studio.draft?'DRAW REGION':editor.active?'RIVER EDITOR':measure.active?'MEASURE':renderer.resourceView.painter.resource?'PAINT '+renderer.resourceView.painter.resource.name.toUpperCase():cells.active?'INSPECT CELLS':'SELECT';
  editor?.draw();measure.draw();
  let altitude=(view.distance-1)*planet.radius,clearance=null;
  if(terrainActive&&terrain?.lastCamera){const cam=terrain.lastCamera;altitude=(Math.hypot(cam.eye[0],cam.eye[1],1+cam.eye[2])-1)*planet.radius;clearance=Math.max(0,(altitude/planet.radius-(cam.groundAtEye??0))*planet.radius);}
  $('planet-altitude').textContent='Altitude above datum: '+planet.length(altitude)+(clearance!==null?' · Estimated rendered clearance: '+planet.length(clearance):'');
  ruler.refresh();
  if(!$('terrain-diagnostics').hidden){const d=terrainActive?terrain?.diagnostics:null;$('terrain-diagnostics-data').textContent=d?['Mode: '+(d.fallback?'Regional fallback':d.local?'Nested local LOD':'Regional mesh'),'Mesh levels: '+d.levels,'Core sample spacing: '+Math.round(d.spacingM).toLocaleString()+' m','Terrain triangles: '+Math.round(d.triangles).toLocaleString(),'3D trees: '+(d.treeCandidates??0).toLocaleString(),'Forest LOD: '+(d.forest?.near??0)+' / '+(d.forest?.mid??0)+' / '+(d.forest?.far??0),'Distant stands: '+(d.forest?.stands??0)+' · reach '+Math.round(d.forest?.standDistance??0).toLocaleString()+' m','Forest triangles: '+(d.forest?.triangles??0).toLocaleString(),'Tree assets: '+(d.forest?.baked?'Baked branch meshes':'Procedural fallback'),'Ground props: '+(d.forest?.props??0),'Forest tiles: '+(d.forest?.tiles??0)+' · queued '+(d.forest?.pending??0),'World seed hash: '+d.seed,'Frame interval: '+Math.round(elapsed)+' ms','Rendered canvas: '+canvas.width+' × '+canvas.height].join('\n'):'Orbit · '+canvas.width+' × '+canvas.height;}
  captureThumbnail();
  lastDraw=ms;dirty=false;
  $('scale').textContent=(terrainActive?'3D TERRAIN':view.distance<1.035?'LOCAL VIEW':view.distance<1.25?'REGIONAL VIEW':view.distance<2?'NEAR ORBIT':'ORBIT')+(moving&&scale<1?' · ADAPTIVE':'');
 }
}
editor=new RiverEditor({canvas,view,getSurface:()=>surface,getPlacement:()=>projects.active?.edits.planet.placement,notify:toast,onToggle:active=>{focusTarget=zoomTarget=null;if(active){mapTools.activate('rivers');suspendTerrain();}else mapTools.release('rivers');spinning=false;$('spin').textContent='▷';$('import').disabled=active;document.querySelector('.app').classList.toggle('river-editing',active);$('hint').textContent=active?(touchControls?'Drag nodes · Pinch to zoom':'Drag nodes · Drag empty space to orbit · Scroll to zoom'):orbitHint;dirty=true;},apply:installRiverEdits});
async function installRiverEdits(model){
 const record=projects.active;
 if(!record)throw Error('Open a world before editing rivers.');
 const {working,fields}=await prepareProjectSurface(record.surface,{...record.edits,rivers:model});
 installSurface(working,fields,true);
 renderer.resourceView.setEcologyGeography(surface,planet.radius);
 projects.update({rivers:model});
 studio.reindex();studio.refresh();
}

function initializeRenderer(){
 if(renderer)return;
 renderer=new GlobeRenderer(canvas);
 renderer.resourceView=new ResourceView(renderer.gl,renderer.program,()=>{dirty=true;},edits=>{
  projects.update(edits);
  if(edits.generation)nationResources.reset();
  else nationResources.clearReports();
  entityInspector.refreshResources();
  studio.editor.refreshCards();
 },activateBrush);
 try{$('orbit-background-toggle').checked=localStorage.getItem('worldbuilder.orbitBackground.enabled')!=='false';}catch{}
 renderer.background.enabled=$('orbit-background-toggle').checked;
 renderer.background.restore().then(name=>{$('orbit-background-status').textContent=name;dirty=true;});
 renderer.relief.load().then(()=>{dirty=true;});
 renderer.weather.load().then(()=>{dirty=true;});
}

async function mountProject(record){
 openingAtlas=true;
 cancelAnimationFrame(frameRequest);
 renderer?.resourceView.clearWorld();
 launcher.hide();
 $('loading').hidden=false;
 $('projects-back').disabled=true;
 reportAtlasLoading('Preparing the world atlas…');
 try{
  initializeRenderer();
  reset();
  setMapMode(0);
  await setSurface(record);
  projects.use(record);
  if($('world-storage').open)refreshStorageUsage();
  politicalLayer.reset(record.surface);
  thematic.reset(record.surface.cellData,record.surface.politics);
  const camera=studio.mount(record);
  cells.setWorld(entityInspector.directory.cells);
  workspaceLayers.forEach((id,index)=>{
   const checked=camera?.layers?.[index];
   $(id).checked=typeof checked==='boolean'?checked:!['grid','cell-boundaries'].includes(id);
   if(Object.hasOwn(options,id))options[id]=$(id).checked;
  });
  if([0,1,2,3,4,5,6,7,8].includes(camera?.mode)&&!$('atlas-thematic-mode').querySelector('option[value="'+camera.mode+'"]:disabled'))setMapMode(camera.mode);
  if(camera&&['yaw','pitch','distance','tilt','bearing'].every(key=>Number.isFinite(camera[key]))){
   view.yaw=camera.yaw;view.pitch=clamp(camera.pitch,-1.53,1.53);view.distance=clamp(camera.distance,1.00001,6);
   tilt=tiltTarget=clamp(camera.tilt,0,175);bearing=camera.bearing;
   terrainSuppressed=camera.suppressed===true||options.mode!==0;
  }
  atlasActive=true;
  last=0;
  dirty=true;
  frameRequest=requestAnimationFrame(frame);
 }catch(error){
  atlasActive=false;
  await launcher.show();
  throw error;
 }finally{
  openingAtlas=false;
  $('projects-back').disabled=false;
 }
}
installWorkspaceAppearance({onThemeOpen:()=>studio.layout.popover()});
installAtlasDocks();
const mapSettings=new MapSettings();
const worldCreation=new WorldCreation($('world-creation'),$('world-creation-stage'));
const usageStats=createUsageStats();
$('project-usage-stats').hidden=!usageStats.available;
$('share-usage-stats').checked=usageStats.enabled;
$('share-usage-stats').onchange=event=>usageStats.setEnabled(event.target.checked);
const workspace=new ProjectWorkspace(mountProject,record=>mapSettings.open(record,{newWorld:true}),async operation=>{
 await worldCreation.run(operation);
 if(atlasActive){
  canvas.focus({preventScroll:true});
  usageStats.worldCreated();
 }
});
$('map-settings-open').onclick=async()=>{
 const record=projects.active;
 if(!record||openingAtlas)return;
 try{
  const settings=await mapSettings.open(record,{ecologySurface:surface});
  if(settings&&projects.active===record){
   renderer.resourceView.regenerate(settings.generation,null,false);
   toast('Map settings applied. Painted layers were kept.');
  }
 }catch(error){toast(error.message);}
};
const launcher=new ProjectLauncher({
 open:(id,progress)=>workspace.open(id,progress),
 create:(files,progress,previous,mask)=>workspace.create(files,message=>{
  worldCreation.progress(message);progress(message);
 },previous,mask),
 uninhabitedCopy:(id,name)=>workspace.uninhabitedCopy(id,name),
 import:(file,progress)=>workspace.import(file,progress),
 demo:()=>workspace.demo(),
 export:(id,progress)=>workspace.export(id,progress)
});

function captureThumbnail(){
 const active=projects.active;
 if(!active||active.project.thumbnail||active.capturing||canvas.width<2)return;
 active.capturing=true;
 const thumb=document.createElement('canvas');
 thumb.width=320;
 thumb.height=184;
 const scale=Math.max(thumb.width/canvas.width,thumb.height/canvas.height);
 const width=canvas.width*scale,height=canvas.height*scale;
 thumb.getContext('2d').drawImage(canvas,(thumb.width-width)/2,(thumb.height-height)/2,width,height);
 thumb.toBlob(blob=>{
  if(!blob||blob.type!=='image/webp')return;
  active.project.thumbnail=blob;
  projects.saveThumbnail(active.project.id,blob).catch(()=>{});
 },'image/webp',.76);
}

$('projects-back').onclick=async()=>{
 if(openingAtlas||editor.busy)return;
 if(editor.active&&!editor.discard())return;
 $('projects-back').disabled=true;
 try{
  try{await projects.close();}
  catch(error){
   toast(error.message);
   if(!confirm('This world has unsaved changes. Go back to the library without saving?'))return;
   projects.leaveWithoutSaving();
  }
  territory.close();
  studio.unmount();
  atlasActive=false;
  cancelAnimationFrame(frameRequest);
  if(editor.active){editor.clear();editor.toggle();}
  measure.toggle(false);ruler.release();reset();
  for(const id of ['planet-panel','measure-panel','terrain-panel','river-panel'])$(id).hidden=true;
  renderer.resourceView.clearWorld();
  installPolitics(null);
  politicalLayer.reset(null);
  nationResources.setWorld(null);
  cells.setWorld(null);
  thematic.reset(null);
  const blank={width:1,height:1,data:new Uint8Array(4),riverModel:[]};
  const fields=buildRenderFields(blank);
  fields.riverAtlas=buildRiverAtlas();
  if(!renderer.gl.isContextLost()){
   renderer.setSurface(blank,fields);
   terrain?.setSurface(blank,fields);
  }
  surface=latestFields=null;
  await launcher.show();
 }catch(error){toast(error.message);}
 finally{$('projects-back').disabled=false;}
};
$('project-save').onclick=()=>projects.flush().catch(error=>toast(error.message));
$('project-backup').onclick=async()=>{
 const active=projects.active;
 if(!active)return;
 $('project-backup').disabled=true;
 try{await workspace.export(active.project.id,()=>{},active);}
 catch(error){toast(error.message);}
 finally{$('project-backup').disabled=false;}
};
document.addEventListener('keydown',event=>{
 if(atlasActive&&(event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='s'){
  event.preventDefault();
  $('project-save').click();
 }
});
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){studio.saveLayout();projects.flush().catch(()=>{});}
});
window.addEventListener('beforeunload',event=>{
 if(Object.keys(projects.pending).length||projects.inFlight){event.preventDefault();event.returnValue='';}
});

launcher.setBusy(true);
launcher.message('Checking local worlds…');
try{
 await migrateLegacyLibrary();
 await launcher.show();
 launcher.message('');
}catch(error){
 try{await launcher.show();}catch{}
 launcher.message('Local library could not finish loading. '+error.message,true);
}finally{launcher.setBusy(false);usageStats.launcherReady();}

if('serviceWorker' in navigator&&location.protocol!=='file:'){
 navigator.serviceWorker.register(new URL('../offline-worker.js',import.meta.url),{type:'module',updateViaCache:'none'}).catch(()=>{});
}
