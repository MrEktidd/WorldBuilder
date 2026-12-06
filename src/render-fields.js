// Small, continuous render fields. Original categorical data is never modified.
import {PALETTE} from './terrain-material.js';
import {buildCoastField} from './coast-field.js';
// Forest density, aridity, wetness, permanent ice; weighted by land coverage.
export const BIOME_MATERIALS=[[.15,.15,.10,0],[.01,1,.01,0],[.02,.85,.03,.05],[.23,.46,.10,0],[.12,.16,.12,0],[.66,.08,.19,0],[.77,.05,.16,0],[.97,.01,.23,0],[.91,.02,.23,0],[.73,.04,.12,.05],[.06,.09,.20,.18],[0,0,.02,1],[.24,.02,.96,0]];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
// Separable binomial blur; longitude wraps, latitude clamps.
function blur(a,w,h,channels,passes){let b=new Float32Array(a.length),c=new Float32Array(a.length);for(let p=0;p<passes;p++){for(let y=0;y<h;y++)for(let x=0;x<w;x++)for(let k=0;k<channels;k++){const i=(y*w+x)*channels+k;b[i]=(a[(y*w+(x+w-1)%w)*channels+k]+2*a[i]+a[(y*w+(x+1)%w)*channels+k])*.25;}for(let y=0;y<h;y++)for(let x=0;x<w;x++)for(let k=0;k<channels;k++){const i=(y*w+x)*channels+k;c[i]=(b[(Math.max(0,y-1)*w+x)*channels+k]+2*b[i]+b[(Math.min(h-1,y+1)*w+x)*channels+k])*.25;}[a,c]=[c,a];}return a;}

export function buildOceanShelfField(source){
 const {width:sourceWidth,height:sourceHeight,data:cells}=source;
 // Filter the coarse shelf signal. Tall land and lake bottoms must not
 // contribute to the shallows of neighboring oceans.
 const width=Math.min(sourceWidth,128),height=Math.min(sourceHeight,64);
 const samples=new Float32Array(width*height*2);
 const dx=sourceWidth/width,dy=sourceHeight/height;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const left=Math.floor(x*dx),right=Math.floor((x+1)*dx);
  const top=Math.floor(y*dy),bottom=Math.floor((y+1)*dy);
  const index=(y*width+x)*2;
  let sum=0,count=0;
  for(let row=top;row<bottom;row++)for(let col=left;col<right;col++){
   const offset=(row*sourceWidth+col)*4;
   if(cells[offset+2]!==0)continue;
   sum+=clamp((cells[offset]-6)/13,0,1);
   count++;
  }
  const area=(right-left)*(bottom-top);
  samples[index]=sum/area;
  samples[index+1]=count/area;
 }
 const filtered=blur(samples,width,height,2,5);
 const data=new Float32Array(width*height);
 for(let i=0;i<data.length;i++){
  const weight=filtered[i*2+1];
  if(weight>0)data[i]=filtered[i*2]/weight;
 }
 return {width,height,data};
}

function temperatureField(source,w,h){
 const {temperature,width,height}=source;
 if(temperature?.length!==width*height)return {width:1,height:1,data:new Uint8Array(2)};
 const out=new Float32Array(w*h*2);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const x0=Math.floor(x*width/w),x1=Math.floor((x+1)*width/w);
  const y0=Math.floor(y*height/h),y1=Math.floor((y+1)*height/h);
  const n=(x1-x0)*(y1-y0),i=(y*w+x)*2;
  let sum=0,count=0;
  for(let yy=y0;yy<y1;yy++)for(let xx=x0;xx<x1;xx++){
   const temp=temperature[yy*width+xx];
   sum+=temp;
   count+=Number(temp>0);
  }
  out[i]=sum/n;
  out[i+1]=count*255/n;
 }
 const smooth=blur(out,w,h,2,1);
 return {width:w,height:h,data:Uint8Array.from(smooth,Math.round)};
}
export function buildRenderFields(s){const {width:sw,height:sh,data}=s;if(!Number.isInteger(sw)||!Number.isInteger(sh)||sw<1||sh<1||data.length!==sw*sh*4)throw Error('Invalid terrain');const w=Math.min(sw,1024),h=Math.min(sh,512),n=w*h;let sums=new Float32Array(n*5),materials=new Float32Array(n*4);const sx=sw/w,sy=sh/h;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){let j=(y*w+x)*5;const y0=Math.floor(y*sy),y1=Math.floor((y+1)*sy),x0=Math.floor(x*sx),x1=Math.floor((x+1)*sx),count=(x1-x0)*(y1-y0);for(let yy=y0;yy<y1;yy++)for(let xx=x0;xx<x1;xx++){let i=(yy*sw+xx)*4;if(data[i+2]!==1)continue;const p=PALETTE[data[i+1]]||PALETTE[0];sums[j]+=p[0]/255;sums[j+1]+=p[1]/255;sums[j+2]+=p[2]/255;sums[j+3]+=clamp((data[i]-20)/80,0,1);sums[j+4]++;const m=BIOME_MATERIALS[data[i+1]]||BIOME_MATERIALS[0];for(let k=0;k<4;k++)materials[(y*w+x)*4+k]+=m[k];}for(let k=0;k<5;k++)sums[j+k]/=count;for(let k=0;k<4;k++)materials[(y*w+x)*4+k]/=count;}
 const a=blur(sums.slice(),w,h,5,3),b=blur(sums,w,h,5,1),color=new Uint8Array(n*4),relief=new Uint8Array(n*4),climate=new Uint8Array(n*4);const mm=blur(materials,w,h,4,3);for(let i=0;i<climate.length;i++)climate[i]=Math.round(clamp(mm[i],0,1)*255);
 const H=(x,y,fallback)=>{let i=(clamp(y,0,h-1)*w+(x+w)%w)*5;return b[i+4]>.01?b[i+3]/b[i+4]:fallback};
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const j=(y*w+x)*5,i=(y*w+x)*4,weight=b[j+4],height=H(x,y,0);for(let k=0;k<3;k++)color[i+k]=Math.round(clamp(a[j+k],0,1)*255);color[i+3]=Math.round(a[j+4]*255);const cos=Math.max(.08,Math.sin(Math.PI*(y+.5)/h));const dx=(H(x+1,y,height)-H(x-1,y,height))*w/(4*Math.PI*cos),dy=(H(x,y-1,height)-H(x,y+1,height))*h/(2*Math.PI);relief[i]=Math.round(height*weight*255);relief[i+1]=Math.round((.5+clamp(dx/32,-.5,.5))*255);relief[i+2]=Math.round((.5+clamp(dy/32,-.5,.5))*255);relief[i+3]=Math.round(weight*255);}
 const coast=buildCoastField(s);return {width:w,height:h,color,relief,climate,coast,temperature:temperatureField(s,w,h)};}
export function buildNoiseVolume(size=64){const data=new Uint8Array(size**3*4);let x=0x5eeda11;for(let i=0;i<data.length;i++){x^=x<<13;x^=x>>>17;x^=x<<5;data[i]=x>>>24;}return {size,data};}
