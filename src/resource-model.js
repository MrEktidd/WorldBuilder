import {sample,toUV} from './geo.js';
export const GOODS_VERSION=1, W=512,H=256;
export const RESOURCES=[
 ['coal','Coal','#ed8c37','basin'],['copper','Copper','#d77b43','belt'],['iron','Iron','#d05a53','shield'],
 ['gold','Gold','#f5cf52','belt'],['silver','Silver','#cbd8eb','belt'],['tin','Tin','#91a4bc','granite'],
 ['salt','Salt','#f1e5b4','salt'],['diamonds','Diamonds','#71c9ff','shield'],['emeralds','Emeralds','#48ce92','granite'],
 ['platinum','Platinum','#b5a0ec','shield'],['gemstones','Gemstones','#d975d5','granite'],['oil','Oil','#a87856','basin'],
 ['limestone','Limestone','#bdb8a6','basin'],['clay','Clay','#c69c79','clay'],['timber','Timber','#65bd75','forest'],['fish','Fish','#4caad9','water']
].map(([id,name,color,province])=>({id,name,color,province}));
export function importGoods(j,position){
 const p=j.pack,defs=p.goods??j.settings?.options?.map?.goods??j.settings?.options?.goods;
 if(!Array.isArray(defs)&&!p.cells.some(c=>Object.hasOwn(c,'good')))return null;
 const goods=(Array.isArray(defs)?defs:[]).filter(g=>g?.i!=null&&String(g.i)!=='0');
 const known=new Set(goods.map(g=>String(g.i))),deposits=[];
 for(const [index,c] of p.cells.entries()){
  const id=c.good;if(id==null||String(id)==='0'||id==='')continue;
  if(!known.has(String(id))){goods.push({i:id,name:'Unknown good '+id});known.add(String(id));}
  if(!Array.isArray(c.p)||c.p.length!==2||!c.p.every(Number.isFinite))continue;
  const point=position(c.p);if(!point.every(Number.isFinite))continue;
  deposits.push({cellId:c.i??index,goodId:id,position:point});
 }
 return {version:GOODS_VERSION,goods,deposits};
}
function rng(seed){let h=2166136261;for(const c of String(seed))h=Math.imul(h^c.charCodeAt(0),16777619);
 return ()=>{h=(h+0x6D2B79F5)|0;let t=Math.imul(h^h>>>15,1|h);t^=t+Math.imul(t^t>>>7,61|t);return ((t^t>>>14)>>>0)/4294967296;};}
const rad=Math.PI/180,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function vector(lon,lat){const p=lat*rad,l=lon*rad,c=Math.cos(p);return [Math.sin(l)*c,Math.sin(p),Math.cos(l)*c];}
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
function suitability(c,p){
 if(p==='water')return c.type===1?0:c.type===2?.8:c.height>=10?.9:.15;
 if(c.type!==1||c.biome===11)return 0;
 const h=clamp((c.height-20)/65,0,1);
 switch(p){case 'belt':return .16+.84*Math.sqrt(h);case 'granite':return .25+.75*h;
 case 'shield':return .55+.3*h;case 'basin':return .18+.82*(1-h);
 case 'salt':return [1,2,12].includes(c.biome)?1:.12*(1-h);
 case 'clay':return c.river||c.biome===12?1:.25*(1-h);
 case 'forest':return [5,6,7,8,9].includes(c.biome)?1:0;default:return 0;}
}
export function generateField(surface,resource,width=W,height=H){
 const seed=surface.planet?.seed||surface.planet?.id||surface.name||'world';
 const random=rng(seed+'|province-v1|'+resource.province),regions=[];
 for(let i=0;i<12;i++){
  let best=null;
  for(let attempt=0;attempt<90;attempt++){
   const lon=random()*360-180,lat=Math.asin(random()*2-1)/rad;
   const score=suitability(sample(surface,lon,lat),resource.province)*random();
   if(score&&(!best||score>best.score))best={lon,lat,score};
  }
  if(!best)continue;
  const {lon,lat}=best,l=lon*rad,p=lat*rad,a=random()*Math.PI;
  const e=[Math.cos(l),0,-Math.sin(l)],n=[-Math.sin(l)*Math.sin(p),Math.cos(p),-Math.cos(l)*Math.sin(p)];
  const axis=e.map((v,k)=>v*Math.cos(a)+n[k]*Math.sin(a)),cross=e.map((v,k)=>-v*Math.sin(a)+n[k]*Math.cos(a));
  const wide=(7+random()*13)*rad;
  regions.push({center:vector(lon,lat),axis,cross,wide,narrow:wide*(.28+random()*.38),strength:.65+random()*.35});
 }
 const variation=rng(seed+'|resource-v1|'+resource.id),phase=variation()*6.28,weights=regions.map(()=>.62+variation()*.38);
 const data=new Uint8Array(width*height);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const lon=(x+.5)*360/width-180,lat=90-(y+.5)*180/height;
  const weight=suitability(sample(surface,lon,lat),resource.province);if(!weight)continue;
  const v=vector(lon,lat);let value=0;
  for(let i=0;i<regions.length;i++){
   const r=regions[i],f=dot(v,r.center);if(f<.72)continue;
   const a=Math.atan2(dot(v,r.axis),f)/r.wide,b=Math.atan2(dot(v,r.cross),f)/r.narrow,d=a*a+b*b;
   if(d<3.6)value=Math.max(value,Math.max(0,(Math.exp(-2.1*d)-.025)/.975)*r.strength*weights[i]);
  }
  const detail=.86+.14*Math.sin(v[0]*31+v[1]*17+phase)*Math.sin(v[2]*29-v[1]*14+phase);
  data[y*width+x]=Math.round(255*clamp(value*detail*(.45+.55*weight),0,1));
 }
 return data;
}
export function fieldAt(field,lon,lat,width=W,height=H){const [u,v]=toUV(lon,lat);return field[Math.min(height-1,Math.floor(v*height))*width+Math.min(width-1,Math.floor(u*width))]/255;}
export function compositeFields(entries,width=W,height=H){
 const out=new Uint8Array(width*height*4),colors=entries.map(({resource,field})=>({field,rgb:[1,3,5].map(i=>parseInt(resource.color.slice(i,i+2),16))}));
 for(let i=0;i<width*height;i++){
  let sum=0,r=0,g=0,b=0,peak=0;for(const c of colors){const v=c.field[i]/255;if(!v)continue;sum+=v;peak=Math.max(peak,v);r+=c.rgb[0]*v;g+=c.rgb[1]*v;b+=c.rgb[2]*v;}
  if(sum){const o=i*4;out[o]=r/sum;out[o+1]=g/sum;out[o+2]=b/sum;out[o+3]=Math.round(255*Math.min(.92,Math.pow(peak,.68)*1.14));}
 }return out;
}
