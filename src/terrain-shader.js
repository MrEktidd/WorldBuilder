export const terrainGLSL=`// Stable spherical terrain detail. The camera only controls the visible frequency band.
vec3 rotatedTerrain(vec3 p){return mat3(.36,.80,-.48,-.80,.52,.30,.48,.30,.82)*p;}
float filteredNoise(vec3 p,float freq,float fp){
 return mix(noise(rotatedTerrain(p)*freq),.5,smoothstep(.28,.85,freq*fp));
}
float ridgeNoise(vec3 p,float freq,float fp){
 float r=1.-abs(2.*noise(rotatedTerrain(p)*freq)-1.);
 return mix(r*r,.55,smoothstep(.25,.8,freq*fp));
}
float visualLOD(float pixels){return max(0.,log2(max(1.,float(textureSize(surface,0).x)*pixels/4096.)));}
vec4 climateField(vec2 t,float lod){
 // A small ring of samples removes the visible grid of the prefiltered level.
 vec2 stepUV=exp2(lod)/vec2(textureSize(visualColor,0))*.62;
 vec4 a=textureLod(visualColor,t,lod)*.40;
 a+=textureLod(visualColor,t+vec2(stepUV.x,0),lod)*.15;
 a+=textureLod(visualColor,t-vec2(stepUV.x,0),lod)*.15;
 a+=textureLod(visualColor,t+vec2(0,stepUV.y),lod)*.15;
 a+=textureLod(visualColor,t-vec2(0,stepUV.y),lod)*.15;
 return a;
}
// Cubic B-spline reconstruction and analytic slope of the land-weighted field.
// Unlike finite differences of hardware bilinear samples, the derivative is continuous.
struct Relief {float height;vec2 gradient;};
vec4 cubicWeights(float f){float g=1.-f;return vec4(g*g*g,3.*f*f*f-6.*f*f+4.,-3.*f*f*f+3.*f*f+3.*f+1.,f*f*f)/6.;}
vec4 cubicDerivative(float f){float g=1.-f;return vec4(-3.*g*g,9.*f*f-12.*f,-9.*f*f+6.*f+3.,3.*f*f)/6.;}
Relief reliefField(vec2 t,float lod,float fallback){
 int level=int(floor(lod+.5));ivec2 sz=textureSize(visualHeight,level);
 vec2 q=t*vec2(sz)-.5;ivec2 i=ivec2(floor(q));vec2 f=fract(q);
 vec4 wx=cubicWeights(f.x),wy=cubicWeights(f.y),dx=cubicDerivative(f.x),dy=cubicDerivative(f.y);
 vec2 val=vec2(0.),gx=vec2(0.),gy=vec2(0.);
 for(int y=0;y<4;y++)for(int x=0;x<4;x++){
  ivec2 j=i+ivec2(x-1,y-1);j.x=(j.x%sz.x+sz.x)%sz.x;j.y=clamp(j.y,0,sz.y-1);
  vec2 a=texelFetch(visualHeight,j,level).rg;
  val+=a*wx[x]*wy[y];gx+=a*dx[x]*wy[y];gy+=a*wx[x]*dy[y];
 }
 if(val.g<.015)return Relief(fallback,vec2(0.));
 float h=val.r/val.g;
 return Relief(h,vec2((gx.r-h*gx.g)*float(sz.x),(gy.r-h*gy.g)*float(sz.y))/val.g);
}
vec3 offsetSphere(vec3 p,vec3 direction,float amount){return normalize(p+direction*amount);}
float landRelief(vec3 p,float broad,float fp){
 // Coarse geography controls magnitude; local variation is not a new source elevation.
 vec3 warp=vec3(noise(p*73.),noise(p*73.+vec3(13.,8.,2.)),noise(p*73.+vec3(3.,21.,6.)))-.5;
 vec3 q=p+warp*.006;
 float foothill=smoothstep(.06,.45,broad);
 float mountain=smoothstep(.22,.70,broad);
 float r=(ridgeNoise(q,145.,fp)-.55)*.090
        +(ridgeNoise(q,420.,fp)-.55)*.055
        +(ridgeNoise(q,1250.,fp)-.55)*.029
        +(ridgeNoise(q,3800.,fp)-.55)*.014
        +(ridgeNoise(q,11500.,fp)-.55)*.006
        +(ridgeNoise(q,35000.,fp)-.55)*.0025;
 float plain=(filteredNoise(p,410.,fp)-.5)*.018+(filteredNoise(p,1700.,fp)-.5)*.008;
 return broad+r*(.15+.55*foothill+1.05*mountain)+plain;
}
vec3 satelliteLand(vec3 p,vec2 t,float rawHeight,vec3 fallback,float fp){
 float colorLOD=visualLOD(19.);
 vec4 climate=climateField(t,colorLOD);
 vec3 base=climate.a>.012?climate.rgb/climate.a:fallback;
 float heightLOD=visualLOD(9.);
 Relief field=reliefField(t,heightLOD,rawHeight);
 float broad=field.height;
 float h=landRelief(p,broad,fp);
 float mountain=smoothstep(.18,.68,broad);
 float local=filteredNoise(p,105.,fp);
 float regional=filteredNoise(p,360.,fp);
 float fine=filteredNoise(p,1600.,fp);
 float grain=filteredNoise(p,6800.,fp);
 float micro=filteredNoise(p,24500.,fp);
 // Vegetation and exposed soil form gradients rather than cell-shaped patches.
 float dry=smoothstep(.02,.28,base.r-base.g);
 vec3 soil=mix(vec3(.29,.27,.20),vec3(.55,.43,.28),dry);
 float exposure=smoothstep(.40,.76,local*.50+regional*.31+fine*.19);
 base=mix(base,soil,exposure*(.20+.20*dry));
 base*=.84+.24*local+.18*regional+.17*fine+.12*grain+.08*micro;
 vec3 rock=mix(vec3(.37,.32,.27),vec3(.48,.48,.43),regional);
 base=mix(base,rock,smoothstep(.27,.72,h)*.83);
 float snowLine=.84-abs(p.y)*.42;
 float snow=smoothstep(snowLine-.06,snowLine+.06,h+(local-.5)*.065);
 // Preserve polar ice indicated by the source, not by a fabricated climate model.
 float ice=smoothstep(.60,.80,min(base.r,base.g));
 base=mix(base,vec3(.82,.86,.87),max(snow,ice));
 // Directional relief from the same continuous function used above.
 vec3 east=normalize(vec3(p.z+1e-6,0.,-p.x));
 vec3 north=normalize(cross(p,east));
 vec3 dir=normalize(-east+north);
 float stepSize=max(.000022,fp*1.5);
 vec3 pp=offsetSphere(p,dir,stepSize);
 vec3 pm=offsetSphere(p,-dir,stepSize);
 float hp=landRelief(pp,broad,fp);
 float hm=landRelief(pm,broad,fp);
 vec2 dt=uv(pp)-uv(pm);dt.x-=round(dt.x);
 float sourceSlope=dot(field.gradient,dt)/(2.*stepSize);
 float slope=sourceSlope+(hp-hm)/(2.*stepSize);
 float shade=clamp(1.+slope*(.0028+.0048*mountain),.54,1.38);
 base*=shade;
 return base;
}
`;
