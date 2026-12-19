export const PREVIEW_WIDTH=432,PREVIEW_HEIGHT=216;

function raster(surface,planet,rivers){
 return {width:surface.width,height:surface.height,data:surface.data,
  temperature:surface.temperature,planet,source:surface.source,name:surface.name,
  riverModel:rivers};
}

function polygonData(data){
 if(!data?.ids?.length)return null;
 const {ids,kinds,areas,vertices,cellRings,ringStarts,ringVertices}=data;
 return {ids,kinds,areas,vertices,cellRings,ringStarts,ringVertices};
}

export class MapSettingsPreview {
 constructor(canvas,status){
  this.canvas=canvas;this.status=status;
  this.canvas.width=PREVIEW_WIDTH;this.canvas.height=PREVIEW_HEIGHT;
  this.normal=new Intl.NumberFormat(undefined,{maximumFractionDigits:1});
  this.sequence=0;
 }
 planet(radius,placement){
  const key=JSON.stringify([radius??null,placement??null]);
  this.planetState={radius,placement,key};
  if(this.baseKey!==key){
   this.base=null;this.baseKey=null;
   delete this.canvas.dataset.previewResource;
   delete this.canvas.dataset.previewPlanet;
   this.draw();
  }
 }
 open(record,working=record.surface){
  this.close();
  const source=record.surface;
  this.planet(record.edits?.planet?.radius??source?.planet?.radiusKm,null);
  if(!source?.data||!working?.data||typeof Worker!=='function'){
   this.status.textContent='No map raster available for this preview.';return;
  }
  try{
   const worker=new Worker(new URL('./map-settings-preview-worker.js',import.meta.url),{type:'module'});
   this.worker=worker;
   worker.onmessage=({data})=>{
    if(worker!==this.worker)return;
    if(data.pixels&&data.planetKey===this.planetState.key&&this.baseKey!==data.planetKey){
     this.base=data.pixels;this.baseKey=data.planetKey;this.draw();
    }
    this.active=false;
    if(data.sequence===this.sequence&&data.planetKey===this.planetState.key){
     if(!data.error)this.canvas.dataset.previewPlanet=data.planetKey;
     if(data.error){
      this.draw();this.status.textContent='This preview could not be built.';
      this.landResult?.(null);
     }else if(data.field){
      this.draw(data.field,this.resource.color,data.rivers);
      const habitat=data.coverage>0
       ?(data.coverage<.1?'Under 0.1%':this.normal.format(data.coverage)+'%')+' of the preview shows potential.'
       :'No potential visible in the map raster at this scale.';
      this.status.textContent=habitat+(data.rivers.length?' Lines mark sampled river guides.':'');
      this.canvas.dataset.previewResource=data.id;
     }else if(!data.id){
      this.status.textContent='Map footprint at proposed scale.';
      this.landResult?.(data.solidAngle??null);
     }
    }
    this.flush();
   };
   worker.onerror=()=>{
    if(worker!==this.worker)return;
    const callback=this.landResult;
    this.close();this.status.textContent='This preview could not be built.';
    callback?.(null);
   };
   const authored=record.edits?.rivers;
   const origin=raster(source,source.planet,source.riverModel);
   const biology=raster(working,{...working.planet,
    radiusKm:record.edits?.planet?.radius??working.planet?.radiusKm},
    working.routedRivers??authored??working.riverModel);
   worker.postMessage({geography:origin,ecology:biology,cellData:polygonData(source.cellData)});
  }catch{
   this.close();this.status.textContent='This preview could not be built.';
  }
 }
 request(resource,generation,disabled=false,onLandSolidAngle){
  clearTimeout(this.timer);
  const sequence=++this.sequence,{radius,placement,key:planetKey}=this.planetState;
  this.pending=null;this.resource=resource;this.landResult=onLandSolidAngle;
  delete this.canvas.dataset.previewResource;
  this.draw();
  if(!this.worker){onLandSolidAngle?.(null);return;}
  const geoOnly=!resource;
  this.status.textContent=disabled?'Generation is off for this selection.':geoOnly?'Updating map footprint…':'Building preview…';
  this.timer=setTimeout(()=>{
   if(sequence!==this.sequence)return;
   this.pending={sequence,id:resource?.id??null,generation,radius,placement,planetKey,
    disabled,needLand:geoOnly&&Boolean(onLandSolidAngle)};
   this.flush();
  },150);
 }
 flush(){
  if(this.pending&&!this.active&&this.worker){
   this.active=true;
   this.worker.postMessage({...this.pending,needBase:this.pending.planetKey!==this.baseKey});
   this.pending=null;
  }
 }
 draw(field,color,rivers=[]){
  const ctx=this.canvas.getContext('2d'),{width,height}=this.canvas;
  if(!this.base){ctx.clearRect(0,0,width,height);return;}
  const pixels=new Uint8ClampedArray(this.base);
  if(field){
   const rgb=[1,3,5].map(offset=>parseInt(color.slice(offset,offset+2),16));
   for(let i=0;i<field.length;i++){
    const k=i*4,gray=.26*pixels[k]+.57*pixels[k+1]+.17*pixels[k+2];
    const mix=field[i]===0?0:Math.min(.94,.22+1.45*field[i]/255);
    for(let c=0;c<3;c++)pixels[k+c]=gray*(1-mix)+rgb[c]*mix;
   }
  }
  ctx.putImageData(new ImageData(pixels,width,height),0,0);
  if(!field||!rivers.length)return;
  ctx.strokeStyle=color;ctx.lineWidth=1.25;
  for(const [al,ap,bl,bp,value] of rivers){
   ctx.globalAlpha=Math.min(1,.38+value*1.2);
   for(const offset of [-width,0,width]){
    ctx.beginPath();
    ctx.moveTo((al+180)*width/360+offset,(90-ap)*height/180);
    ctx.lineTo((bl+180)*width/360+offset,(90-bp)*height/180);
    ctx.stroke();
   }
  }
  ctx.globalAlpha=1;
 }
 close(){
  ++this.sequence;
  clearTimeout(this.timer);
  this.worker?.terminate();
  this.worker=null;this.pending=null;this.active=false;this.base=null;this.baseKey=null;this.landResult=null;
  delete this.canvas.dataset.previewResource;
  delete this.canvas.dataset.previewPlanet;
 }
}
