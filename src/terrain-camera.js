// Local tangent-space camera. All positions are in planet radii.
import {minimumRange} from './terrain-lod.js';
import {clamp} from './geo.js';

export const MIN_TERRAIN_RANGE=.0012,MAX_RELIEF=.013;
export const TERRAIN_START_RANGE=.036;
const FULL_TERRAIN_RANGE=.018,rad=Math.PI/180;
export const BASE_WEIGHT=.88,BROAD_WEIGHT=.65,MAX_CANOPY=.00011;
export const MOUNTAIN_START=.12,MOUNTAIN_END=.60;
export const HILL_GAIN=.048,ALPINE_GAIN=.208;
const HEIGHT_POWER=1.65;
const legacyProfile={relief:MAX_RELIEF,power:HEIGHT_POWER,physical:false,canopy:MAX_CANOPY,radiusM:6371000,seed:0};
export function profileHeight(level,p=legacyProfile){const x=clamp(level,0,1);return p.relief*(p.physical?(Math.pow((2+80*x)/82,p.power)-Math.pow(2/82,p.power))/(1-Math.pow(2/82,p.power)):Math.pow(x,p.power));}
const smoothstep=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
export const terrainHeightGLSL=`
uniform float reliefAmplitude,reliefPower,physicalRelief,canopyAmplitude;
float reliefHeight(float level){float x=clamp(level,0.,1.);float floorHeight=pow(2./82.,reliefPower);return reliefAmplitude*(physicalRelief>.5?(pow((2.+80.*x)/82.,reliefPower)-floorHeight)/(1.-floorHeight):pow(x,reliefPower));}
`;

export function terrainBlend(range){
 const t=clamp((TERRAIN_START_RANGE-range)/(TERRAIN_START_RANGE-FULL_TERRAIN_RANGE),0,1);
 return t*t*(3-2*t);
}

export function terrainFrame(view,tilt=0,bearing=0,targetHeight=0,groundCeiling=()=>MAX_RELIEF,profile=legacyProfile,local=false){
 const sy=Math.sin(view.yaw),cy=Math.cos(view.yaw),sp=Math.sin(view.pitch),cp=Math.cos(view.pitch);
 const center=[sy*cp,sp,cy*cp],east=[cy,0,-sy],north=[-sy*sp,cp,-cy*sp];
 const t=clamp(tilt,0,175)*rad,b=bearing*rad,s=Math.sin(t),c=Math.cos(t),sb=Math.sin(b),cb=Math.cos(b);
 const orbitTilt=Math.min(t,68*rad),orbitS=Math.sin(orbitTilt),orbitC=Math.cos(orbitTilt);
 const forward=[sb*s,cb*s,-c],right=[cb,-sb,0],up=[sb*c,cb*c,s];
 const radiusM=profile.radiusM??6371000;
 const clearance=local?Math.max(15/radiusM,(view.distance-1)*.045):.00022;
 let range=Math.max(view.distance-1,local?minimumRange(radiusM):MIN_TERRAIN_RANGE);
 const eyeAt=r=>[-sb*orbitS*r,-cb*orbitS*r,targetHeight+orbitC*r];
 let eye=eyeAt(range);
 // Check the ground beneath the actual eye, which lies behind the focus when tilted.
 // The global ceiling bounds the fallback if the eye moves over rising terrain.
 const attempts=local?6:4;
 for(let i=0;i<attempts;i++){
  const position=center.map((v,j)=>v*(1+eye[2])+east[j]*eye[0]+north[j]*eye[1]);
  const radius=Math.hypot(...position);
  const floor=groundCeiling(Math.atan2(position[0],position[2]),Math.asin(position[1]/radius));
  if(radius>=1+floor+clearance)break;
  range=i===attempts-1?Math.max(range,(profile.relief+profile.canopy+clearance+(local?350/radiusM:0)-targetHeight)/orbitC):range+(1+floor+clearance-radius)/orbitC;
  eye=eyeAt(range);
 }
 const span=Math.min(.82,Math.max(.085,Math.sqrt(2*(range+profile.relief))*1.55));
 return {center,east,north,forward,right,up,eye,range,span,near:local?Math.max(2e-7,Math.min(.000045,range*.025)):.000045,far:2,profile,local,targetHeight};
}

const dot=(v,w)=>v[0]*w[0]+v[1]*w[1]+v[2]*w[2];

// The patch has a geographic anchor. Camera motion changes only the view
// transform until the anchor is too far away or the requested zoom changes.
export function terrainPatch(camera,view,previous){
 const range=view.distance-1;
 const radius=previous?(camera.local?Math.max(range*.28,1e-6):Math.min(.12*previous.span,.012+previous.range*.68)):0;
 if(previous&&previous.local===camera.local&&range>=previous.zoom*.74&&range<=previous.zoom*1.36&&
    dot(camera.center,previous.center)>Math.cos(radius))return previous;
 const {center,east,north,span}=camera;
 return {center,east,north,span,range:camera.range,zoom:range,yaw:view.yaw,pitch:view.pitch,local:camera.local};
}
export function cameraInPatch(camera,patch){
 const local=(v,offset=0)=>{
  const world=camera.east.map((x,i)=>x*v[0]+camera.north[i]*v[1]+camera.center[i]*(v[2]+offset)-patch.center[i]*offset);
  return [dot(world,patch.east),dot(world,patch.north),dot(world,patch.center)];
 };
 return {...camera,...patch,eye:local(camera.eye,1),forward:local(camera.forward),right:local(camera.right),up:local(camera.up)};
}

export function meshGrid(resolution){
 if(!Number.isInteger(resolution)||resolution<2||resolution>254)throw Error('Invalid terrain grid');
 const n=resolution+1,vertices=new Float32Array(n*n*2),indices=new Uint16Array(resolution*resolution*6);
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=(y*n+x)*2;vertices[i]=x/resolution*2-1;vertices[i+1]=y/resolution*2-1;}
 let j=0;for(let y=0;y<resolution;y++)for(let x=0;x<resolution;x++){const i=y*n+x;indices.set([i,i+1,i+n,i+1,i+n+1,i+n],j);j+=6;}
 return {vertices,indices};
}

export function terrainPan(view,dx,dy,camera,height){
 // Translate the focus opposite the cursor on the ground plane. Screen-down
 // pulls the map toward the viewer, so the camera advances along its heading.
 const unitsPerPixel=.96*camera.range/height;
 const horizontal=-dx*unitsPerPixel,vertical=dy*unitsPerPixel/Math.max(.3746,-camera.forward[2]);
 const [east,north]=camera.right;
 const x=east*horizontal-north*vertical,y=north*horizontal+east*vertical;
 const point=camera.center.map((v,i)=>v+camera.east[i]*x+camera.north[i]*y);
 view.yaw=Math.atan2(point[0],point[2]);
 view.pitch=clamp(Math.atan2(point[1],Math.hypot(point[0],point[2])),-1.53,1.53);
}

function bilinear(u,v,w,h,read){
 const x=u*w-.5,y=v*h-.5,ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy;
 let out=0;
 for(let j=0;j<2;j++)for(let i=0;i<2;i++){
  const xx=((ix+i)%w+w)%w,yy=clamp(iy+j,0,h-1);
  out+=read(yy*w+xx)*(i?fx:1-fx)*(j?fy:1-fy);
 }
 return out;
}

export function estimateTarget(surface,fields,yaw,pitch,ceiling=false,detail=null,profile=legacyProfile){
 const u=((yaw/(2*Math.PI)+.5)%1+1)%1,v=clamp(.5-pitch/Math.PI,0,.999999);
 const {width,height,data}=surface;
 const land=bilinear(u,v,width,height,i=>data[i*4+2]===1?1:0);
 const lake=fields.lakes?bilinear(u,v,fields.lakes.width,fields.lakes.height,i=>fields.lakes.data[i]/255):0;
 const e=fields.relief,w=fields.width,h=fields.height;
 const weight=(x,y)=>bilinear(x,y,w,h,i=>e[i*4+3]);
 const weighted=(x,y)=>bilinear(x,y,w,h,i=>e[i*4]);
 const fine=weighted(u,v)/Math.max(1,weight(u,v));
 let broad=0,coverage=0,peak=0;
 for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++){
  const uu=u+x*1.12/w,vv=v+y*1.12/h;
  const scale=(x===0?2:1)*(y===0?2:1);
  broad+=scale*weighted(uu,vv);
  coverage+=scale*weight(uu,vv);
 }
 if(ceiling&&land>0){
  // Linear sampling of the two nearest mip levels cannot exceed the
  // maximum source height in their footprint.
  const ix=Math.floor(u*w-.5),iy=Math.floor(v*h-.5);
  for(let y=iy-3;y<=iy+4;y++)for(let x=ix-3;x<=ix+4;x++){
   const i=(clamp(y,0,h-1)*w+((x%w+w)%w))*4;
   if(e[i+3]>2)peak=Math.max(peak,e[i]/e[i+3]);
  }
 }
 const base=BASE_WEIGHT*(fine*(1-BROAD_WEIGHT)+(ceiling?Math.max(peak,broad/Math.max(1,coverage)):broad/Math.max(1,coverage))*BROAD_WEIGHT);
 const direction=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
 const [alpine,hills]=detail?.sample(direction)??[0,0];
 const mountain=smoothstep(MOUNTAIN_START,MOUNTAIN_END,base);
 const subcell=HILL_GAIN*hills*(1-mountain)+ALPINE_GAIN*alpine*mountain;
 const allowance=ceiling?.012+.028*mountain:0;
 const level=lake+(Math.max(lake,base+subcell+allowance)-lake)*(ceiling?Number(land>0):land);
 const extra=ceiling&&land>0?profile.canopy:0;
 return Math.min(profile.relief+profile.canopy,profileHeight(level,profile)+extra);
}
