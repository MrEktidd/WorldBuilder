import {fragment} from './shader.js';
import {terrainHeightGLSL} from './terrain-camera.js';
// Reuse the exact atlas material and river functions rather than diverging into a second geography.
const common=fragment.slice(0,fragment.lastIndexOf('void main(){'));
if(!common.includes('Ground groundAt')||!common.includes('RiverSample sampleRiver'))throw Error('Atlas shader interface changed');
const cameraGLSL=`
uniform vec3 terrainCenter,terrainEast,terrainNorth,camForward,camRight,camUp,camEye;
uniform float patchSpan,nearClip,farClip,meshAspect;
uniform sampler2D lakeLevels;
uniform highp sampler2DArray photographs;
uniform int photoMask;
${terrainHeightGLSL}
vec3 fromLocal(vec3 p){return terrainCenter*p.z+terrainEast*p.x+terrainNorth*p.y;}
vec2 sourceLandHeight(vec2 t){
 vec2 q=t*vec2(textureSize(surface,0))-.5;
 ivec2 i=ivec2(floor(q));vec2 f=fract(q),sum=vec2(0.);
 for(int y=0;y<2;y++)for(int x=0;x<2;x++){
  vec4 cell=cellAt(i+ivec2(x,y));
  float w=(x==0?1.-f.x:f.x)*(y==0?1.-f.y:f.y)*float(abs(cell.b-1.)<.5);
  sum+=vec2(w,clamp((cell.r-20.)/80.,0.,1.)*w);
 }
 return sum;
}
float displacement(vec3 p,vec2 t){
 float source=shoreDistance(t);vec2 q=naturalShoreUV(p,t,.000018,source);
 float waterHeight=reliefHeight(textureLod(lakeLevels,q,0.).r);
 float shore=shoreUnits(q);
 if(shore<=0.)return waterHeight;
 vec2 data=sourceLandHeight(t);
 float land=all(equal(t,q))?data.x:landAt(q);
 float inland=smoothstep(0.,2.8,shore)*smoothstep(.45,.95,land);
 if(inland<=0.)return waterHeight;
 vec4 e=textureLod(visualHeight,t,0.);
 float broad=e.a>.008?e.r/e.a:0.;
 float base=baseHeight(broad,data.x>.008?data.y/data.x:broad);
 float rugged=smoothstep(.15,.67,base);
 float h=base+shapeAt(p,.000035,rugged).height;
 // Both sides of a lake edge share the same datum.
 return mix(waterHeight,max(waterHeight,reliefHeight(h)),inland);
}
`;
export const meshVertex=common.replace('out vec4 frag;','')+cameraGLSL+`
in vec2 meshXY;
out vec3 vPosition;
out vec3 vNormal;
vec3 positionAt(vec2 q){vec3 unit=normalize(fromLocal(vec3(q,1.)));float h=displacement(unit,uv(unit));float r=(1.+h)*inversesqrt(1.+dot(q,q));return vec3(q*r,r-1.);}
void main(){
 // Nonuniform nested sampling without seams or per-navigation mesh allocation.
 vec2 q=sign(meshXY)*pow(abs(meshXY),vec2(2.35))*patchSpan;
 vPosition=positionAt(q);
 // Smooth continuous normals keep the mesh from looking triangulated.
 float stepSize=.000095;
 vec3 dx=positionAt(q+vec2(stepSize,0.))-vPosition;
 vec3 dy=positionAt(q+vec2(0.,stepSize))-vPosition;
 vNormal=normalize(cross(dx,dy));
 vec3 rel=vPosition-camEye;
 float z=dot(rel,camForward);
 gl_Position=vec4(dot(rel,camRight)/(.48*meshAspect),dot(rel,camUp)/.48,
 ((farClip+nearClip)/(farClip-nearClip))*z-2.*farClip*nearClip/(farClip-nearClip),z);
}
`;
const photographicGLSL=`
float photoSample(vec3 p,float layer,float freq,float fp){
 vec3 weights=pow(abs(p),vec3(5.));weights/=max(.001,weights.x+weights.y+weights.z);
 vec3 q=p*freq;float lod=clamp(log2(max(1.,fp*freq*512.)),0.,9.);
 return textureLod(photographs,vec3(q.yz,layer),lod).r*weights.x+
 textureLod(photographs,vec3(q.xz,layer),lod).r*weights.y+
 textureLod(photographs,vec3(q.xy,layer),lod).r*weights.z;
}
float materialPhoto(vec3 p,Ground g,float slope,float fp){
 float close=1.-smoothstep(.000035,.00019,fp);
 if(photoMask==0||close<.001)return 1.;
 float rock=clamp(g.rugged*.65+slope*.6,0.,1.),dry=g.dry*(1.-rock);
 float grass=max(0.,1.-rock-dry);
 float a=(photoMask&1)!=0?photoSample(p,0.,730.,fp):.5;
 float b=(photoMask&2)!=0?photoSample(p,1.,580.,fp):.5;
 float c=(photoMask&4)!=0?photoSample(p,2.,850.,fp):.5;
 float sampleValue=a*grass+b*rock+c*dry;
 return 1.+(sampleValue-.5)*.52*close;
}
vec3 skyColor(vec3 direction){
 float h=max(0.,direction.z),glow=pow(max(0.,dot(direction,normalize(vec3(-.62,.45,.65)))),18.);
 return mix(vec3(.64,.76,.84),vec3(.13,.37,.61),pow(h,.55))+vec3(.14,.085,.035)*glow;
}
`;
export const meshFragment=common+cameraGLSL+photographicGLSL+`
in vec3 vPosition;
in vec3 vNormal;
void main(){
 vec3 unit=normalize(fromLocal(vec3(vPosition.xy,1.+vPosition.z)));
 vec2 t=uv(unit);float fp=max(length(dFdx(unit)),length(dFdy(unit)));
 float sourceShore=shoreDistance(t);vec2 coastUV=naturalShoreUV(unit,t,fp,sourceShore);
 Material mat=material(coastUV);
 float shore=shoreUnits(coastUV),coverage=smoothstep(.5-clamp(fwidth(mat.land),.012,.24),.5+clamp(fwidth(mat.land),.012,.24),mat.land);
 float lake=clamp(mat.lake/max(1.-mat.land,.0001),0.,1.);
 vec3 ray=normalize(vPosition-camEye),radial=normalize(vec3(vPosition.xy,1.+vPosition.z));
 vec3 normal=normalize(vNormal);
 if(dot(normal,radial)<0.)normal=-normal;
 normal=normalize(mix(radial,normal,smoothstep(.1,1.7,max(0.,shore))));
 vec3 light=normalize(vec3(-.62,.45,.65));
 float slope=1.-clamp(dot(normal,radial),0.,1.);
 vec3 land=mat.color;
 if(coverage>0.){
  Ground g=groundAt(unit,t,clamp((mat.height-20.)/80.,0.,1.),fp);
  land=g.color;
  // Photographic luminance is blended with the existing climate and relief, not pasted over it.
  land*=materialPhoto(unit,g,slope,fp);
  float diffuse=max(0.,dot(normal,light));
  float shade=sunlight==1?(.43+.74*diffuse):1.;
  // Retain subtle regional microrelief, with actual mesh normals providing the primary shading.
  float micro=clamp(1.-dot(g.slope,vec2(-.707,.707))*.0018,.90,1.10);
  land*=shade*mix(1.,micro,smoothstep(.15,2.,max(0.,shore)));
  float beach=(1.-smoothstep(.09,.75,max(0.,shore)))*(1.-smoothstep(.035,.18,g.height))*(1.-g.wet*.84);
  land=mix(land,mix(vec3(.50,.46,.34),vec3(.63,.54,.37),g.dry)*shade,beach*.28);
  if(rivers==1){RiverSample r=sampleRiver(t);if(r.valid>.5&&r.edge<.8)land=shadeRiver(land,unit,r,fp,g.rugged,g.wet);else if(r.valid<.5)land=mix(land,vec3(.10,.24,.26),mat.river*.30);}
 }
 vec3 water=waterAt(unit,max(0.,-shore),lake,fp);
 vec4 waves=band(unit,1709.,fp);
 vec3 waveNormal=normalize(radial+vec3((waves.r-.5)*.035,(waves.g-.5)*.035,0.));
 float fresnel=pow(1.-max(dot(waveNormal,-ray),0.),4.);
 if(atmosphere==1)water=mix(water,skyColor(reflect(ray,waveNormal)),fresnel*.67);
 if(sunlight==1){float spec=pow(max(0.,dot(reflect(-light,waveNormal),-ray)),120.);water+=vec3(.72,.65,.52)*spec*.24;}
 vec3 color=mix(water,land,coverage);
 if(grid==1){vec2 lines=abs(fract(vec2(t.x*24.,t.y*12.)+.5)-.5);float line=1.-smoothstep(.012,.033,min(lines.x,lines.y));color=mix(color,vec3(.70,.85,.85),line*.35);}
 float range=length(vPosition-camEye);
 float haze=1.-exp(-range*(11.+12.*(1.-smoothstep(0.,.0015,max(0.,vPosition.z)))));
 if(atmosphere==1)color=mix(color,skyColor(ray),clamp(haze,0.,.95));
 frag=vec4(clamp(color,0.,1.),1.);
}
`;
export const skyVertex=`#version 300 es
void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(p*2.-1.,0.,1.);}`;
export const skyFragment=`#version 300 es
precision highp float;
uniform vec2 resolution;
uniform vec3 camForward,camRight,camUp;
uniform int atmosphere;
out vec4 frag;
void main(){vec2 p=(2.*gl_FragCoord.xy-resolution)/resolution.y*.48;vec3 ray=normalize(camForward+camRight*p.x+camUp*p.y);float h=max(0.,ray.z),glow=pow(max(0.,dot(ray,normalize(vec3(-.62,.45,.65)))),18.);vec3 sky=mix(vec3(.64,.76,.84),vec3(.13,.37,.61),pow(h,.55))+vec3(.14,.085,.035)*glow;frag=vec4(atmosphere==1?sky:vec3(.018,.027,.046),1.);}`;
