import {project,pick,sample} from './geo.js';
import {geoPoint,toGeographic,makeRiver,replaceRiver,exportRivers} from './river-model.js';
import {appendRiverSegments} from './river-geometry.js';
const $=id=>document.getElementById(id);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function segmentHit(p,a,b){const dx=b.x-a.x,dy=b.y-a.y,t=clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/Math.max(1e-12,dx*dx+dy*dy),0,1);return {distance:Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy),t};}
export class RiverEditor{
 constructor({canvas,view,getSurface,getPlacement=()=>null,apply,notify,onToggle}){
  Object.assign(this,{canvas,view,getSurface,getPlacement,apply,notify,onToggle});this.overlay=$('river-overlay');this.ctx=this.overlay.getContext('2d');this.active=false;this.busy=false;this.draft=null;this.mode='select';this.node=-1;this.history=[];this.future=[];
  $('edit-rivers').onclick=()=>this.toggle();$('river-close').onclick=()=>this.toggle();
  $('river-new').onclick=()=>{if(this.discard()){this.draft=makeRiver('wb-'+crypto.randomUUID(),[],{name:'New river',discharge:150});this.original=null;this.mode='draw';this.node=-1;this.refresh();}};
  $('river-select').onclick=()=>{if(this.discard()){this.clear();this.refresh();}};
  $('river-insert').onclick=()=>{this.mode=this.mode==='insert'?'select':'insert';this.refresh();};
  $('river-extend').onclick=()=>{this.mode=this.mode==='draw'?'select':'draw';this.refresh();};
  $('river-remove-node').onclick=()=>{if(this.draft&&this.node>=0&&this.draft.nodes.length>2){this.draft.nodes.splice(this.node,1);this.node=-1;this.refresh();}};
  $('river-name').oninput=e=>{if(this.draft)this.draft.name=e.target.value.slice(0,120);this.updateActions();};
  $('river-width').oninput=e=>{if(this.draft)this.draft.widthScale=Number(e.target.value);$('river-width-value').textContent=Number(e.target.value).toFixed(2)+'×';this.updateActions();this.draw();};
  $('river-apply').onclick=()=>this.save(false);$('river-delete').onclick=()=>{if(this.original&&confirm('Delete this entire river? You can undo after applying.'))this.save(true);};
  $('river-cancel').onclick=()=>{this.clear();this.refresh();};
  $('river-undo').onclick=()=>this.replay(false);$('river-redo').onclick=()=>this.replay(true);
  $('river-export').onclick=()=>this.export();
  $('river-search').oninput=()=>this.search();$('river-results').onchange=e=>{const r=this.model().find(x=>x.id===e.target.value);if(r&&this.discard()){this.select(r);this.focus(r);}};
  $('river-focus').onclick=()=>{if(this.draft?.nodes.length)this.focus(this.draft);};
 }
 model(){return this.getSurface()?.riverModel||[];}
 reset(){this.clear();this.history=[];this.future=[];this.refresh();}
 clear(){this.draft=null;this.original=null;this.node=-1;this.mode='select';this.drag=null;this.pointer=null;}
 changed(){return !!this.draft&&(!this.original||JSON.stringify(this.draft)!==JSON.stringify(this.original));}
 discard(){return !this.changed()||confirm('Discard unapplied river changes?');}
 toggle(){if(this.busy||$('edit-rivers').disabled)return;if(this.active){if(!this.discard())return;this.clear();this.active=false;}else{const s=this.getSurface();if(!s||s.width<4096){this.notify('Import a detailed world before editing rivers.');return;}if(!Array.isArray(s.riverModel)){this.notify('Import just the original Rivers GeoJSON once to unlock editing.');return;}this.active=true;this.search();}
 $('river-panel').hidden=!this.active;$('edit-rivers').classList.toggle('active',this.active);$('edit-rivers').setAttribute('aria-pressed',String(this.active));this.onToggle(this.active);this.refresh();}
 select(r){this.original=r;this.draft=structuredClone(r);this.node=-1;this.mode='select';this.refresh();}
 search(){const q=$('river-search').value.trim().toLowerCase(),matches=this.model().filter(r=>!q||r.name.toLowerCase().includes(q)||r.id.toLowerCase().includes(q)).slice(0,60);const el=$('river-results');el.replaceChildren(new Option(matches.length?'Select a matching river…':'No matches',''));for(const r of matches)el.append(new Option(r.name+' · '+r.id,r.id));}
 focus(r){const p=r.nodes[Math.floor(r.nodes.length/2)],[lon,lat]=toGeographic(p);this.view.yaw=lon*Math.PI/180;this.view.pitch=clamp(lat*Math.PI/180,-1.53,1.53);this.view.distance=Math.min(this.view.distance,1.035);this.onToggle(this.active);this.draw();}
 screen(p){const [lon,lat]=toGeographic(p);return project(lon,lat,this.canvas.clientWidth,this.canvas.clientHeight,this.view);}
 at(e){const rect=this.canvas.getBoundingClientRect();return {x:e.clientX-rect.left,y:e.clientY-rect.top};}
 geo(p){const g=pick(p.x,p.y,this.canvas.clientWidth,this.canvas.clientHeight,this.view);return g?geoPoint(g.lon,g.lat):null;}
 hitNode(p){let idx=-1,best=11;for(let i=0;i<(this.draft?.nodes.length||0);i++){const q=this.screen(this.draft.nodes[i]);if(q){const d=Math.hypot(p.x-q.x,p.y-q.y);if(d<best){best=d;idx=i;}}}return idx;}
 hitRiver(p,records){
  let best=14,result=null;
  // Broad phase allows for the maximum smoothing displacement, then hit-test
  // exactly the rendered curve. Projection may extend outside the viewport.
  const margin=14+this.canvas.clientHeight/(.96*Math.max(.0012,this.view.distance-1))*(2*Math.PI/4096)*.5;
  for(const r of records){let a=null,candidate=false;for(const n of r.nodes){const b=this.screen(n);if(a&&b&&segmentHit(p,a,b).distance<margin){candidate=true;break;}a=b;}if(!candidate)continue;
   const s=[],indices=[];appendRiverSegments(s,r.nodes,{...r.properties,widthScale:r.widthScale,stages:r.stages},indices);
   for(let i=0;i<s.length;i+=6){const a=this.screen([s[i],s[i+1]]),b=this.screen([s[i+2],s[i+3]]);if(!a||!b)continue;const hit=segmentHit(p,a,b);if(hit.distance<best){best=hit.distance;result={r,index:indices[i/6],hit};}}
  }return result;}
 down(e){if(!this.active||e.button!==0||this.busy||e.altKey)return false;const p=this.at(e),node=this.hitNode(p);if(node<0&&this.mode==='select')return false;this.pointer={start:p};if(node>=0){this.node=node;this.drag={index:node,original:[...this.draft.nodes[node]]};this.updateActions();this.draw();}return true;}
 move(e){if(!this.active||!this.pointer)return false;if(this.drag){const p=this.geo(this.at(e));if(p){this.draft.nodes[this.drag.index]=p;this.draw();}}return true;}
 up(e){if(!this.active||!this.pointer)return false;const p=this.at(e),moved=Math.hypot(p.x-this.pointer.start.x,p.y-this.pointer.start.y)>5;this.pointer=null;
  if(this.drag){this.drag=null;this.refresh();return true;}if(moved)return true;
  if(this.draft&&(this.mode==='draw'||this.mode==='insert')){const g=this.geo(p);if(!g)return true;if(this.mode==='draw'){this.draft.nodes.push(g);this.node=this.draft.nodes.length-1;}else{const h=this.hitRiver(p,[this.draft]);if(!h){this.notify('Click near the selected river segment to insert a node.');return true;}this.draft.nodes.splice(h.index,0,g);this.node=h.index;this.mode='select';}this.refresh();return true;}
  return this.click(e);}
 click(e){
  if(!this.active||this.busy)return false;
  const p=this.at(e),guides=this.model(),routed=this.getSurface()?.routedRivers;
  const hit=(routed&&this.hitRiver(p,routed))||this.hitRiver(p,guides);
  if(hit&&this.discard())this.select(guides.find(r=>r.id===hit.r.id)??hit.r);
  return true;
 }
 cancelPointer(){if(this.drag&&this.draft)this.draft.nodes[this.drag.index]=this.drag.original;this.pointer=null;this.drag=null;this.refresh();}
 updateActions(){const d=this.draft,b=this.busy,changed=this.changed();$('river-apply').disabled=b||!changed||d.nodes.length<2;$('river-delete').disabled=b||!this.original;$('river-remove-node').disabled=b||!d||d.nodes.length<=2||this.node<0;$('river-undo').disabled=b||changed||!this.history.length;$('river-redo').disabled=b||changed||!this.future.length;for(const id of ['river-new','river-select','river-export','river-close','river-search','river-results','river-name','river-width','river-focus','river-insert','river-extend','river-cancel'])$(id).disabled=b;}
 refresh(){if(!this.active){this.overlay.hidden=true;return;}this.overlay.hidden=false;$('river-detail').hidden=!this.draft;const d=this.draft;$('river-state').textContent=this.busy?'Rebuilding river layer…':this.mode==='draw'?'Click to add downstream nodes.':this.mode==='insert'?'Click a segment to insert a node.':d?'Drag a node, or select another river.':'Click a river to select it.';if(d){$('river-name').value=d.name;$('river-width').value=d.widthScale;$('river-width-value').textContent=d.widthScale.toFixed(2)+'×';$('river-node-count').textContent=d.nodes.length+' nodes';$('river-insert').classList.toggle('selected',this.mode==='insert');$('river-extend').classList.toggle('selected',this.mode==='draw');const heights=d.nodes.map(p=>{const [lon,lat]=toGeographic(p);return sample(this.getSurface(),lon,lat);});let rises=0;for(let i=1;i<heights.length;i++)if(heights[i].type===1&&heights[i-1].type===1&&heights[i].height-heights[i-1].height>3)rises++;const selected=heights[this.node];$('river-diagnostics').textContent=(selected?'Node elevation '+selected.height+'/100. ':'')+(rises?rises+' uphill segment(s) in source elevation. ':'No large uphill node steps. ')+'These are guide nodes. Applying changes reroutes the channel against the terrain.';}
 this.updateActions();this.draw();}
 draw(){if(!this.active)return;const w=this.canvas.clientWidth,h=this.canvas.clientHeight,dpr=Math.min(devicePixelRatio||1,2);if(this.overlay.width!==Math.round(w*dpr)||this.overlay.height!==Math.round(h*dpr)){this.overlay.width=Math.round(w*dpr);this.overlay.height=Math.round(h*dpr);}const c=this.ctx;c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,w,h);if(!this.draft)return;
 const segments=[];appendRiverSegments(segments,this.draft.nodes,{...this.draft.properties,widthScale:this.draft.widthScale});c.lineCap='round';
 // Width preview in screen pixels, with a minimum legible editing stroke.
 const pxPerUnit=h/(.96*Math.max(.0012,this.view.distance-1))*(2*Math.PI/4096);
 for(let i=0;i<segments.length;i+=6){const a=this.screen([segments[i],segments[i+1]]),b=this.screen([segments[i+2],segments[i+3]]);if(!a||!b)continue;c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);const thickness=clamp((segments[i+4]+segments[i+5])*pxPerUnit,2,36);c.strokeStyle='#052c37';c.lineWidth=thickness+3;c.stroke();c.strokeStyle='#8ce9df';c.lineWidth=thickness;c.stroke();}
 for(let i=0;i<this.draft.nodes.length;i++){const p=this.screen(this.draft.nodes[i]);if(!p||p.x< -10||p.y< -10||p.x>w+10||p.y>h+10)continue;c.beginPath();c.arc(p.x,p.y,i===this.node?6:4,0,Math.PI*2);c.fillStyle=i===this.node?'#ffffff':i===0?'#f5c980':i===this.draft.nodes.length-1?'#9fbaff':'#83d9c8';c.fill();c.strokeStyle='#12222b';c.lineWidth=1.5;c.stroke();}}
 async save(remove){if(this.busy||!this.draft)return;const before=this.model();try{const next=replaceRiver(before,this.draft,remove);this.busy=true;this.refresh();await this.apply(next);this.history.push(before);if(this.history.length>15)this.history.shift();this.future=[];this.clear();this.search();this.notify(remove?'River deleted. Use Undo to restore.':'River changes applied. Check the status bar for local save status.');}catch(e){this.notify(e.message);}finally{this.busy=false;this.refresh();}}
 async replay(redo){if(this.busy||this.changed())return;const from=redo?this.future:this.history,to=redo?this.history:this.future;if(!from.length)return;const before=this.model();this.busy=true;this.refresh();try{await this.apply(from.at(-1));from.pop();to.push(before);this.clear();this.search();}catch(e){this.notify(e.message);}finally{this.busy=false;this.refresh();}}
 export(){const guides=exportRivers(this.model()),placement=this.getPlacement();if(placement)guides.worldbuilderPlacement=placement;const blob=new Blob([JSON.stringify(guides)],{type:'application/geo+json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='WorldBuilder-rivers.geojson';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
}
