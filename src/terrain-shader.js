export const terrainGLSL=`// One tileable 3-D lookup replaces repeated hash-based fractal evaluations.
vec3 terrainFrame(vec3 p){return mat3(.36,.80,-.48,-.80,.52,.30,.48,.30,.82)*p;}
vec4 noiseVolumeAt(vec3 q){vec3 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return textureLod(detailVolume,(i+f+.5)/64.,0.);}
vec4 band(vec3 p,float frequency,float footprint){float fade=smoothstep(.22,.82,frequency*footprint);if(fade>=.999)return vec4(.5);return mix(noiseVolumeAt(terrainFrame(p)*frequency),vec4(.5),fade);}
float reliefBand(float v,float freq,float fp){return mix(1.-abs(2.*v-1.),.70710678,smoothstep(.22,.82,freq*fp));}
float shadeRelief(vec3 p,float fp,float mountain){
 vec3 q=p+(band(p,57.,fp).rgb-.5)*.012;
 float a=reliefBand(band(q,126.,fp).r,126.,fp),b=reliefBand(band(q+vec3(.03,.07,.01),391.,fp).r,391.,fp),c=reliefBand(band(q,1213.,fp).r,1213.,fp);
 float d=reliefBand(band(q+vec3(.09,.13,.05),3761.,fp).r,3761.,fp);
 return ((a*a-.5)*.090+(b*b-.5)*.046*(.35+.65*a)+(c*c-.5)*.024*(.35+.65*b)+(d*d-.5)*.004)*(.15+1.3*mountain);
}
vec4 colorField(vec2 t){return textureLod(visualColor,t,0.);}
float coverageField(vec2 t,float lod){return textureLod(visualColor,t,lod).a;}
struct Ground {vec3 color;float height;float rugged;float detail;vec2 slope;};
Ground groundAt(vec3 p,vec2 t,float fallback,float fp){
 vec4 climate=colorField(t),e=textureLod(visualHeight,t,0.);
 vec3 base=climate.a>.008?climate.rgb/climate.a:vec3(.29,.35,.24);
 float broad=e.a>.008?e.r/e.a:fallback;
 float mountain=smoothstep(.12,.58,broad);
 float dryness=smoothstep(-.025,.17,base.r-base.g);
 float forest=smoothstep(.025,.13,base.g-base.r)*(1.-smoothstep(.43,.64,base.g));
 vec4 continental=band(p+vec3(.17,0.,.11),19.,fp);
 vec4 warp=band(p,57.,fp);
 vec3 q=p+(warp.rgb-.5)*.012;
 vec4 a=band(q,126.,fp),b=band(q+vec3(.03,.07,.01),391.,fp),c=band(q,1213.,fp);
 vec4 d=band(q+vec3(.09,.13,.05),3761.,fp),f=band(p,11657.,fp),g=band(p+vec3(.19,.11,.21),36139.,fp);
 float r1=reliefBand(a.r,126.,fp),r2=reliefBand(b.r+(a.g-.5)*.10,391.,fp),r3=reliefBand(c.r+(b.g-.5)*.10,1213.,fp);
 float r4=reliefBand(d.r,3761.,fp),r5=reliefBand(f.r,11657.,fp),r6=reliefBand(g.r,36139.,fp);
 float ridge=(r1*r1-.5)*.090+(r2*r2-.5)*.046*(.35+.65*r1)+(r3*r3-.5)*.024*(.35+.65*r2)+(r4*r4-.5)*.010+(r5*r5-.5)*.0037+(r6*r6-.5)*.0013;
 float rolling=(a.b-.5)*.018+(b.b-.5)*.012+(c.b-.5)*.006+(d.b-.5)*.0025;
 float h=broad+ridge*(.15+1.3*mountain)+rolling;
 float vegetationPatch=smoothstep(.30,.72,.48*a.g+.32*b.g+.20*c.g);
 float canopy=smoothstep(.32,.69,.55*c.b+.27*d.b+.18*f.b);
 float meadow=smoothstep(.31,.68,.36*b.b+.34*c.g+.20*d.g+.10*f.g);
 vec3 green=base*vec3(.91,1.02,.91);
 vec3 darkForest=base*vec3(.66,.79,.65);
 vec3 openGrass=mix(base*vec3(1.25,1.20,.91),vec3(.43,.43,.25),.25);
 vec3 vegetation=mix(mix(green,openGrass,meadow*.76),darkForest,vegetationPatch*forest*.95);
 vegetation*=.88+.26*canopy+.16*(f.g-.5)+.11*(g.b-.5);
 // Finer canopy and exposed soil are revealed only when resolvable.
 float localDetail=1.-smoothstep(.000010,.000055,fp);
 float canopyTexture=smoothstep(.30,.72,.55*f.r+.45*g.g);
 float forestClearings=smoothstep(.51,.73,.54*d.g+.46*f.b);
 vegetation=mix(vegetation,openGrass*.93,forestClearings*forest*.46*localDetail);
 vegetation*=mix(1.,.73+.53*canopyTexture,forest*localDetail);
 vegetation*=1.+(g.a-.5)*.18*localDetail;
 vec3 sand=mix(vec3(.39,.29,.17),vec3(.68,.55,.36),.40+.45*vegetationPatch);
 float dunes=sin((q.x*.76+q.z*.65+q.y*.19)*1900.+a.g*7.+b.g*2.5);
 float duneFade=1.-smoothstep(.25,.85,1900.*fp);
 sand*=.91+.15*a.b+.085*dunes*duneFade+.10*(d.g-.5);
 base=mix(vegetation,sand,dryness*.78);
 float exposed=smoothstep(.25,.76,h+(.5-r2)*.12+(vegetationPatch-.5)*.08);
 vec3 stone=mix(vec3(.29,.27,.23),vec3(.56,.52,.44),.42+.42*b.b);
 stone*=.83+.28*r3+.15*(d.g-.5)+.12*(f.b-.5);
 base=mix(base,stone,exposed*.88);
 float snowLine=.83-abs(p.y)*.39+(continental.g-.5)*.08;
 float snow=smoothstep(snowLine-.035,snowLine+.045,h+(a.b-.5)*.055-(1.-r3)*.025);
 float ice=smoothstep(.58,.78,min(climate.a>.008?climate.r/climate.a:0.,climate.a>.008?climate.g/climate.a:0.));
 base=mix(base,vec3(.83,.86,.87)*(.91+.13*d.b),max(snow,ice));
 return Ground(base,h,mountain,h-broad,(e.gb-.5)*32.);
}
`;
