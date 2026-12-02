// Local tangent-space camera. All positions are in planet radii; geography is unchanged.
export const MIN_TERRAIN_RANGE=.0012,MAX_TERRAIN_RANGE=.10,MAX_RELIEF=.00115;
const rad=Math.PI/180,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function terrainFrame(view,tilt=0,bearing=0,targetHeight=0){
 const sy=Math.sin(view.yaw),cy=Math.cos(view.yaw),sp=Math.sin(view.pitch),cp=Math.cos(view.pitch);
 const center=[sy*cp,sp,cy*cp],east=[cy,0,-sy],north=[-sy*sp,cp,-cy*sp];
 const t=clamp(tilt,0,68)*rad,b=bearing*rad,s=Math.sin(t),c=Math.cos(t),sb=Math.sin(b),cb=Math.cos(b);
 const range=Math.max(clamp(view.distance-1,MIN_TERRAIN_RANGE,MAX_TERRAIN_RANGE),(MAX_RELIEF+.00022-targetHeight)/c);
 const forward=[sb*s,cb*s,-c],right=[cb,-sb,0],up=[sb*c,cb*c,s];
 const eye=[-forward[0]*range,-forward[1]*range,targetHeight-forward[2]*range];
 // Curved patch covers the visible horizon; denser samples near the focus.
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
export function terrainPan(view,dx,dy,bearing=0){
 const a=bearing*rad,range=Math.max(MIN_TERRAIN_RANGE,view.distance-1),scale=.0032*range;
 const x=dx*Math.cos(a)+dy*Math.sin(a),y=-dx*Math.sin(a)+dy*Math.cos(a);
 view.yaw-=x*scale/Math.max(.12,Math.cos(view.pitch));view.pitch=clamp(view.pitch+y*scale,-1.53,1.53);
}
function bilinear(u,v,w,h,read){const x=u*w-.5,y=v*h-.5,ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy;let out=0;for(let j=0;j<2;j++)for(let i=0;i<2;i++){const xx=((ix+i)%w+w)%w,yy=clamp(iy+j,0,h-1);out+=read(yy*w+xx)*(i?fx:1-fx)*(j?fy:1-fy);}return out;}
export function estimateTarget(surface,fields,yaw,pitch){
 const u=((yaw/(2*Math.PI)+.5)%1+1)%1,v=clamp(.5-pitch/Math.PI,0,.999999);
 const land=bilinear(u,v,surface.width,surface.height,i=>surface.data[i*4+2]===1?1:0);
 const lake=fields.lakes?bilinear(u,v,fields.lakes.width,fields.lakes.height,i=>fields.lakes.data[i]/255):0;
 const e=fields.relief,w=fields.width,h=fields.height;
 const weight=bilinear(u,v,w,h,i=>e[i*4+3]/255),value=bilinear(u,v,w,h,i=>e[i*4]/255);
 const broad=weight>.008?value/weight:0;
 const level=lake+(Math.max(lake,broad)-lake)*land;
 return MAX_RELIEF*Math.pow(clamp(level,0,1),1.15);
}
