import {project,sample} from './geo.js';
import {routeLength,polygonArea,arcPoints,elevationM} from './planet-model.js';
export class MeasurementTool{
 constructor({canvas,view,planet,surface,notify,onToggle}){Object.assign(this,{canvas,view,planet,surface,notify,onToggle});this.points=[];this.active=false;this.overlay=document.getElementById('measure-overlay');this.mode=document.getElementById('measure-mode');this.result=document.getElementById('measure-result');
 document.getElementById('measure-open').onclick=()=>this.toggle(!this.active);
 document.getElementById('measure-close').onclick=()=>this.toggle(false);
 document.getElementById('measure-clear').onclick=()=>{this.points=[];this.draw();};
 document.getElementById('measure-undo').onclick=()=>{this.points.pop();this.draw();};
 this.mode.onchange=()=>this.draw();
 }
 toggle(active){if(active&&!this.onToggle(true))return;this.active=active;this.points=[];this.overlay.hidden=!active;document.getElementById('measure-panel').hidden=!active;document.getElementById('measure-open').setAttribute('aria-pressed',String(active));if(!active)this.onToggle(false);this.draw();}
 add(p){if(!this.active||!p)return false;this.points.push(p);this.draw();return true;}
 draw(){if(!this.active)return;const w=this.canvas.clientWidth,h=this.canvas.clientHeight;if(!w||!h)return;const dpr=Math.min(devicePixelRatio||1,2),c=this.overlay;if(c.width!==Math.round(w*dpr)||c.height!==Math.round(h*dpr)){c.width=Math.round(w*dpr);c.height=Math.round(h*dpr);}const ctx=c.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);ctx.strokeStyle='#f3ce83';ctx.fillStyle='#f3ce83';ctx.lineWidth=2;ctx.setLineDash([5,4]);
 const closed=this.mode.value==='area'&&this.points.length>=3,p=closed?[...this.points,this.points[0]]:this.points;for(let i=1;i<p.length;i++){ctx.beginPath();let pen=false;for(const a of arcPoints(p[i-1],p[i])){const q=project(a.lon,a.lat,w,h,this.view);if(!q){pen=false;continue;}if(pen)ctx.lineTo(q.x,q.y);else ctx.moveTo(q.x,q.y);pen=true;}ctx.stroke();}
 ctx.setLineDash([]);for(let i=0;i<this.points.length;i++){const a=this.points[i],q=project(a.lon,a.lat,w,h,this.view);if(!q)continue;ctx.beginPath();ctx.arc(q.x,q.y,4,0,Math.PI*2);ctx.fill();ctx.font='12px sans-serif';ctx.fillText(String(i+1),q.x+7,q.y-7);}
 const planet=this.planet,r=planet.radius;const parts=[this.points.length+' points',planet.length(routeLength(p,r))+(closed?' perimeter':' route')];if(closed)parts.push(planet.area(polygonArea(this.points,r))+' (smaller enclosed area)');
 if(this.points.length>=2){const s=this.surface(),a=this.points[0],b=this.points.at(-1),c1=sample(s,a.lon,a.lat),c2=sample(s,b.lon,b.lat);const e1=c1.type===1?elevationM(c1.height,planet.meta):null,e2=c2.type===1?elevationM(c2.height,planet.meta):null;if(e1!==null&&e2!==null)parts.push('Elevation change: '+planet.length((e2-e1)/1000));}
 this.result.textContent=parts.join(' · ');
 }
}
