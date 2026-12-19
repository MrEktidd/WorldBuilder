import { buildCoastField } from '../coast-field.js';
import { clamp, wrap } from '../geo.js';
import { generateField, RESOURCES } from '../resource-model.js';
import { validResourceGeneration } from '../resource-rules.js';
import { occurrenceSampler } from '../resources/ecology.js';
import { toGeographic } from '../river-model.js';
import { PREVIEW_WIDTH, PREVIEW_HEIGHT } from './map-settings-preview.js';
import { identityPlacement,landSolidAngle,resampleSurface,transformRivers } from './world-placement.js';

const resources=new Map(RESOURCES.map(resource=>[resource.id,resource]));
const palette=[
 [17,33,47],[141,111,75],[115,111,96],[126,119,65],[92,112,74],
 [66,108,73],[72,109,75],[42,91,63],[51,93,81],[67,91,79],
 [109,130,124],[177,189,193],[54,105,103]
];
let geography,ecology,cellData,cache;

export function previewBase(surface,width=PREVIEW_WIDTH,height=PREVIEW_HEIGHT){
 const pixels=new Uint8ClampedArray(width*height*4);
 for(let y=0,i=0;y<height;y++){
  const sy=Math.floor((y+.5)*surface.height/height);
  for(let x=0;x<width;x++,i+=4){
   const sx=Math.floor((x+.5)*surface.width/width);
   const j=(sy*surface.width+sx)*4;
   const type=surface.data[j+2];
   const color=type===1?(palette[surface.data[j+1]]??palette[4]):type===2?[58,102,126]:palette[0];
   const shade=type===1?.74+surface.data[j]/235:1;
   for(let k=0;k<3;k++)pixels[i+k]=color[k]*shade;
   pixels[i+3]=255;
  }
 }
 return pixels;
}

// Sample a bounded number of guide segments. A globe-wide thumbnail can't
// represent a river's physical width, so use line guides and disclose that.
export function previewRiverGuides(surface,resource,generation,budget=4096){
 if(resource.components?.habitat?.medium!=='fresh')return [];
 const at=occurrenceSampler(surface,resource,generation);
 if(!at)return [];
 const rivers=surface.routedRivers??surface.riverModel??[];
 const segments=rivers.reduce((count,river)=>count+Math.max(0,river.nodes.length-1),0);
 const stride=Math.max(1,Math.ceil(segments/budget));
 let visited=0;
 const guides=[];
 for(const river of rivers){
  const flow=Math.max(1,Number(river.properties?.discharge)||60);
  for(let i=1;i<river.nodes.length;i++){
   if(visited++%stride)continue;
   const a=toGeographic(river.nodes[i-1]),b=toGeographic(river.nodes[i]);
   const dx=wrap(b[0]-a[0]);
   const value=at(wrap(a[0]+dx/2),(a[1]+b[1])/2,{river:{flow}});
   if(value?.habitat==='river'&&value.current>0)
    guides.push([a[0],a[1],a[0]+dx,b[1],clamp(value.current/value.reference,0,1)]);
  }
 }
 return guides;
}

export function previewCoverage(field,width=PREVIEW_WIDTH,height=PREVIEW_HEIGHT){
 let positive=0,total=0;
 for(let y=0;y<height;y++){
  const weight=Math.cos(((y+.5)/height-.5)*Math.PI);
  total+=width*weight;
  for(let x=0;x<width;x++)if(field[y*width+x]>0)positive+=weight;
 }
 return 100*positive/total;
}

export function previewSurface(source,radius,placement){
 const planet={...source.planet,radiusKm:radius??source.planet?.radiusKm};
 if(identityPlacement(placement))return {...source,planet};
 // Keep worker cost bounded for drafts; the final editor renders at source resolution.
 const raster=resampleSurface(source,placement,PREVIEW_WIDTH*2,PREVIEW_HEIGHT*2);
 return {...source,...raster,planet,riverModel:transformRivers(source.riverModel,placement)};
}

if(typeof self!=='undefined')self.onmessage=({data})=>{
 if(data.geography){
  ({geography,ecology,cellData}=data);
  cache=null;return;
 }
 const {sequence,id,generation,planetKey,radius,placement,needBase,needLand,disabled}=data;
 try{
  if(!geography)throw Error('Preview input unavailable.');
  if(cache?.key!==planetKey)cache={key:planetKey};
  const cacheSurface=wild=>wild
   ?(cache.ecology??=previewSurface(ecology,radius,placement))
   :(cache.geography??=previewSurface(geography,radius,placement));
  const reply={sequence,id,planetKey},transfer=[];
  if(needBase){
   cache.base??=previewBase(cacheSurface(false));
   reply.pixels=cache.base.slice();transfer.push(reply.pixels.buffer);
  }
  if(needLand){
   if(cache.solidAngle===undefined)cache.solidAngle=cellData?landSolidAngle(cellData,placement):null;
   reply.solidAngle=cache.solidAngle;
  }
  if(id&&!disabled){
   const resource=resources.get(id);
   if(!resource||!validResourceGeneration(generation))throw Error('Preview input unavailable.');
   const source=cacheSurface(resource.kind==='wild');
   if(resource.kind!=='wild'&&!resource.count&&resource.province==='water')cache.coast??=buildCoastField(source);
   reply.field=generateField(source,resource,PREVIEW_WIDTH,PREVIEW_HEIGHT,cache.coast,generation);
   reply.rivers=previewRiverGuides(source,resource,generation);
   reply.coverage=previewCoverage(reply.field);
   transfer.push(reply.field.buffer);
  }
  self.postMessage(reply,transfer);
 }catch{self.postMessage({sequence,id,planetKey,error:true});}
};
