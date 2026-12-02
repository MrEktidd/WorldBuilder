// Local tangent-space camera. All positions are in planet radii.
import {clamp} from './geo.js';

export const MIN_TERRAIN_RANGE=.0012,MAX_RELIEF=.0115;
export const TERRAIN_START_RANGE=.036;
const FULL_TERRAIN_RANGE=.018,rad=Math.PI/180;
const HEIGHT_POWER=1.65,SOURCE_WEIGHT=.55,BASE_WEIGHT=.85,MAX_RIDGE=.15;
export const terrainHeightGLSL=`
const float MAX_RELIEF=${MAX_RELIEF};
float baseHeight(float broad,float source){return ${BASE_WEIGHT}*mix(broad,source,${SOURCE_WEIGHT});}
float reliefHeight(float level){return MAX_RELIEF*pow(clamp(level,0.,1.),${HEIGHT_POWER});}
`;

export function terrainBlend(range){
 const t=clamp((TERRAIN_START_RANGE-range)/(TERRAIN_START_RANGE-FULL_TERRAIN_RANGE),0,1);
 return t*t*(3-2*t);
}

export function terrainFrame(view,tilt=0,bearing=0,targetHeight=0,groundCeiling=()=>MAX_RELIEF){
 const sy=Math.sin(view.yaw),cy=Math.cos(view.yaw),sp=Math.sin(view.pitch),cp=Math.cos(view.pitch);
 const center=[sy*cp,sp,cy*cp],east=[cy,0,-sy],north=[-sy*sp,cp,-cy*sp];
 const t=clamp(tilt,0,68)*rad,b=bearing*rad,s=Math.sin(t),c=Math.cos(t),sb=Math.sin(b),cb=Math.cos(b);
 const forward=[sb*s,cb*s,-c],right=[cb,-sb,0],up=[sb*c,cb*c,s];
 const clearance=.00022;
 let range=Math.max(view.distance-1,MIN_TERRAIN_RANGE);
 const eyeAt=r=>[-forward[0]*r,-forward[1]*r,targetHeight+c*r];
 let eye=eyeAt(range);
 // Check the ground beneath the actual eye, which lies behind the focus when tilted.
 // The global ceiling bounds the fallback if the eye moves over rising terrain.
 for(let i=0;i<4;i++){
  const position=center.map((v,j)=>v*(1+eye[2])+east[j]*eye[0]+north[j]*eye[1]);
  const radius=Math.hypot(...position);
  const floor=groundCeiling(Math.atan2(position[0],position[2]),Math.asin(position[1]/radius));
  if(radius>=1+floor+clearance)break;
  range=i===3?(MAX_RELIEF+clearance-targetHeight)/c:range+(1+floor+clearance-radius)/c;
  eye=eyeAt(range);
 }
 const span=Math.min(.82,Math.max(.085,Math.sqrt(2*(range+MAX_RELIEF))*1.55));
 return {center,east,north,forward,right,up,eye,range,span,near:.000045,far:2};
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
 const horizontal=-dx*unitsPerPixel,vertical=dy*unitsPerPixel/(-camera.forward[2]);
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

export function estimateTarget(surface,fields,yaw,pitch,ceiling=false){
 const u=((yaw/(2*Math.PI)+.5)%1+1)%1,v=clamp(.5-pitch/Math.PI,0,.999999);
 const {width,height,data}=surface;
 const land=bilinear(u,v,width,height,i=>data[i*4+2]===1?1:0);
 const lake=fields.lakes?bilinear(u,v,fields.lakes.width,fields.lakes.height,i=>fields.lakes.data[i]/255):0;
 const e=fields.relief,w=fields.width,h=fields.height;
 const weight=bilinear(u,v,w,h,i=>e[i*4+3]/255),value=bilinear(u,v,w,h,i=>e[i*4]/255);
 const broad=weight>.008?value/weight:0;
 const source=land>.008?bilinear(u,v,width,height,i=>data[i*4+2]===1?clamp((data[i*4]-20)/80,0,1):0)/land:broad;
 const base=BASE_WEIGHT*(broad+(source-broad)*SOURCE_WEIGHT);
 const ground=base+(ceiling?MAX_RIDGE:0);
 const level=lake+(Math.max(lake,ground)-lake)*(ceiling?Number(land>0):land);
 return MAX_RELIEF*Math.pow(clamp(level,0,1),HEIGHT_POWER);
}
