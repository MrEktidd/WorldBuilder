import {project} from '../geo.js';

const D = Math.PI / 180;
const unit = ([lon,lat]) => [Math.sin(lon*D)*Math.cos(lat*D),Math.sin(lat*D),Math.cos(lon*D)*Math.cos(lat*D)];
const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const coordinates = ([x,y,z]) => [Math.atan2(x,z)/D,Math.atan2(y,Math.hypot(x,z))/D];

export function regionOutline(points, closed) {
 const result = [];
 for (let i=0; i<points.length-(closed?0:1); i++) {
  const a=unit(points[i]), b=unit(points[(i+1)%points.length]);
  const angle=Math.acos(Math.max(-1,Math.min(1,a.reduce((sum,v,k)=>sum+v*b[k],0))));
  const count=Math.max(1,Math.min(36,Math.ceil(angle/(.8*D))));
  for (let j=0;j<count;j++) {
   const t=j/count, sin=Math.sin(angle);
   const left=sin>1e-8?Math.sin((1-t)*angle)/sin:1-t;
   const right=sin>1e-8?Math.sin(t*angle)/sin:t;
   result.push(coordinates(a.map((v,k)=>v*left+b[k]*right)));
  }
 }
 if(points.length)result.push(closed?points[0]:points.at(-1));
 return result;
}

export function regionCenter(points) {
 return coordinates(points.map(unit).reduce((sum,v)=>sum.map((x,k)=>x+v[k]),[0,0,0]));
}

export function terrainProject(position, w, h, {camera,elevation}, clip=true) {
 const normal=unit(position);
 if(dot(normal,camera.center)<Math.cos(camera.span))return null;
 const radius=1+elevation(position[0]*D,position[1]*D);
 if(!Number.isFinite(radius))return null;
 const point=[dot(normal,camera.east)*radius,dot(normal,camera.north)*radius,dot(normal,camera.center)*radius];
 const eye=[camera.eye[0],camera.eye[1],1+camera.eye[2]];
 if(dot(eye,point)<radius*radius)return null;
 const relative=[point[0]-eye[0],point[1]-eye[1],point[2]-eye[2]];
 const depth=dot(relative,camera.forward);
 if(depth<=camera.near)return null;
 const scale=h/(.96*depth);
 const x=w/2+dot(relative,camera.right)*scale,y=h/2-dot(relative,camera.up)*scale;
 if(clip&&(x<-w||x>w*2||y<-h||y>h*2))return null;
 return {x,y};
}

export class MapOverlay {
 constructor(canvas) {
  this.canvas=canvas;
  this.ctx=canvas.getContext('2d');
  this.outlines=new WeakMap();
  this.hits=[];
  this.regions=[];
 }

 draw(places, articlePins, draft, view, visible, terrain, activeKey) {
  const {canvas,ctx}=this;
  this.hits=[];
  this.regions=[];
  const pins=[...articlePins];
  canvas.hidden=!visible||(!places.length&&!pins.length&&!draft?.length);
  if(canvas.hidden)return;
  const {clientWidth:w,clientHeight:h}=canvas;
  const dpr=Math.min(devicePixelRatio,2);
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
   canvas.width=Math.round(w*dpr);
   canvas.height=Math.round(h*dpr);
  }
  ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.clearRect(0,0,w,h);
  const onScreen = terrain?position=>terrainProject(position,w,h,terrain):([lon,lat])=>project(lon,lat,w,h,view);
  const trace = (outline, closed, color, key) => {
   const dots=outline.map(onScreen);
   ctx.beginPath();
   let previous=null, allVisible=true;
   for (const next of dots) {
    if(next) {
     if(previous)ctx.lineTo(next.x,next.y);
     else ctx.moveTo(next.x,next.y);
    } else allVisible=false;
    previous=next;
   }
   if(closed&&allVisible){
    ctx.closePath();ctx.fillStyle='#76dfc831';ctx.fill();
    this.regions.push({points:dots,key});
   }
   ctx.strokeStyle=color;
   ctx.lineWidth=2;
   ctx.stroke();
  };
  for (const place of places) {
   if(place.type!=='region')continue;
   if(!this.outlines.has(place))this.outlines.set(place,regionOutline(place.points,true));
   trace(this.outlines.get(place),true,'#87decb','region:'+place.id);
  }
  for (const place of [...places,...pins]) {
   const p=onScreen(place.position);
   if(!p||p.x<0||p.x>w||p.y<0||p.y>h)continue;
   const article=place.type==='article';
   const key=article?place.id:place.type+':'+place.id;
   const active=key===activeKey;
   this.hits.push({...p,key});
   ctx.beginPath();
   if(article)ctx.roundRect(p.x-4,p.y-5,8,10,2);
   else ctx.arc(p.x,p.y,active?6:4.5,0,Math.PI*2);
   ctx.fillStyle=active?'#fff0bb':article?'#ead4a6':'#9ae8d6';
   ctx.fill();
   ctx.strokeStyle='#071918';
   ctx.lineWidth=2;
   ctx.stroke();
   ctx.font='600 12px system-ui';
   ctx.lineWidth=3;
   ctx.strokeText(place.name,p.x+9,p.y+4,160);
   ctx.fillStyle='#edf9f6';
   ctx.fillText(place.name,p.x+9,p.y+4,160);
  }
  if(draft?.length){
   trace(regionOutline(draft,false),false,'#f5cf8e');
   for(const position of draft){
    const p=onScreen(position);
    if(!p)continue;
    ctx.beginPath();
    ctx.arc(p.x,p.y,4,0,Math.PI*2);
    ctx.fillStyle='#f5cf8e';
    ctx.fill();
   }
  }
 }

 hit(x,y) {
  let nearest=null, distance=12;
  for(const point of this.hits){
   const next=Math.hypot(x-point.x,y-point.y);
   if(next<distance){nearest=point.key;distance=next;}
  }
  if(nearest)return nearest;
  for(const {points,key} of this.regions){
   let inside=false;
   for(let i=0,j=points.length-1;i<points.length;j=i++){
    const a=points[i],b=points[j];
    if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)inside=!inside;
   }
   if(inside)return key;
  }
  return null;
 }
}
