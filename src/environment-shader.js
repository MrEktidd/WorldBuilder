import {MAX_GEOLOGY_ZONES} from './environment.js';

export const environmentGLSL=`
uniform vec3 sunWorld;
uniform int shadows,occlusion,vegetation,waterMotion,landforms,fog,celestial;
uniform int geologyCount;
uniform vec4 geologyZones[${MAX_GEOLOGY_ZONES}];
uniform int geologyProfiles[${MAX_GEOLOGY_ZONES}];

float daylightAt(vec3 p){return celestial==1?smoothstep(-.13,.19,dot(p,normalize(sunWorld))):1.;}

vec3 geologyTint(vec3 p,vec3 rock){
 vec3 result=rock;
 for(int i=0;i<${MAX_GEOLOGY_ZONES};i++){
  if(i>=geologyCount)break;
  vec4 zone=geologyZones[i];
  float weight=smoothstep(zone.w,mix(zone.w,1.,.48),dot(p,zone.xyz));
  int profile=geologyProfiles[i];
  vec3 tint=profile==1?vec3(.49,.48,.46):profile==2?vec3(.63,.36,.22):profile==3?vec3(.18,.205,.24):vec3(.70,.66,.54);
  result=mix(result,mix(rock*tint*1.7,tint,.53),weight);
 }
 return result;
}
`;

// A bounded volume between two spherical shells. The density, light and
// shadow functions share the same weather field in orbit and on the ground.
export const cloudGLSL=`
uniform int cloudSteps;
uniform sampler2D weatherMap;
const float CLOUD_BASE=1.0076;
const float CLOUD_TOP=1.0178;

float cloudJitter(vec2 pixel){
 vec3 p=fract(vec3(pixel.xyx)*vec3(.1031,.1039,.0973));
 p+=dot(p,p.yzx+19.19);
 return fract((p.x+p.y)*p.z)-.5;
}
vec3 advectCloud(vec3 p,float time){
 float latitude=asin(clamp(normalize(p).y,-1.,1.));
 float wind=.00118+.00047*cos(latitude*3.);
 float angle=-time*wind;
 float c=cos(angle),s=sin(angle);
 return vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z);
}
float cloudWeather(vec3 direction,float footprint,float time){
 vec3 drift=advectCloud(direction,time);
 float y=acos(clamp(drift.y,-1.,1.))/3.14159265;
 float u=atan(drift.x,drift.z)/6.2831853+.5;
 // Bounded, continuous changes at the margins of the observed fronts.
 float phase=time*.044;
 float thinning=sin(dot(drift,vec3(5.1,2.9,-4.2))+phase);
 vec2 change=vec2(thinning,sin(dot(drift,vec3(-4.5,6.6,2.2))-phase*.79));
 vec2 st=vec2(u+.153,y)+change*.0013*sin(y*3.14159265);
 float lod=clamp(log2(max(1.,footprint*410.)),0.,9.);
 float cover=textureLod(weatherMap,st,lod).r;
 return clamp(cover+cover*(1.-cover)*thinning*.105,0.,1.);
}
vec2 sphereInterval(vec3 eye,vec3 ray,float radius){
 float b=dot(eye,ray),d=b*b-dot(eye,eye)+radius*radius;
 if(d<0.)return vec2(1.,-1.);
 return vec2(-b-sqrt(d),-b+sqrt(d));
}

float cloudDensity(vec3 position,float height,float coverage,float footprint,float time){
 vec3 p=advectCloud(position,time)+vec3(.0009,-.0006,.0012)*sin(time*.061);
 vec4 coarse=band(p*1.07,175.,footprint);
 float body=smoothstep(.075,.84,coverage);
 float base=.11*coarse.a;
 float cap=mix(.35,.97,body)*(.91+.13*coarse.b);
 float profile=smoothstep(base,base+.19,height)*(1.-smoothstep(cap-.27,cap,height));
 float grain=band(p+(coarse.rgb-.5)*.0015,590.,footprint).r;
 return body*profile*(.67+.56*coarse.r+.13*grain);
}

vec4 orbitalCloud(vec3 eye,vec3 ray,float limit,vec3 light,float time,float footprint,float day){
 vec2 layer=sphereInterval(eye,ray,mix(CLOUD_BASE,CLOUD_TOP,.52));
 float hit=layer.x>0.?layer.x:layer.y;
 if(hit<=0.||hit>=limit)return vec4(0.);
 vec3 direction=normalize(eye+ray*hit);
 float cover=cloudWeather(direction,footprint,time);
 float nearLight=cloudWeather(normalize(direction+light*.007),footprint,time);
 float thickness=smoothstep(.025,.91,cover);
 float shading=clamp(.62+.22*cover+1.4*(cover-nearLight),.41,1.);
 float edge=sqrt(max(.07,abs(dot(direction,ray))));
 float opacity=1.-exp(-thickness*1.46/edge);
 vec3 cloud=mix(vec3(.112,.155,.225),vec3(.94,.971,1.)*shading,day);
 return vec4(cloud*opacity,opacity);
}

// RGB is accumulated light. Alpha is the optical opacity along the ray.
vec4 cloudVolume(vec3 eye,vec3 ray,float limit,vec3 light,float time,float footprint,float day,float jitter){
 vec2 outer=sphereInterval(eye,ray,CLOUD_TOP);
 float entry=max(0.,outer.x);
 // Use the same sample intervals for sky and terrain. A nearer surface
 // truncates the last interval without moving the cloud samples in front.
 float exit=min(.145,outer.y);
 float visibleEnd=min(limit,exit);
 if(visibleEnd<=entry||entry>.90)return vec4(0.);
 vec2 hollow=sphereInterval(eye,ray,CLOUD_BASE);
 vec2 inner=vec2(max(entry,hollow.x),min(exit,hollow.y));
 float gap=max(0.,inner.y-inner.x);
 float air=exit-entry-gap;
 float visibleAir=visibleEnd-entry-clamp(visibleEnd-inner.x,0.,gap);
 if(visibleAir<=.00001)return vec4(0.);

 int count=clamp(cloudSteps,5,24);
 float stepSize=air/float(count),remaining=1.;
 float forward=max(0.,dot(ray,light));
 float silver=pow(forward,9.)*.28+pow(forward,35.)*.16;
 vec3 total=vec3(0.);
 for(int i=0;i<24;i++){
  float start=float(i)*stepSize;
  if(i>=count||start>=visibleAir||remaining<.018)break;
  float march=min(stepSize,visibleAir-start);
  float t=entry+start+(.5+jitter*.14)*march;
  if(gap>0.&&t>inner.x)t+=gap;
  vec3 p=eye+ray*t;
  float r=length(p);
  float height=clamp((r-CLOUD_BASE)/(CLOUD_TOP-CLOUD_BASE),0.,1.);
  float fp=max(max(footprint,.00012+t*.004),stepSize*.49);
  float coverage=cloudWeather(p/r,fp,time);
  if(coverage<.078)continue;
  float density=cloudDensity(p,height,coverage,fp,time);
  if(density<.005)continue;
  float litHeight=clamp(height+dot(p/r,light)*.16,0.,1.);
  float lightDensity=cloudDensity(p+light*.0021,litHeight,coverage,fp,time);
  float aerialFade=1.-smoothstep(.034,.126,t);
  float opacity=1.-exp(-density*smoothstep(.001,.008,t)*march*330.*aerialFade);
  float sunlight=clamp(.22+height*.48+(density-lightDensity)*2.,0.,1.);
  vec3 blue=vec3(.43,.54,.68),white=vec3(.985,.971,.947);
  vec3 cloud=mix(blue,white,sunlight);
  cloud+=vec3(.46,.37,.28)*silver*(1.-lightDensity);
  cloud=mix(vec3(.092,.118,.177),cloud,day);
  total+=remaining*opacity*cloud;
  remaining*=1.-opacity;
 }
 return vec4(total,1.-remaining);
}

float cloudShade(vec3 position,vec3 light,float fp,float time){
 vec2 nearLayer=sphereInterval(position,light,mix(CLOUD_BASE,CLOUD_TOP,.36));
 float reach=nearLayer.x>0.?nearLayer.x:nearLayer.y;
 if(reach<=0.||reach>.14||dot(normalize(position),light)<.045)return 1.;
 vec3 p=position+light*reach;
 float coverage=cloudWeather(normalize(p),max(fp,.00052),time);
 return 1.-.52*smoothstep(.075,.82,coverage);
}
`;

export const skyGLSL=`
vec3 skyColor(vec3 direction,vec3 light,float day){
 float horizon=pow(1.-clamp(direction.z,0.,1.),3.2);
 float sun=max(0.,dot(direction,light));
 float twilight=1.-smoothstep(.03,.37,abs(light.z));
 vec3 scatter=mix(vec3(.095,.295,.59),vec3(.64,.762,.849),horizon);
 scatter+=vec3(.30,.158,.058)*pow(sun,8.)+vec3(.36,.25,.13)*pow(sun,110.);
 scatter+=vec3(.24,.083,.026)*pow(sun,2.)*horizon*twilight;
 return mix(vec3(.013,.023,.062)+horizon*vec3(.052,.071,.105),min(scatter,1.),day);
}
float aerialAmount(float range,float altitude,float shelter,float radiusM,float localGain){
 float valley=fog==1?23.*exp(-altitude*650.)*(.44+.56*shelter):0.;
 float lowland=.48+.52*exp(-altitude*radiusM/1850.);
 float haze=(1.+float(fog)*.55)*lowland*localGain*radiusM/41000.;
 return min(.97,1.-exp(-range*(5.1+valley+haze)));
}
vec3 aerialColor(vec3 ray,vec3 light,float day){
 return mix(vec3(.42,.58,.72)*mix(.14,1.,day),skyColor(ray,light,day),.64);
}
`;
