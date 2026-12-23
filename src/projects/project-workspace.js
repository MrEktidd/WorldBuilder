import {identityPlacement,transformMapLayers,validPlacement} from '../world/world-placement.js';
import {SOURCE_SYSTEMS} from '../world/civilization.js';
import {CellData,cellRings} from '../world/cell-data.js';
import * as store from './project-store.js?v=0.1.85';
import {defaultEdits,newProject,rasterFoundation,sourceFoundation,validateRaster,validateSourceFiles} from './project-schema.js?v=0.1.91';
import {validCellCache} from '../world/cell-data.js';
import {runWorker,importLayers,importCells,importGeography,readArchive,writeArchive} from './project-manager.js?v=0.1.91';
import {loadPreview} from '../preview.js';
import {DAMIA_PLANET} from '../planet-model.js';

async function loadLayers(edits,progress){
 const sources=edits.layers??{};
 const files=Object.values(sources);
 return files.length?(await importLayers(files,progress,Object.keys(sources))).layers:{};
}

export class ProjectWorkspace {
 constructor(mount,configureNewWorld,showWorldCreation=operation=>operation()){
  this.mount=mount;
  this.configureNewWorld=configureNewWorld;
  this.showWorldCreation=showWorldCreation;
 }
 async applyPlacement(record,progress=()=>{}){
  const source=record.sourceSurface??record.surface;
  record.sourceSurface=source;
  const {placement,radius}=record.edits.planet;
  if(!validPlacement(placement))throw Error('Invalid planetary map placement.');
  if(placement==null){
   // Step 1 explicitly saves the physical scale even when angular geometry
   // stays unchanged. Older projects lack the placement key and keep their
   // historical resource rendering until a future migration opts them in.
   if(Object.hasOwn(record.edits.planet,'placement')&&Number.isFinite(radius))
    record.surface={...source,planet:{...source.planet,radiusKm:radius}};
   return record;
  }
  if(!source.cellData)throw Error('This fitted world requires its original source cells.');
  const reference=source.planet?.radiusKm??6371;
  if(!Number.isFinite(radius)||Math.abs(radius*placement.scale-reference)>Math.max(1e-4,reference*1e-7))
   throw Error('This source scale does not match the fitted map. Use its original geography files.');
  if(!identityPlacement(placement)){
   progress('Fitting the imported geography to the planet…');
   record.surface=validateRaster(await runWorker('../world/world-placement-worker.js',
    {surface:source,placement}));
   record.mapLayers=transformMapLayers(record.mapLayers,placement);
  }
  record.surface={...record.surface,planet:{...source.planet,radiusKm:radius}};
  return record;
 }
 async open(id,progress){
  const record=await store.openProject(id);
  const {foundation}=record;
  if(foundation.type==='raster')record.surface=foundation.raster;
  else {
   try{
    const cached=await store.getCache(foundation.id);
    if(cached)record.surface=validateRaster(cached);
   }catch{}
   if(!record.surface){
    const {surface}=await importGeography(foundation.files,progress);
    record.surface=validateRaster(surface);
    await store.cacheSurface(foundation.id,surface).catch(()=>{}); // Optional; the source remains available.
   }else if(!validCellCache(record.surface.cellData)){
    try{
     const cellData=await importCells(foundation.files[0],progress);
     record.surface={...record.surface,cellData};
     await store.cacheSurface(foundation.id,record.surface).catch(()=>{});
    }catch{
     record.surface={...record.surface,cellData:null,notes:[...record.surface.notes,
      'Source cells could not be indexed. The existing atlas cache is still available.']};
    }
   }
  }
  record.mapLayers=await loadLayers(record.edits,progress);
  await this.applyPlacement(record,progress);
  await this.mount(record);
 }
 async create(files,progress,previous,sourceMask=[]){
  validateSourceFiles(files);
  const {surface,sourceFiles,layers,layerFiles}=await importGeography(files,progress);
  validateRaster(surface);
  const foundation=sourceFoundation(sourceFiles,surface);
  let project,edits;
  if(previous){
   const old=await store.openProject(previous);
   const raster=old.foundation.raster;
   const oldId=raster?.planet?.id, oldSeed=raster?.planet?.seed;
   const sameId=oldId&&oldId===surface.planet?.id;
   const sameSeed=oldSeed&&oldSeed===surface.planet?.seed&&raster.name===surface.name;
   if(foundation.provider!=='azgaar'||(!sameId&&!sameSeed))
    throw Error('The original Azgaar export could not be matched to this recovered world.');
   project=newProject({surface,foundation,name:old.project.name.slice(0,86)+' (source copy)',
    description:old.project.description});
   edits=old.edits;
   project.planet.radiusKm=edits.planet.radius??project.planet.radiusKm;
  }else{
   project=newProject({surface,foundation});
   edits=defaultEdits();
   edits.studio.sourceMask=sourceMask;
  }
  edits.layers={...edits.layers,...layerFiles};
  const mapLayers=previous?await loadLayers(edits,progress):layers;
  validateSourceFiles([...sourceFiles,...Object.values(edits.layers)]);
  const record={project,foundation,edits,surface,mapLayers};
  const freshSetup=!previous&&this.configureNewWorld;
  if(freshSetup){
   progress('Configure your map.');
   const settings=await this.configureNewWorld(record);
   if(!settings){progress('Create cancelled. No world was saved.');return;}
   edits.generation=settings.generation;
   if(settings.planet){
    edits.planet={...edits.planet,...settings.planet};
    project.planet.radiusKm=edits.planet.radius??project.planet.radiusKm;
   }
  }
  const openNewMap=async()=>{
   await this.applyPlacement(record,progress);
   progress('Saving the new world…');
   await store.createProject(record);
   store.cacheSurface(foundation.id,surface).catch(()=>{});
   await this.mount(record);
  };
  if(freshSetup)await this.showWorldCreation(openNewMap);
  else await openNewMap();
 }
 async copyWithGeography(previous,file,kind,progress){
  const files=[file,...(previous.foundation.files?.slice(1)??[])];
  validateSourceFiles([...files,...Object.values(previous.edits.layers??{})]);
  const {surface,sourceFiles}=await importGeography(files,progress);
  validateRaster(surface);
  const foundation=sourceFoundation(sourceFiles,surface);
  const full=kind==='full';
  if(foundation.provider!==(full?'azgaar':'cells-geojson'))
   throw Error(full?'Choose an Azgaar Full JSON export.':'Choose a Cells GeoJSON export.');
  const previousSource=previous.sourceSurface??previous.surface;
  const current=previousSource.planet, incoming=surface.planet;
  if(full&&current?.id&&current.id!==incoming?.id&&
   (!current.seed||current.seed!==incoming?.seed||previousSource.name!==surface.name))
   throw Error('This Full JSON appears to belong to a different world. Use Worlds to import it as a separate project.');
  const {edits}=previous;
  if(edits.studio.territory?.length){
   const old=new CellData(previousSource.cellData), next=new CellData(surface.cellData);
   for(const [id] of edits.studio.territory){
    const a=old.row(id), b=next.row(id);
    const before=a>=0?cellRings(old.data,a):null, after=b>=0?cellRings(next.data,b):null;
    if(!before||!after||old.data.kinds[a]!==next.data.kinds[b]||before.length!==after.length||
     before.some((ring,index)=>ring.length!==after[index].length||ring.some((value,i)=>value!==after[index][i])))
     throw Error('The new source changes painted cell geometry. Import it as a separate project to preserve your territory.');
   }
  }
  const suffix=' (source copy)';
  const previousName=previous.project.name;
  const name=previousName.endsWith(suffix)?previousName:previousName.slice(0,100-suffix.length)+suffix;
  const project=newProject({surface,foundation,name,
   description:previous.project.description});
  project.planet.radiusKm=edits.planet.radius??project.planet.radiusKm;
  const oldKind={azgaar:'full','cells-geojson':'cells'}[previous.foundation.provider];
  const oldFile=previous.foundation.files?.[0];
  project.geographyImports={
   ...previous.project.geographyImports,
   ...(oldKind&&oldFile?{[oldKind]:oldFile.name}:{}),
   [kind]:file.name
  };
  const mapLayers=await loadLayers(edits,progress);
  const record={project,foundation,edits,surface,mapLayers};
  await this.applyPlacement(record,progress);
  progress('Saving the updated copy…');
  await store.createProject(record);
  store.cacheSurface(foundation.id,surface).catch(()=>{});
  return record;
 }
 async uninhabitedCopy(id,name){
  return store.duplicateProject(id,name.slice(0,85)+' (uninhabited)',null,edits=>({
   ...edits, labels:[],studio:{...edits.studio,civilizations:[],territory:[],settlements:[],
    sourceMask:Object.keys(SOURCE_SYSTEMS)}
  }));
 }
 async demo(){
  const surface={...await loadPreview(),planet:DAMIA_PLANET};
  const foundation=rasterFoundation(surface,'damia-overview');
  const project=newProject({surface,foundation,description:'Bundled Damia overview'});
  const record={project,foundation,edits:defaultEdits(),surface};
  await store.createProject(record);
  await this.mount(record);
 }
 async import(file,progress){
  const restored=await readArchive(file,fraction=>progress('Checking archive · '+Math.round(fraction*100)+'%'));
  let {surface}=restored;
  if(restored.files){
   ({surface}=await importGeography(restored.files,progress));
   validateRaster(surface);
  }
  const foundation=restored.files?sourceFoundation(restored.files,surface):rasterFoundation(surface,restored.project.provider);
  const {name,description,createdAt,thumbnail}=restored.project;
  const project=newProject({surface,foundation,name,description,createdAt});
  project.planet.radiusKm=restored.edits.planet.radius??surface.planet?.radiusKm??null;
  if(thumbnail)project.thumbnail=thumbnail;
  const history=restored.project.geographyImports;
  for(const kind of ['full','cells']){
   if(typeof history?.[kind]==='string'){
    project.geographyImports??={};
    project.geographyImports[kind]=history[kind];
   }
  }
  const mapLayers=await loadLayers(restored.edits,progress);
  const record={project,foundation,edits:restored.edits,surface,mapLayers};
  await this.applyPlacement(record,progress);
  progress('Saving the imported world…');
  await store.createProject(record);
  if(foundation.type==='source')store.cacheSurface(foundation.id,surface).catch(()=>{});
  await this.mount(record);
 }
 async export(id,progress,active){
  const {project,foundation,edits}=active??await store.openProject(id);
  const archive=await writeArchive({project,foundation,edits},fraction=>progress('Packing world · '+Math.round(fraction*100)+'%'));
  const url=URL.createObjectURL(archive);
  const a=document.createElement('a');
  a.href=url;
  a.download=(project.name.replace(/[<>:"/\\|?*]/g,'-').trim()||'World')+'.world';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
 }
}
