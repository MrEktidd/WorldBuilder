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

// Depends on the shared, footprint-filtered spherical noise band.
export const cloudGLSL=`
const float CLOUD_RADIUS=1.016;
vec3 cloudDrift(float time){return vec3(time*.00011,0.,time*.000078);}
float cloudField(vec3 p,float fp,float time){
 vec3 q=p+cloudDrift(time);
 vec4 a=band(q,19.,fp);
 q+=(a.rgb-.5)*.017;
 float body=band(q,42.,fp).g*.52+band(q,121.,fp).r*.32+band(q,319.,fp).b*.16;
 return smoothstep(.52,.69,body+.075*(a.b-.5));
}
float cloudHit(vec3 origin,vec3 ray){
 float b=dot(origin,ray);
 float d=b*b-dot(origin,origin)+CLOUD_RADIUS*CLOUD_RADIUS;
 if(d<0.)return -1.;
 float nearHit=-b-sqrt(d);
 return nearHit>0.?nearHit:-b+sqrt(d);
}
float cloudShade(vec3 position,vec3 light,float fp,float time){
 float reach=cloudHit(position,light);
 if(reach<=0.||reach>.18)return 1.;
 return 1.-.58*cloudField(normalize(position+light*reach),max(fp,.00058),time);
}
`;
