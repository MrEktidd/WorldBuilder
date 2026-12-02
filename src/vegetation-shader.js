import {skyGLSL} from './environment-shader.js';
// Reusable instanced mesh shader: metre-scale geometry, terrain-relative anchors.
export const forestVertex=`#version 300 es
precision highp float;
layout(location=0) in vec3 meshPosition;
layout(location=1) in vec3 meshNormal;
layout(location=2) in vec2 meshMaterial;
layout(location=3) in vec4 instanceAnchor;
layout(location=4) in vec4 instanceShape;
layout(location=5) in vec2 meshUV;
uniform vec3 terrainCenter,terrainEast,terrainNorth,camForward,camRight,camUp,camEye,sunWorld;
uniform float nearClip,farClip,meshAspect,planetRadiusM,clock;
uniform vec3 speciesTint,shadowOrigin;
uniform int windEnabled,shadowPass;
uniform highp int canopyLOD;
uniform mat3 shadowProjection;
out vec3 vNormal,vPosition,vTint,vRadial,vModel;
out vec2 vMaterial,vLeafUV;
vec3 toLocal(vec3 p){return vec3(dot(p,terrainEast),dot(p,terrainNorth),dot(p,terrainCenter));}
void main(){
 vec3 p=normalize(instanceAnchor.xyz),east=normalize(vec3(p.z+1e-8,0.,-p.x)),north=cross(p,east);
 float a=instanceShape.y,c=cos(a),s=sin(a);
 vec3 e=toLocal(east*c+north*s),n=toLocal(-east*s+north*c),up=toLocal(p);
 float height=instanceShape.x,seed=instanceShape.z;
 vec3 base=up*(1.+instanceAnchor.w)-vec3(0.,0.,1.);
 vec3 m=meshPosition;
 if(windEnabled==1&&shadowPass==0&&canopyLOD==0&&(meshMaterial.x==1.||meshMaterial.x>=4.))m.xy+=vec2(sin(clock*1.7+seed*37.),cos(clock*1.12+seed*21.))*.012*m.z*m.z;
 vPosition=base+(e*m.x+n*m.y+up*m.z)*height/max(planetRadiusM,1.);
 vNormal=normalize(e*meshNormal.x+n*meshNormal.y+up*meshNormal.z);vRadial=up;vTint=speciesTint*mix(.78,1.23,seed);vMaterial=meshMaterial;vModel=meshPosition;vLeafUV=meshUV;
 vec3 q=vPosition-camEye;float z=dot(q,camForward);
 gl_Position=shadowPass==1?vec4(shadowProjection*(vPosition-shadowOrigin),1.):vec4(dot(q,camRight)/(.48*meshAspect),dot(q,camUp)/.48,(farClip+nearClip)/(farClip-nearClip)*z-2.*farClip*nearClip/(farClip-nearClip),z);
}
`;
export const forestFragment=`#version 300 es
precision highp float;
uniform vec3 terrainCenter,terrainEast,terrainNorth,sunWorld,camEye,shadowOrigin;
uniform float planetRadiusM,shadowBias;
uniform int sunlight,celestial,atmosphere,fog,translucencyEnabled,shadowReady,photoMask;
uniform highp int canopyLOD;
uniform highp sampler2DArray photographs;
uniform highp sampler2DShadow terrainShadow;
uniform mat3 shadowProjection;
in vec3 vNormal,vPosition,vTint,vRadial,vModel;
in vec2 vMaterial,vLeafUV;
out vec4 frag;
${skyGLSL}
float noise(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
void main(){
 vec3 normal=normalize(vNormal),light=normalize(vec3(dot(sunWorld,terrainEast),dot(sunWorld,terrainNorth),dot(sunWorld,terrainCenter)));
 float card=step(4.5,vMaterial.x),spray=1.-step(.4,abs(vMaterial.x-4.)),foliage=max(max(spray,card),1.-step(.4,abs(vMaterial.x-1.))),bark=1.-step(.4,abs(vMaterial.x-2.)),stone=1.-step(.4,abs(vMaterial.x-3.));
 vec3 base=mix(vec3(.145,.094,.055),vec3(.61,.59,.49),bark);
 base=mix(base,vTint,foliage);base=mix(base,vec3(.31,.30,.27),stone);
 float tex=1.;
 if(canopyLOD==0){
  vec3 grainPos=vModel*vec3(135.,135.,110.);float grain=noise(floor(grainPos)+vMaterial.y*23.);
  float fine=1.-smoothstep(.35,1.6,max(length(dFdx(grainPos)),length(dFdy(grainPos))));
  tex=mix(1.,mix(.80+.34*grain,.74+.49*grain,foliage),fine);
  if(foliage>.5&&(photoMask&32)!=0){float p=texture(photographs,vec3(vModel.xy*4.+vModel.z*2.,5.)).r;tex*=.75+.5*p;}
  if(foliage<.5&&(photoMask&2)!=0){float p=texture(photographs,vec3(vModel.xy*8.+vModel.z*1.5,1.)).r;tex*=.76+.48*p;}
  if(card>.5){float alpha=texture(photographs,vec3(vLeafUV,vMaterial.x<5.5?7.:8.)).r;if(alpha<.19)discard;tex*=mix(.86,1.10,alpha);}
  if(spray>.5&&fine>.5&&grain<.19)discard;
 }else{
  tex=mix(.86,1.10,vMaterial.y);
  if(canopyLOD==1){
   vec3 grainPos=vModel*32.;
   float fine=1.-smoothstep(.44,1.5,max(length(dFdx(grainPos)),length(dFdy(grainPos))));
   tex*=mix(1.,.81+.41*noise(floor(grainPos)+vMaterial.y*7.),fine*foliage);
  }
 }
 if(max(spray,card)>.5&&!gl_FrontFacing)normal=-normal;
 float direct=max(0.,dot(normal,light)),back=max(0.,dot(-normal,light)),visible=1.;
 if(shadowReady==1){vec3 p=shadowProjection*(vPosition-shadowOrigin)*.5+.5;if(all(greaterThan(p,vec3(.003)))&&all(lessThan(p,vec3(.997))))visible=texture(terrainShadow,vec3(p.xy,p.z-shadowBias*1.6));}
 float shade=.59+.16*max(dot(normal,vRadial),0.)+.60*direct*visible+float(translucencyEnabled)*foliage*back*.24*visible;
 float day=celestial==1&&sunlight==1?smoothstep(-.13,.19,dot(vRadial,light)):1.;
 if(sunlight==0)shade=1.;
 vec3 color=base*tex*shade*(.68+.32*smoothstep(.05,.73,vModel.z))*mix(1.,1.08,spray);
 color*=mix(vec3(.12,.18,.31),vec3(1.),day);
 if(atmosphere==1){
  vec3 offset=vPosition-camEye;
  float altitude=max(0.,length(vPosition+vec3(0.,0.,1.))-1.);
  color=mix(color,aerialColor(normalize(offset),light,day),aerialAmount(length(offset),altitude,.24,planetRadiusM,1.));
 }
 frag=vec4(clamp(color,0.,1.),1.);
}
`;
export const forestDepthFragment=`#version 300 es
precision highp float;
in vec2 vMaterial,vLeafUV;
uniform highp sampler2DArray photographs;
void main(){if(vMaterial.x>4.5&&texture(photographs,vec3(vLeafUV,vMaterial.x<5.5?7.:8.)).r<.19)discard;}`;
