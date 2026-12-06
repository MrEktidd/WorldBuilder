import {RESOURCES,W,H,generateField,fieldAt,compositeFields} from './resource-model.js?v=0.1.72';
import {project} from './geo.js';
const $=id=>document.getElementById(id);
export class ResourceView {
 constructor(gl,change){
  this.gl=gl;this.change=change;this.texture=gl.createTexture();this.fields=new Map();this.selected=new Set(['copper']);this.imported=new Set();
  this.canvas=$('resource-overlay');this.ctx=this.canvas.getContext('2d');this.generated=$('resource-generated');
  this.generated.onchange=()=>this.refresh();this.naturalFilters();
  $('resource-clear').onclick=()=>{this.selected.clear();this.naturalFilters();this.refresh();};
 }
 filters(container,records,selection,change){
  container.replaceChildren(...records.map(r=>{
   const label=document.createElement('label');label.className='resource-filter';
   const input=document.createElement('input');input.type='checkbox';input.checked=selection.has(r.id);
   input.onchange=()=>{if(input.checked)selection.add(r.id);else selection.delete(r.id);change();};
   const dot=document.createElement('span');dot.className='resource-dot';dot.style.backgroundColor=r.color;
   const name=document.createElement('span');name.textContent=r.name;label.append(input,dot,name);return label;
  }));
 }
 naturalFilters(){this.filters($('resource-filters'),RESOURCES,this.selected,()=>this.refresh());}
 setSurface(surface){
  this.surface=surface;this.fields.clear();this.imported.clear();
  const deposits=surface.goods?.deposits??[],ids=new Set(deposits.map(d=>String(d.goodId)));
  this.goods=(surface.goods?.goods??[]).filter(g=>ids.has(String(g.i))).map(g=>({id:String(g.i),name:String(g.name??'Unknown good'),color:/^#[0-9a-f]{6}$/i.test(g.color)?g.color:'#ddd'}));
  this.byId=new Map(this.goods.map(g=>[g.id,g]));
  for(const g of this.goods)if(this.selected.has(g.name.toLowerCase()))this.imported.add(g.id);
  this.filters($('resource-imported-filters'),this.goods,this.imported,()=>this.change());
  $('resource-source').textContent=surface.goods?deposits.length.toLocaleString()+' original Azgaar deposit locations. Filter below.':'No imported goods data. Reimport Full JSON to recover it.';
  $('resource-imported').hidden=!this.goods.length;this.refresh();
 }
 setEnabled(enabled){this.enabled=enabled;$('resource-controls').hidden=!enabled;this.canvas.hidden=!enabled;if(enabled)this.refresh();else this.change();}
 refresh(){
  if(this.enabled&&this.surface){
   const entries=[];
   if(this.generated.checked)for(const resource of RESOURCES){
    if(!this.selected.has(resource.id))continue;
    if(!this.fields.has(resource.id))this.fields.set(resource.id,generateField(this.surface,resource));
    entries.push({resource,field:this.fields.get(resource.id)});
   }
   const gl=this.gl;this.bind();
   // bind() restores the active unit; select it again for texture upload.
   gl.activeTexture(gl.TEXTURE0+16);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,W,H,0,gl.RGBA,gl.UNSIGNED_BYTE,compositeFields(entries));
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.activeTexture(gl.TEXTURE0);
  }this.change();
 }
 bind(){const gl=this.gl;gl.activeTexture(gl.TEXTURE0+16);gl.bindTexture(gl.TEXTURE_2D,this.texture);gl.activeTexture(gl.TEXTURE0);}
 details(p){if(!this.enabled||!this.generated.checked||!p)return [];return RESOURCES.filter(r=>this.selected.has(r.id)&&this.fields.has(r.id)).map(r=>r.name+' potential: '+Math.round(fieldAt(this.fields.get(r.id),p.lon,p.lat)*100)+' / 100 (synthetic)');}
 draw(view,visible){
  this.canvas.hidden=!visible;if(!visible)return;
  const c=this.canvas,w=c.clientWidth,h=c.clientHeight,d=Math.min(2,devicePixelRatio||1),ctx=this.ctx;
  if(c.width!==Math.round(w*d)||c.height!==Math.round(h*d)){c.width=Math.round(w*d);c.height=Math.round(h*d);}
  ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,w,h);const occupied=new Set();
  for(const dep of this.surface?.goods?.deposits??[]){
   const id=String(dep.goodId);if(!this.imported.has(id))continue;
   const p=project(...dep.position,w,h,view);if(!p||p.x<0||p.y<0||p.x>w||p.y>h)continue;
   const key=Math.floor(p.x/7)+','+Math.floor(p.y/7)+','+id;if(occupied.has(key))continue;occupied.add(key);
   ctx.beginPath();ctx.arc(p.x,p.y,3.5,0,Math.PI*2);ctx.fillStyle=this.byId.get(id)?.color??'#ddd';ctx.fill();ctx.lineWidth=1.3;ctx.strokeStyle='#fff';ctx.stroke();
  }
 }
}
