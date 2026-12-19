import {ResourceFilterGroups} from './resource-filter-groups.js';
import {CLASSIC_RESOURCES,RESOURCES,visibleResources,W,H,fieldAt,compositeFields,strongestFields} from './resource-model.js?v=0.1.77-r4';
import {project,sample,wrap} from './geo.js';
import {occurrenceSampler} from './resources/ecology.js';
import {waterways} from './resources/waterways.js';
import {ResourcePainter} from './resource-painter.js?v=0.1.78-r3';
import {rulesFor,changedResourceFields,sameResourceRules} from './resource-rules.js?v=0.1.77-r2';
import {ResourceRulesDialog} from './resource-rules-dialog.js?v=0.1.77-r3';
const $=id=>document.getElementById(id);
const fishColor=RESOURCES.find(resource=>resource.id==='fish').color;
const freshwater=RESOURCES.filter(resource=>resource.components?.habitat?.medium==='fresh');
const fishRGB=[1,3,5].map(offset=>parseInt(fishColor.slice(offset,offset+2),16)/255);
export class ResourceView {
 constructor(gl,program,change,saveEdits,activateBrush){
  this.gl=gl;this.change=change;this.texture=gl.createTexture();this.fields=new Map();this.selected=new Set(['copper']);this.imported=new Set();
  this.pending=new Set();this.failed=new Set();
  this.fishUniform=gl.getUniformLocation(program,'fishAtlas');
  this.fishRichnessUniform=gl.getUniformLocation(program,'fishRichness');
  this.canvas=$('resource-overlay');this.ctx=this.canvas.getContext('2d');this.generated=$('resource-generated');
  this.painter=new ResourcePainter(gl,()=>{this.paintControls();change();},paint=>saveEdits({paint}));
  this.activateBrush=activateBrush;
  this.saveEdits=saveEdits;
  this.rules=new ResourceRulesDialog(CLASSIC_RESOURCES,(generation,target,clearPaint)=>this.regenerate(generation,target,clearPaint));
  $('resource-rules-open').onclick=()=>{
   if(this.surface)this.rules.open(this.generation,
    this.painter.resource?.id??this.selected.values().next().value,this.painter.strokes.length>0);
  };
  this.compositeMode='strongest';
  const modes=[...$('resource-display').querySelectorAll('button')];
  for(const button of modes)button.onclick=()=>{
   if(this.compositeMode===button.dataset.resourceDisplay)return;
   this.compositeMode=button.dataset.resourceDisplay;
   for(const mode of modes)mode.setAttribute('aria-pressed',String(mode===button));
   $('resource-display-note').textContent=this.compositeMode==='blend'?
    'Overlapping colors blend together. Inspect the globe for individual resources.':
    'Each spot takes the color of its strongest selected resource. Inspect the globe for other layers underneath.';
   this.refresh();
  };
  this.groups=new ResourceFilterGroups($('resource-filters'),this.selected);
  this.generated.onchange=()=>this.refresh();this.naturalFilters();
  $('resource-clear').onclick=()=>{this.stopPainting();this.selected.clear();this.selectionChanged();};
  $('resource-undo-paint').onclick=()=>this.painter.undo();
 }
 filters(container,records,selection,change,brushes=false){
  container.replaceChildren(...records.map(r=>{
   const label=document.createElement('label');label.className='resource-filter';
   const input=document.createElement('input');input.type='checkbox';input.checked=selection.has(r.id);
   input.onchange=()=>{
    if(input.checked)selection.add(r.id);
    else {
     selection.delete(r.id);
     if(brushes&&this.painter.resource?.id===r.id)this.stopPainting();
    }
    change();
   };
   const dot=document.createElement('span');dot.className='resource-dot';dot.style.backgroundColor=r.color;
   const name=document.createElement('span');name.textContent=r.name;label.append(input,dot,name);
   if(!brushes)return label;
   const row=document.createElement('div');
   row.className='resource-filter-row';
   const brush=document.createElement('button');
   brush.type='button';brush.className='resource-brush';
   brush.dataset.resource=r.id;
   brush.setAttribute('aria-label','Paint '+r.name);
   brush.setAttribute('aria-pressed',String(this.painter.resource?.id===r.id));
   brush.title='Paint '+r.name;
   brush.innerHTML='<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m14 6 4-4 4 4-10 10-4-4zM8 12c-3 0-4 2-4 4s-1 3-2 4c5 1 9-1 10-4"/></svg>';
   brush.onclick=()=>{
    if(this.painter.resource?.id===r.id){this.stopPainting();return;}
    if(!this.activateBrush())return;
    this.selected.add(r.id);
    input.checked=true;
    this.painter.select(r);
    document.querySelector('.app').classList.remove('sidebar-open');
    this.selectionChanged();
   };
   row.append(label,brush);
   return row;
  }));
 }
 selectableResources(){
  const generated=visibleResources(this.generation);
  const painted=new Set(this.painter.strokes.map(stroke=>stroke.resource));
  if(!painted.size)return generated;
  const ids=new Set(generated.map(resource=>resource.id));
  return [...generated,...RESOURCES.filter(resource=>painted.has(resource.id)&&!ids.has(resource.id))];
 }
 naturalFilters(){
  this.groups.render(this.selectableResources(),(body,records)=>{
   this.filters(body,records,this.selected,()=>this.selectionChanged(),true);
  },(records,enabled)=>{
   for(const {id} of records){
    if(enabled)this.selected.add(id);
    else this.selected.delete(id);
   }
   if(!enabled&&this.painter.resource&&!this.selected.has(this.painter.resource.id))this.stopPainting();
   this.selectionChanged();
  });
 }
 selectionChanged(){
  this.groups.sync();
  for(const id of this.failed)if(!this.selected.has(id))this.failed.delete(id);
  this.refresh();
 }
 paintControls(){
  const {resource,strokes,stroke}=this.painter;
  const state=[resource?.id,Boolean(strokes.length),Boolean(stroke)].join(',');
  if(this.paintState===state)return;
  this.paintState=state;
  $('globe').classList.toggle('resource-painting',Boolean(resource));
  $('resource-paint-mode').hidden=!resource;
  $('resource-paint-name').textContent=resource?.name??'';
  $('resource-undo-paint').hidden=!strokes.length;
  $('resource-undo-paint').disabled=Boolean(stroke);
  for(const button of $('resource-filters').querySelectorAll('.resource-brush')){
   button.setAttribute('aria-pressed',String(button.dataset.resource===resource?.id));
  }
 }
 stopPainting(){
  this.painter.stop();
  this.paintControls();
  this.change();
 }
 clearWorld(){
  this.rules.clear();
  this.worker?.terminate();
  this.worker=null;
  this.pending.clear();this.failed.clear();this.fields.clear();
  this.surface=null;this.coast=null;this.generation=null;this.ecologySurface=null;this.ecologySource=null;this.riverMarks=null;
  this.goods=[];this.imported.clear();this.byId?.clear();
  this.painter.setWorld([]);
  this.selected.clear();this.selected.add('copper');
  this.generated.checked=true;
  this.naturalFilters();
  this.setEnabled(false);
  const gl=this.gl;
  gl.activeTexture(gl.TEXTURE0+16);
  gl.bindTexture(gl.TEXTURE_2D,this.texture);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,1,2,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(8));
  gl.activeTexture(gl.TEXTURE0);
 }
 setSurface(surface,coast,edits){
  this.worker?.terminate();
  this.worker=null;
  this.pending.clear();this.failed.clear();this.coast=coast;
  this.surface=surface;this.ecologySource=null;this.ecologySurface=null;this.riverMarks=null;this.fields.clear();this.imported.clear();
  const deposits=surface.goods?.deposits??[],ids=new Set(deposits.map(d=>String(d.goodId)));
  this.goods=(surface.goods?.goods??[]).filter(g=>ids.has(String(g.i))).map(g=>({id:String(g.i),name:String(g.name??'Unknown good'),color:/^#[0-9a-f]{6}$/i.test(g.color)?g.color:'#ddd'}));
  this.byId=new Map(this.goods.map(g=>[g.id,g]));
  this.filters($('resource-imported-filters'),this.goods,this.imported,()=>this.change());
  $('resource-source').textContent=surface.goods?deposits.length.toLocaleString()+' original Azgaar deposit locations. Filter below.':'No imported goods data. Reimport Full JSON to recover it.';
  $('resource-imported').hidden=!this.goods.length;
  this.generation=edits.generation;
  this.fishRichness=rulesFor(this.generation,'fish').richness/100;
  this.painter.setWorld(edits.paint);
  this.naturalFilters();
  this.refresh();
 }
 setEcologyGeography(surface,radiusKm){
  if(!surface||this.ecologySource===surface&&this.ecologySurface?.planet?.radiusKm===radiusKm)return;
  this.ecologySource=surface;
  this.ecologySurface={...surface,planet:{...surface.planet,radiusKm}};
  this.riverMarks=null;
  if(!this.generation?.rules?.ecosystem)return;
  this.worker?.terminate();this.worker=null;this.pending.clear();this.failed.clear();
  for(const resource of RESOURCES)if(resource.kind==='wild')this.fields.delete(resource.id);
  this.refresh();
 }
 setEnabled(enabled){this.enabled=enabled;$('resource-controls').hidden=!enabled;this.canvas.hidden=!enabled;if(enabled){this.failed.clear();this.refresh();}else{this.rules.close();this.stopPainting();}}
 showResource(id,source){
  if(source==='imported'){
   this.imported.add(id);
   this.filters($('resource-imported-filters'),this.goods,this.imported,()=>this.change());
  }else{
   if(!this.selectableResources().some(resource=>resource.id===id))return;
   this.selected.add(id);
   if(source==='generated')this.generated.checked=true;
   this.naturalFilters();
  }
  this.refresh();
 }
 regenerate(generation,target,clearPaint){
  if(!this.surface)return false;
  const affected=changedResourceFields(RESOURCES,this.generation,generation);
  if(affected.some(({id})=>this.pending.has(id))){
   this.worker?.terminate();
   this.worker=null;
   this.pending.clear();
  }
  for(const {id} of affected)this.fields.delete(id);
  this.failed.clear();
  const changed=!sameResourceRules(this.generation,generation);
  const edits={};
  if(changed){
   const wasPainting=this.painter.resource;
   this.generation=generation;
   this.riverMarks=null;
   const visible=new Set(this.selectableResources().map(r=>r.id));
   for(const id of this.selected)if(!visible.has(id))this.selected.delete(id);
   if(wasPainting&&!visible.has(wasPainting.id))this.stopPainting();
   this.naturalFilters();
   this.fishRichness=rulesFor(generation,'fish').richness/100;
   edits.generation=generation;
  }
  if(clearPaint){
   this.painter.setWorld([]);
   edits.paint=[];
  }
  if(changed||clearPaint)this.saveEdits(edits);
  const visible=visibleResources(this.generation);
  const preview=target??affected.find(r=>visible.some(item=>item.id===r.id))?.id??'copper';
  if((!this.selected.size||affected.some(({id})=>id===target))&&!this.selected.has(preview)){
   this.selected.add(preview);
   this.naturalFilters();
  }
  this.generated.checked=true;
  this.refresh();
  return changed;
 }
 requestField(id){
  if(!this.worker){
   const worker=new Worker(new URL('./resource-worker.js?v=0.1.77-r4',import.meta.url),{type:'module'});
   this.worker=worker;
   worker.onmessage=({data})=>{
    if(this.worker!==worker)return;
    this.pending.delete(data.id);
    if(data.error)this.failed.add(data.id);
    else this.fields.set(data.id,data.field);
    // Read the latest selection before dispatching another expensive job.
    // For a bulk change, composite once the remaining selected batch is ready.
    if(!this.scheduleField(this.chosenResources()))this.refresh();
   };
   worker.onerror=()=>{
    if(this.worker!==worker)return;
    for(const resource of this.chosenResources())if(!this.fields.has(resource.id))this.failed.add(resource.id);
    this.pending.clear();
    worker.terminate();
    this.worker=null;
    this.refresh();
   };
   const {width,height,data,name,source,planet,temperature}=this.surface;
   worker.postMessage({surface:{width,height,data,name,source,planet,temperature},
    ecologyPlanet:this.ecologySurface?.planet,coast:this.coast});
  }
  this.pending.add(id);
  this.worker.postMessage({id,generation:this.generation});
 }
 chosenResources(){
  return this.enabled&&this.surface&&this.generated.checked?
   visibleResources(this.generation).filter(resource=>this.selected.has(resource.id)):[];
 }
 scheduleField(chosen){
  if(this.pending.size)return false;
  const next=chosen.find(({id})=>!this.fields.has(id)&&!this.failed.has(id));
  if(!next)return false;
  this.requestField(next.id);
  return true;
 }
 refresh(){
  if(this.enabled&&this.surface){
   const chosen=this.chosenResources();
   this.scheduleField(chosen);
   const land=[],water=[];
   for(const resource of chosen){
    if(this.fields.has(resource.id)){
     (resource.province==='water'?water:land).push({resource,field:this.fields.get(resource.id)});
    }
   }
   const status=$('resource-progress');
   const loading=chosen.some(({id})=>!this.fields.has(id)&&!this.failed.has(id));
   const failed=chosen.some(resource=>this.failed.has(resource.id));
   status.textContent=loading?'Building resource fields…':failed?'A resource field could not load. Toggle its filter to retry.':'';
   status.hidden=!status.textContent;
   const legend=$('resource-legend');
   legend.style.setProperty('--resource-key-color',chosen.length===1?chosen[0].color:chosen.length?'#d6d6d6':'#778897');
   const gl=this.gl;
   gl.activeTexture(gl.TEXTURE0+16);
   gl.bindTexture(gl.TEXTURE_2D,this.texture);
   if(land.length||water.length){
    const composite=this.compositeMode==='blend'?compositeFields:strongestFields;
    // Pack separate masks in one texture unit. Land and water are clipped by the globe's shoreline.
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,W,H*2,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    if(land.length)gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,composite(land));
    if(water.length)gl.texSubImage2D(gl.TEXTURE_2D,0,0,H,W,H,gl.RGBA,gl.UNSIGNED_BYTE,composite(water));
   }else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,1,2,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(8));
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.activeTexture(gl.TEXTURE0);
  }this.change();
 }
 bind(){
  const gl=this.gl;
  const fish=this.generated.checked&&this.selected.has('fish')&&this.fields.has('fish');
  gl.uniform3fv(this.fishUniform,fish?fishRGB:[0,0,0]);
  gl.uniform1f(this.fishRichnessUniform,this.fishRichness);
  gl.activeTexture(gl.TEXTURE0+16);gl.bindTexture(gl.TEXTURE_2D,this.texture);gl.activeTexture(gl.TEXTURE0);
 }
 details(p){
  if(!this.enabled||!p)return [];
  const paint=this.painter.valuesAt(p,this.selected);
  const details=RESOURCES.filter(r=>paint.get(r.id)>=.01)
   .map(r=>r.name+' paint: '+Math.round(paint.get(r.id)*100)+' / 100');
  if(!this.generated.checked)return details;
  const type=sample(this.surface,p.lon,p.lat).type;
  return details.concat(visibleResources(this.generation).filter(r=>this.selected.has(r.id)&&this.fields.has(r.id)).map(resource=>{
   if(resource.kind==='wild'){
    const at=occurrenceSampler(this.ecologySurface??this.surface,resource,this.generation);
    const habitat=at?.(p.lon,p.lat);
    return resource.name+' potential: '+(habitat?.current?Math.round(habitat.current*100)/100:0)+' '+resource.unit+' (generated)';
   }
   const fish=resource.id==='fish';
   const matchesTerrain=fish?type!==1:type===1;
   const field=matchesTerrain?fieldAt(this.fields.get(resource.id),p.lon,p.lat):0;
   const minimum=fish&&matchesTerrain?Math.min(1,(type===2?.20:.075)*this.fishRichness):0;
   return resource.name+' potential: '+Math.round(Math.max(minimum,field)*100)+' / 100 (synthetic)';
  }));
 }
 draw(view,visible){
  this.canvas.hidden=!visible;if(!visible)return;
  this.painter.draw(view,this.selected);
  const c=this.canvas,w=c.clientWidth,h=c.clientHeight,d=Math.min(2,devicePixelRatio||1),ctx=this.ctx;
  if(c.width!==Math.round(w*d)||c.height!==Math.round(h*d)){c.width=Math.round(w*d);c.height=Math.round(h*d);}
  ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,w,h);const occupied=new Set();
  for(const dep of this.surface?.goods?.deposits??[]){
   const id=String(dep.goodId);if(!this.imported.has(id))continue;
   const p=project(...dep.position,w,h,view);if(!p||p.x<0||p.y<0||p.x>w||p.y>h)continue;
   const key=Math.floor(p.x/7)+','+Math.floor(p.y/7)+','+id;if(occupied.has(key))continue;occupied.add(key);
   ctx.beginPath();ctx.arc(p.x,p.y,3.5,0,Math.PI*2);ctx.fillStyle=this.byId.get(id)?.color??'#ddd';ctx.fill();ctx.lineWidth=1.3;ctx.strokeStyle='#fff';ctx.stroke();
  }
  if(this.generated.checked&&this.ecologySurface){
   const eco=this.generation?.rules?.ecosystem;
   const fresh=eco?freshwater.filter(r=>this.selected.has(r.id)&&(eco.species?.[r.id]??1)===1):[];
   const key=fresh.map(r=>r.id).join(',');
   if(this.riverMarks?.key!==key){
    const marks=[];
    if(fresh.length){
     const prepared=fresh.map(resource=>[resource,occurrenceSampler(this.ecologySurface,resource,this.generation)]);
     const {segments}=waterways(this.ecologySurface);
     // Bound display samples for large maps; exact inspection still uses the river index.
     const stride=Math.max(1,Math.ceil(segments.length/8000));
     for(let i=0;i<segments.length;i+=stride){
      const segment=segments[i],lon=wrap((segment.a[0]+segment.b[0])/2),lat=(segment.a[1]+segment.b[1])/2;
      let best=null;
      for(const [resource,at] of prepared){
       const point=at?.(lon,lat,{river:segment});
       const intensity=point?.habitat==='river'?point.current/point.reference:0;
       if(intensity>(best?.intensity??0))best={color:resource.color,intensity};
      }
      if(best)marks.push({segment,...best});
     }
    }
    this.riverMarks={key,marks};
   }
   ctx.lineWidth=2;
   for(const {segment,color,intensity} of this.riverMarks.marks){
    const a=project(...segment.a,w,h,view),b=project(...segment.b,w,h,view);
    if(!a||!b||Math.max(a.x,b.x)<0||Math.min(a.x,b.x)>w||Math.max(a.y,b.y)<0||Math.min(a.y,b.y)>h)continue;
    ctx.strokeStyle=color;ctx.globalAlpha=Math.max(.28,Math.min(1,intensity));
    ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
   }
   ctx.globalAlpha=1;
  }
  this.painter.preview(ctx,w,h,view);
 }
}
