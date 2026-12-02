import {fragment} from './shader.js';
import {terrainHeightGLSL} from './terrain-camera.js';
// Reuse the exact atlas material and river functions rather than diverging into a second geography.
const common=fragment.slice(0,fragment.lastIndexOf('void main(){'));
if(!common.includes('Ground groundAt')||!common.includes('RiverSample sampleRiver'))throw Error('Atlas shader interface changed');
const cameraGLSL=`
uniform vec3 terrainCenter,terrainEast,terrainNorth,camForward,camRight,camUp,camEye;
uniform float patchSpan,nearClip,farClip,meshAspect;
uniform sampler2D lakeLevels;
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
const skyGLSL=`
const vec3 sunDirection=vec3(-.6101,.4067,.5931);
vec3 skyColor(vec3 direction){
 float h=max(0.,direction.z);
 float sun=max(0.,dot(direction,normalize(sunDirection)));
 vec3 sky=mix(vec3(.70,.79,.84),vec3(.15,.38,.65),pow(h,.46));
 sky+=vec3(.22,.116,.038)*pow(sun,9.)+vec3(.26,.17,.079)*pow(sun,96.);
 return min(sky,1.);
}
`;
export const meshFragment=common+cameraGLSL+skyGLSL+`
in vec3 vPosition;
in vec3 vNormal;
void main(){
 vec3 unit=normalize(fromLocal(vec3(vPosition.xy,1.+vPosition.z)));
 vec2 t=uv(unit);
 vec3 dx=dFdx(unit),dy=dFdy(unit);
 float fp=max(length(dx),length(dy));
 float sourceShore=shoreDistance(t);vec2 coastUV=naturalShoreUV(unit,t,fp,sourceShore);
 Material mat=material(coastUV);
 float shore=shoreUnits(coastUV),coverage=smoothstep(.5-clamp(fwidth(mat.land),.012,.24),.5+clamp(fwidth(mat.land),.012,.24),mat.land);
 float lake=clamp(mat.lake/max(1.-mat.land,.0001),0.,1.);
 vec3 ray=normalize(vPosition-camEye),radial=normalize(vec3(vPosition.xy,1.+vPosition.z));
 vec3 normal=normalize(vNormal);
 if(dot(normal,radial)<0.)normal=-normal;
 normal=normalize(mix(radial,normal,smoothstep(.1,1.7,max(0.,shore))));
 vec3 light=normalize(sunDirection);
 float slope=1.-clamp(dot(normal,radial),0.,1.);
 vec3 land=mat.color;
 if(coverage>0.){
  Ground g=groundAt(unit,t,clamp((mat.height-20.)/80.,0.,1.),fp);
  float inland=smoothstep(.15,2.3,max(0.,shore));
  float diffuse=max(0.,dot(normal,light));
  float skyExposure=clamp(.63+.37*dot(normal,radial)-g.shelter*.48,.31,1.);
  vec3 shade=vec3(.43,.52,.68)*skyExposure+vec3(1.01,.89,.71)*diffuse*.83;
  float photo=materialDetail(unit,g,slope,dx,dy,fp);
  land=g.color*photo;
  float beach=(1.-smoothstep(.09,.98,max(0.,shore)))*(1.-smoothstep(.035,.19,g.height))*(1.-g.wet*.84);
  land=mix(land,mix(vec3(.50,.46,.34),vec3(.66,.54,.34),g.dry)*photo,beach*.39);
  if(rivers==1){RiverSample r=sampleRiver(t);if(r.valid>.5&&r.edge<.8)land=shadeRiver(land,unit,r,fp,g.rugged,g.wet);else if(r.valid<.5)land=mix(land,vec3(.10,.24,.26),mat.river*.30);}
  if(sunlight==1)land*=mix(vec3(.93,.97,1.02),shade,.62+.38*inland);
 }
 vec3 water=vec3(0.);
 if(coverage<1.){
  water=waterAt(unit,max(0.,-shore),lake,fp);
  vec3 wave=waterWave(unit,fp,lake);
  vec3 waveNormal=normalize(radial+vec3(dot(wave,terrainEast),dot(wave,terrainNorth),dot(wave,terrainCenter)));
  float reflectance=pow(1.-max(dot(waveNormal,-ray),0.),4.4);
  if(atmosphere==1)water=mix(water,skyColor(reflect(ray,waveNormal)),.05+reflectance*.62);
  if(sunlight==1){
   float glint=max(0.,dot(reflect(-light,waveNormal),-ray));
   water+=vec3(.53,.47,.34)*(pow(glint,26.)*.12+pow(glint,110.)*.47);
  }
 }
 vec3 color=mix(water,land,coverage);
 if(grid==1){vec2 lines=abs(fract(vec2(t.x*24.,t.y*12.)+.5)-.5);float line=1.-smoothstep(.012,.033,min(lines.x,lines.y));color=mix(color,vec3(.70,.85,.85),line*.35);}
 float range=length(vPosition-camEye);
 float altitude=max(0.,length(vec3(vPosition.xy,1.+vPosition.z))-1.);
 float haze=1.-exp(-range*(6.+13.*exp(-altitude*390.)));
 // Backlit mist brightens the distant horizon while nearby rock stays clear.
 vec3 aerial=mix(vec3(.47,.62,.74),skyColor(ray),.63);
 if(atmosphere==1)color=mix(color,aerial,clamp(haze,0.,.96));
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
${skyGLSL}
void main(){
 vec2 p=(2.*gl_FragCoord.xy-resolution)/resolution.y*.48;
 vec3 ray=normalize(camForward+camRight*p.x+camUp*p.y);
 frag=vec4(atmosphere==1?skyColor(ray):vec3(.018,.027,.046),1.);
}`;
