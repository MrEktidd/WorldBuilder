// Original, deterministic physically scaled procedural detail. No additional external assets.
export const localDetailGLSL=`
uniform float planetRadiusM,worldDetailSeed,localDetailGain;
vec3 localSeedOffset(){
 return vec3(fract(worldDetailSeed*.75487766),fract(worldDetailSeed*.56984029),fract(worldDetailSeed*.438579))*1.37;
}
vec4 localBand(vec3 p,float metres,float footprint){
 return band(p+localSeedOffset(),max(1.,planetRadiusM/metres),footprint);
}
float woodlandPattern(vec3 p,float footprint){
 vec4 stands=localBand(p,380.,footprint);
 return mix(.16,1.,smoothstep(.25,.57,stands.r*.76+stands.g*.24));
}
float localHeight(vec3 p,float fp,float mountain){
 if(localDetailGain<=.0001)return 0.;
 vec4 hills=localBand(p,2200.,fp),gullies=localBand(p,320.,fp),stone=localBand(p,48.,fp);
 float ridge=1.-abs(2.*hills.r-1.);
 float rolling=(hills.g-.5)*mix(105.,210.,mountain);
 float erosion=(ridge-.55)*mix(32.,115.,mountain);
 float incision=-pow(1.-abs(2.*gullies.g-1.),5.)*mix(12.,34.,mountain);
 return localDetailGain*(rolling+erosion+incision+(stone.b-.5)*7.)/max(planetRadiusM,1.);
}
float closeSurfaceMaterial(vec3 p,vec3 normal,Ground g,float slope,vec3 dpdx,vec3 dpdy,float fp){
 float metres=fp*planetRadiusM;
 float strength=localDetailGain*(1.-smoothstep(12.,115.,metres));
 if(strength<.002)return 1.;
 vec4 surfaceVariation=localBand(normalize(p),115.,fp),grain=localBand(normalize(p),16.,fp);
 float value=(surfaceVariation.r-.5)*.26+(grain.g-.5)*.19;
 if(photoMask!=0){
  vec3 q=terrainFrame(p),dx=terrainFrame(dpdx),dy=terrainFrame(dpdy);
  vec3 axis=pow(abs(normalize(terrainFrame(normal))),vec3(5.));axis/=max(axis.x+axis.y+axis.z,.001);
  float layer=0.,tileMetres=28.;int bit=1;
  if(g.snow>.6){layer=4.;tileMetres=52.;bit=16;}
  else if(g.rock+slope*.6>.58){layer=3.;tileMetres=46.;bit=8;}
  else if(g.forest>.52){layer=g.coolForest>.4?6.:5.;tileMetres=95.;bit=g.coolForest>.4?64:32;}
  else if(g.dry>.54){layer=2.;tileMetres=32.;bit=4;}
  if((photoMask&bit)!=0)value+=photoSample(q,dx,dy,axis,layer,planetRadiusM/tileMetres)*.86;
 }
 return 1.+clamp(value,-.38,.42)*strength;
}
`;
