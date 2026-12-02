import {fragment} from './shader.js';
import {terrainHeightGLSL} from './terrain-camera.js';
import {terrainGLSL} from './terrain-shader.js';
import {cloudGLSL} from './environment-shader.js';
// Reuse the exact atlas material and river functions rather than diverging into a second geography.
const common=fragment.slice(0,fragment.lastIndexOf('void main(){'));
if(!common.includes('Ground groundAt')||!common.includes('RiverSample sampleRiver'))throw Error('Atlas shader interface changed');
const cameraGLSL=`
uniform vec3 terrainCenter,terrainEast,terrainNorth,camForward,camRight,camUp,camEye;
uniform float patchSpan,nearClip,farClip,meshAspect;
uniform sampler2D lakeLevels;
${terrainHeightGLSL}
vec3 fromLocal(vec3 p){return terrainCenter*p.z+terrainEast*p.x+terrainNorth*p.y;}
vec3 toLocal(vec3 p){return vec3(dot(p,terrainEast),dot(p,terrainNorth),dot(p,terrainCenter));}
vec4 cameraProject(vec3 p){
 vec3 relative=p-camEye;
 float z=dot(relative,camForward);
 return vec4(dot(relative,camRight)/(.48*meshAspect),dot(relative,camUp)/.48,
 ((farClip+nearClip)/(farClip-nearClip))*z-2.*farClip*nearClip/(farClip-nearClip),z);
}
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
 float cliff=landforms==1?smoothstep(.075,.31,base)*(1.-smoothstep(.18,.65,textureLod(lakeLevels,q,0.).r)):0.;
 inland=max(inland,smoothstep(0.,1.22,shore)*smoothstep(.45,.95,land)*cliff);
 return mix(waterHeight,max(waterHeight,reliefHeight(h)),inland);
}
`;
const vertexShared=common.replace('out vec4 frag;','')+cameraGLSL+`
vec3 positionAt(vec2 q){
 vec3 unit=normalize(fromLocal(vec3(q,1.)));
 float h=displacement(unit,uv(unit));
 float r=(1.+h)*inversesqrt(1.+dot(q,q));
 return vec3(q*r,r-1.);
}
`;
const meshPosition=`
layout(location=0) in vec2 meshXY;
vec2 patchCoordinate(){return sign(meshXY)*pow(abs(meshXY),vec2(2.35))*patchSpan;}
`;
export const meshVertex=vertexShared+meshPosition+`
out vec3 vPosition;
out vec3 vNormal;
out float vCloudShade;
void main(){
 vec2 q=patchCoordinate();
 vPosition=positionAt(q);
 float stepSize=.000095;
 vec3 dx=positionAt(q+vec2(stepSize,0.))-vPosition;
 vec3 dy=positionAt(q+vec2(0.,stepSize))-vPosition;
 vNormal=normalize(cross(dx,dy));
 vec3 worldPosition=fromLocal(vPosition+vec3(0.,0.,1.));
 vec3 worldLight=normalize(sunWorld);
 vCloudShade=clouds==1&&sunlight==1&&dot(terrainCenter,worldLight)>.05?
  cloudShade(worldPosition,worldLight,.00078,clock):1.;
 gl_Position=cameraProject(vPosition);
}
`;
export const shadowVertex=vertexShared+meshPosition+`
uniform mat3 shadowProjection;
void main(){gl_Position=vec4(shadowProjection*positionAt(patchCoordinate()),1.);}
`;
export const shadowFragment=`#version 300 es
precision highp float;
void main(){}`;

const shadowGLSL=`
uniform highp sampler2DShadow terrainShadow;
uniform mat3 shadowProjection;
uniform int shadowReady;
float solarVisibility(vec3 p,float diffuse){
 if(shadowReady==0)return 1.;
 vec3 view=shadowProjection*p*.5+.5;
 if(any(lessThan(view,vec3(.003)))||any(greaterThan(view,vec3(.997))))return 1.;
 float bias=.00009+.00018*(1.-diffuse);
 float visibility=texture(terrainShadow,vec3(view.xy,view.z-bias));
 vec2 edge=min(view.xy,1.-view.xy);
 return mix(1.,visibility,smoothstep(.007,.075,min(edge.x,edge.y)));
}
`;

const skyGLSL=`
vec3 skyColor(vec3 direction,vec3 light,float day){
 float horizon=pow(1.-clamp(direction.z,0.,1.),3.2);
 float sun=max(0.,dot(direction,light));
 float twilight=1.-smoothstep(.03,.37,abs(light.z));
 vec3 scatter=mix(vec3(.104,.316,.60),vec3(.66,.79,.864),horizon);
 scatter+=vec3(.30,.158,.058)*pow(sun,8.)+vec3(.36,.25,.13)*pow(sun,110.);
 scatter+=vec3(.24,.083,.026)*pow(sun,2.)*horizon*twilight;
 return mix(vec3(.013,.023,.062)+horizon*vec3(.052,.071,.105),min(scatter,1.),day);
}
float aerialAmount(float range,float altitude,float shelter){
 float valley=fog==1?23.*exp(-altitude*650.)*(.44+.56*shelter):0.;
 return min(.97,1.-exp(-range*(5.1+valley)));
}
vec3 aerialColor(vec3 ray,vec3 light,float day){
 return mix(vec3(.42,.58,.72)*mix(.14,1.,day),skyColor(ray,light,day),.64);
}
`;
export const meshFragment=common+cameraGLSL+skyGLSL+shadowGLSL+`
in vec3 vPosition;
in vec3 vNormal;
in float vCloudShade;
vec3 waterfallDetail(vec3 color,vec3 p,RiverSample river,vec3 normal,float fp,float time){
 vec3 east=normalize(vec3(p.z+1e-6,0.,-p.x)),north=cross(p,east);
 vec3 flow=east*river.direction.x-north*river.direction.y;
 float grade=max(0.,dot(normal,toLocal(flow)));
 float steep=smoothstep(.28,.65,grade);
 float aa=clamp(fp*650.,.001,.18);
 float stream=(1.-smoothstep(-aa,aa,river.edge-river.halfWidth*.40))
              *min(1.,river.halfWidth/max(aa,.001));
 float streak=band(p-flow*(time*.00021),9700.,fp).r;
 float spray=band(p+vec3(0.,time*.0001,0.),5400.,fp).g;
 return mix(color,mix(vec3(.24,.54,.62),vec3(.92,.97,.96),smoothstep(.18,.70,streak*.6+spray*.4)),steep*stream*.91);
}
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
 normal=normalize(mix(radial,normal,smoothstep(.08,landforms==1?.88:1.7,max(0.,shore))));
 float curvature=dot(dFdx(normal),normalize(dFdx(vPosition)+vec3(1e-9)))+
                dot(dFdy(normal),normalize(dFdy(vPosition)+vec3(1e-9)));
 float cavity=clamp(-curvature*3.5,0.,1.)*(1.-smoothstep(.00009,.0009,fp));
 vec3 light=normalize(toLocal(sunWorld));
 float day=sunlight==1?daylightAt(unit):1.;
 float localTime=waterMotion==1?clock:0.;
 vec3 worldPosition=fromLocal(vec3(vPosition.xy,1.+vPosition.z));
 float shadeCloud=vCloudShade;
 float shadow=solarVisibility(vPosition,clamp(dot(normal,light),0.,1.));
 float shelter=0.;
 float slope=1.-clamp(dot(normal,radial),0.,1.);
 vec3 land=mat.color;
 if(coverage>0.){
  Ground g=groundAt(unit,t,clamp((mat.height-20.)/80.,0.,1.),fp);
  float inland=smoothstep(.15,2.3,max(0.,shore));
  shelter=g.shelter;
  float cliff=smoothstep(.065,.37,slope)*inland+float(landforms)*smoothstep(.038,.20,g.height)*(1.-smoothstep(.3,2.,shore))*.65;
  float exposure=clamp(cliff,0.,1.)*(1.-g.snow*.81);
  vec3 cliffTint=geologyTint(unit,mix(vec3(.255,.268,.28),vec3(.55,.46,.34),band(unit,2038.,fp).r));
  g.rock=max(g.rock,exposure);
  g.color=mix(g.color,cliffTint,exposure*.83);
  float diffuse=max(0.,dot(normal,light));
  float canopyOcclusion=vegetation==1?g.forest*.16:0.;
  float skyExposure=clamp(.72+.28*dot(normal,radial)-float(occlusion)*(g.shelter*.57+canopyOcclusion+cavity*.28*inland),.30,1.);
  vec3 ambient=mix(vec3(.065,.102,.19),vec3(.48,.56,.69),day)*skyExposure;
  vec3 shade=ambient+vec3(1.11,.99,.79)*diffuse*.99*mix(.18,1.,shadow)*shadeCloud*day;
  float photo=materialDetail(unit,g,slope,dx,dy,fp);
  land=g.color*photo;
  float beach=(1.-smoothstep(.09,.98,max(0.,shore)))*(1.-smoothstep(.035,.19,g.height))*(1.-g.wet*.84);
  land=mix(land,mix(vec3(.50,.46,.34),vec3(.66,.54,.34),g.dry)*photo,beach*.39);
  if(rivers==1){RiverSample r=sampleRiver(t);if(r.valid>.5&&r.edge<.8){
   land=shadeRiver(land,unit,r,fp,g.rugged,g.wet);
   if(landforms==1)land=waterfallDetail(land,unit,r,normal,fp,localTime);
  }else if(r.valid<.5)land=mix(land,vec3(.10,.24,.26),mat.river*.30);}
  if(sunlight==1)land*=mix(vec3(.93,.97,1.02)*mix(.18,1.,day),shade,.70+.30*inland);
 }
 vec3 water=vec3(0.);
 if(coverage<1.){
  water=waterAt(unit,max(0.,-shore),lake,fp,localTime);
  vec3 wave=waterWave(unit,fp,lake,localTime);
  vec3 waveNormal=normalize(radial+vec3(dot(wave,terrainEast),dot(wave,terrainNorth),dot(wave,terrainCenter)));
  float reflectance=pow(1.-max(dot(waveNormal,-ray),0.),4.4);
  if(sunlight==1)water*=mix(.23,1.,day)*mix(.67,1.,shadow)*shadeCloud;
  if(atmosphere==1)water=mix(water,skyColor(reflect(ray,waveNormal),light,day),.045+reflectance*.72);
  if(sunlight==1){
   float glint=max(0.,dot(reflect(-light,waveNormal),-ray));
   water+=vec3(.53,.47,.34)*(pow(glint,26.)*.13+pow(glint,110.)*.51)*shadow*shadeCloud*day;
  }
 }
 vec3 color=mix(water,land,coverage);
 if(grid==1){vec2 lines=abs(fract(vec2(t.x*24.,t.y*12.)+.5)-.5);float line=1.-smoothstep(.012,.033,min(lines.x,lines.y));color=mix(color,vec3(.70,.85,.85),line*.35);}
 float range=length(vPosition-camEye);
 float altitude=max(0.,length(vec3(vPosition.xy,1.+vPosition.z))-1.);
 if(atmosphere==1)color=mix(color,aerialColor(ray,light,day),aerialAmount(range,altitude,shelter));
 if(clouds==1&&max(length(worldPosition),length(camEye+vec3(0.,0.,1.)))>CLOUD_RADIUS){
  vec3 origin=fromLocal(camEye+vec3(0.,0.,1.));
  vec3 direction=fromLocal(ray);
  float hit=cloudHit(origin,direction);
  if(hit>0.&&hit<range){
   float mist=cloudField(normalize(origin+direction*hit),max(fp,.0003),clock);
   color=mix(color,vec3(.88,.925,.97)*mix(.18,1.,day),mist*.75);
  }
 }
 frag=vec4(clamp(color,0.,1.),1.);
}
`;
export const forestAnchorVertex=vertexShared+`
layout(location=0) in vec4 tree;
uniform float meshResolution;
out vec4 root;
vec2 warpGrid(vec2 i){
 vec2 q=i*(2./meshResolution)-1.;
 return sign(q)*pow(abs(q),vec2(2.35))*patchSpan;
}
void main(){
 vec3 local=toLocal(tree.xyz);
 vec2 q=local.xy/max(.01,local.z);
 root=vec4(0.);
 if(local.z>.95&&all(lessThan(abs(q),vec2(patchSpan*.97)))){
  vec2 t=uv(tree.xyz);
  float shore=shoreUnits(naturalShoreUV(tree.xyz,t,.000018,shoreDistance(t)));
  vec4 slope=textureLod(visualHeight,t,0.);
  float height=slope.a>.008?slope.r/slope.a:0.;
  float coast=smoothstep(.12,.70,shore);
  float exposure=length(slope.gb-.5);
  float forestLine=smoothstep(.45,.77,height+.25*abs(tree.y));
  float treeCoverage=coast*(1.-forestLine)*(1.-smoothstep(.25,.58,exposure));
  if(treeCoverage>.055){
   vec2 mesh=sign(q)*pow(abs(q/patchSpan),vec2(1./2.35));
   vec2 grid=(mesh*.5+.5)*meshResolution;
   vec2 cell=floor(grid),f=fract(grid);
   vec3 a=positionAt(warpGrid(cell+vec2(1.,0.)));
   vec3 b=positionAt(warpGrid(cell+vec2(0.,1.)));
   vec3 position;
   if(f.x+f.y<=1.)position=a*f.x+b*f.y+positionAt(warpGrid(cell))*(1.-f.x-f.y);
   else position=a*(1.-f.y)+b*(1.-f.x)+positionAt(warpGrid(cell+1.))*(f.x+f.y-1.);
   root=vec4(position,treeCoverage);
  }
 }
 gl_Position=vec4(0.,0.,0.,1.);
}
`;
export const forestAnchorFragment=`#version 300 es
precision highp float;
void main(){}`;

const forestVertexSource=vertexShared+`
layout(location=0) in vec3 crown;
layout(location=1) in vec4 tree;
layout(location=2) in vec4 root;
out vec3 vTreePosition,vTreeNormal;
out vec3 vTreeColor;
out float vCrownHeight;
uniform mat3 shadowProjection;
void main(){
 float species=floor(tree.w),seed=fract(tree.w);
 float range=length(root.xyz-camEye);
 float fade=1.-smoothstep(.018,.044,range);
 if(root.w<.055||fade<.015){
  gl_Position=vec4(2.,2.,2.,1.);
  return;
 }
 float conifer=species==9.||species==10.?1.:species==8.?.68:species==6.?.26:.03;
 conifer=smoothstep(seed-.16,seed+.16,conifer);
 int tier=int(crown.z);
 const float broadWidth[7]=float[7](.075,.058,.66,.96,.87,.52,.02);
 const float pineWidth[7]=float[7](.063,.045,1.,.55,.67,.37,.015);
 const float broadLevels[7]=float[7](0.,.29,.33,.49,.69,.88,1.);
 const float pineLevels[7]=float[7](0.,.16,.19,.42,.46,.69,1.);
 float height=mix(broadLevels[tier],pineLevels[tier],conifer);
 float radius=mix(broadWidth[tier],pineWidth[tier],conifer);
 float angle=seed*6.28318;
 vec2 arm=mat2(cos(angle),-sin(angle),sin(angle),cos(angle))*crown.xy;
 vec3 up=toLocal(tree.xyz);
 vec3 east=normalize(cross(vec3(0.,1.,0.),up)),north=cross(up,east);
 vec3 side=east*arm.x+north*arm.y;
 float size=(.00026+seed*.00023)*sqrt(fade*root.w);
 float width=mix(.72,.45,conifer)*size;
 float lobes=.94+.16*sin(angle+crown.x*8.+crown.y*4.+float(tier)*2.);
 vTreePosition=root.xyz+up*size*(height-.025)+side*radius*width*(tier>1?lobes:1.);
 vTreeNormal=normalize(side+up*(height*1.7-.68));
 vCrownHeight=height;
 vec3 deciduous=mix(vec3(.073,.156,.074),vec3(.30,.41,.119),seed);
 vec3 evergreen=mix(vec3(.048,.125,.104),vec3(.175,.30,.172),seed);
 if(species==5.||species==7.)deciduous=mix(deciduous,vec3(.12,.34,.136),.52);
 if(species==3.||species==4.)deciduous=mix(deciduous,vec3(.32,.37,.12),.42);
 vTreeColor=mix(deciduous,evergreen,conifer);
 if(tier<2)vTreeColor=vec3(.19,.115,.061)*mix(.76,1.24,seed);
 #ifdef FOREST_DEPTH
  gl_Position=vec4(shadowProjection*vTreePosition,1.);
 #else
  gl_Position=cameraProject(vTreePosition);
 #endif
}
`;
export const forestVertex=forestVertexSource;
export const forestShadowVertex=forestVertexSource.replace('#version 300 es','#version 300 es\n#define FOREST_DEPTH');
export const forestFragment=common+cameraGLSL+skyGLSL+shadowGLSL+`
in vec3 vTreePosition,vTreeNormal,vTreeColor;
in float vCrownHeight;
void main(){
 vec3 local=vTreePosition+vec3(0.,0.,1.);
 vec3 worldPosition=fromLocal(local);
 vec3 light=normalize(toLocal(sunWorld));
 float day=sunlight==1?daylightAt(normalize(worldPosition)):1.;
 vec3 ray=normalize(vTreePosition-camEye);
 float diffuse=max(0.,dot(normalize(vTreeNormal),light));
 float shadow=solarVisibility(vTreePosition,diffuse);
 float cover=clouds==1&&sunlight==1&&light.z>.05?cloudShade(worldPosition,normalize(sunWorld),.001,clock):1.;
 vec3 shade=mix(vec3(.11,.18,.32),vec3(.55,.65,.73),day)+vec3(1.06,.98,.73)*diffuse*.9*day*cover*mix(.2,1.,shadow);
 float fp=max(length(dFdx(worldPosition)),length(dFdy(worldPosition)));
 vec4 leaves=band(worldPosition,73991.,fp);
 float crown=smoothstep(.22,.50,vCrownHeight);
 float leafShade=mix(1.,.76+.49*smoothstep(.24,.78,leaves.b),crown);
 vec3 color=vTreeColor*(.75+.39*vCrownHeight)*leafShade;
 if(sunlight==1)color*=shade;
 if(atmosphere==1)color=mix(color,aerialColor(ray,light,day),aerialAmount(length(vTreePosition-camEye),max(0.,length(local)-1.),.35));
 frag=vec4(color,1.);
}
`;

export const skyVertex=`#version 300 es
void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(p*2.-1.,1.,1.);}`;
export const skyFragment=`#version 300 es
precision highp float;
uniform vec2 resolution;
uniform vec3 camForward,camRight,camUp,camEye;
uniform vec3 terrainCenter,terrainEast,terrainNorth,sunWorld;
uniform int atmosphere,clouds,fog,celestial,sunlight;
uniform float clock;
uniform highp sampler3D detailVolume,featureVolume;
out vec4 frag;
${terrainGLSL.slice(0,terrainGLSL.indexOf('float ridge('))}
${cloudGLSL}
${skyGLSL}
vec3 fromLocal(vec3 p){return p.x*terrainEast+p.y*terrainNorth+p.z*terrainCenter;}
void main(){
 vec2 p=(2.*gl_FragCoord.xy-resolution)/resolution.y*.48;
 vec3 ray=normalize(camForward+camRight*p.x+camUp*p.y);
 vec3 light=normalize(vec3(dot(sunWorld,terrainEast),dot(sunWorld,terrainNorth),dot(sunWorld,terrainCenter)));
 float day=celestial==1&&sunlight==1?smoothstep(-.13,.19,light.z):1.;
 vec3 color=atmosphere==1?skyColor(ray,light,day):vec3(.018,.027,.046);
 if(clouds==1){
  vec3 origin=fromLocal(camEye+vec3(0.,0.,1.)),direction=fromLocal(ray);
  float hit=cloudHit(origin,direction);
  if(hit>0.&&hit<.75){
   vec3 position=normalize(origin+direction*hit);
   float cover=cloudField(position,.00048+hit*.006,clock);
   float edge=cloudField(normalize(position+normalize(sunWorld)*.003),.0007+hit*.006,clock);
   vec3 cloud=mix(vec3(.49,.61,.73),vec3(.97,.93,.855),clamp(.70+(cover-edge)*2.,0.,1.));
   color=mix(color,cloud*mix(.16,1.,day),cover*.90*(1.-smoothstep(.14,.72,hit)));
  }
 }
 frag=vec4(color,1.);
}`;
