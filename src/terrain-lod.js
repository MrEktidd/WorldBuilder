// Nested tangent-space clipmap rings. The outer edge uses every second vertex, matching the next ring's inner edge exactly.
export function ringGrid(n,core=false){
 if(!Number.isInteger(n)||n<8||n>252||n%4)throw Error("Invalid ring resolution");
 const stride=n+1,v=new Float32Array(stride*stride*2),out=[];
 for(let y=0;y<=n;y++)for(let x=0;x<=n;x++){const i=(y*stride+x)*2;v[i]=2*x/n-1;v[i+1]=2*y/n-1;}
 const index=(x,y)=>{if((y===0||y===n)&&x%2)x--;if((x===0||x===n)&&y%2)y--;return y*stride+x;};
 const tri=(a,b,c)=>{if(a!==b&&b!==c&&c!==a)out.push(a,b,c);};
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  if(!core&&x>=n/4&&x<3*n/4&&y>=n/4&&y<3*n/4)continue;
  const a=index(x,y),b=index(x+1,y),c=index(x,y+1),d=index(x+1,y+1);
  tri(a,b,c);tri(b,d,c);
 }
 return {vertices:v,indices:Uint16Array.from(out)};
}
export function lodPlan(span,range,quality,radiusM=6371000){
 const n=quality==="performance"?40:quality==="high"?80:64;
 const coreTarget=Math.max(range*2.5,40/radiusM);
 let core=span,count=1;
 while(core*.5>=coreTarget&&count<14){core*=.5;count++;}
 const levels=Array.from({length:count},(_,i)=>({span:core*2**i,core:i===0}));
 return {n,levels,coreSpan:core,spacingM:2*core/n*radiusM};
}
export function worldSeed(value){let h=2166136261;for(const c of String(value??"world"))h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;}
export function minimumRange(radiusM){return Math.max(.000006,150/radiusM);}
export function localGain(range){const t=Math.max(0,Math.min(1,(.0035-range)/.0023));return t*t*(3-2*t);}
