export const terrainGLSL=`// All detail bands are anchored in planetary space; no zoom-dependent reseeding.
vec3 terrainFrame(vec3 p){return mat3(.36,.80,-.48,-.80,.52,.30,.48,.30,.82)*p;}
vec4 noiseVolumeAt(vec3 q){vec3 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return textureLod(detailVolume,(i+f+.5)/64.,0.);}
vec4 band(vec3 p,float frequency,float fp){float fade=smoothstep(.22,.82,frequency*fp);if(fade>=.999)return vec4(.5);return mix(noiseVolumeAt(terrainFrame(p)*frequency),vec4(.5),fade);}
vec4 featureBand(vec3 p,float frequency,float fp){float fade=smoothstep(.12,.48,frequency*fp);if(fade>=.999)return vec4(.23,.55,.5,.44);return mix(textureLod(featureVolume,terrainFrame(p)*(frequency/8.),0.),vec4(.23,.55,.5,.44),fade);}
float ridge(float v){return 1.-abs(2.*v-1.);}
float shoreDistance(vec2 t){return (textureLod(visualCoast,t,0.).r*2.-1.)*32.;}
float shoreUnits(vec2 t){return shoreDistance(t)*4096./float(textureSize(surface,0).x);}
struct ReliefShape{float height;float crest;float valley;};
ReliefShape shapeAt(vec3 p,float fp,float mountain){
 vec3 q=p+(band(p,41.,fp).rgb-.5)*.016;
 vec4 range=band(q,104.,fp);
 vec3 r=q+(range.rgb-.5)*.005;
 vec4 a=featureBand(r,248.,fp),b=featureBand(r+vec3(.03,.07,.01),799.,fp);
 vec4 c=band(r,1437.,fp),d=band(r+vec3(.09,.13,.05),4529.,fp);
 float chain=ridge(range.r),spurs=ridge(c.r+(range.g-.5)*.13);
 float valley=(1.-smoothstep(.10,.55,b.a))*(.45+.55*chain);
 float summit=(a.r-.23)*.16*(.38+.62*chain)+(b.r-.23)*.078*(.35+.65*a.r);
 float relief=(chain-.5)*.046+summit+(spurs-.5)*.029-(valley-.25)*.025+(d.r-.5)*.008;
 float low=(range.b-.5)*.014+(c.b-.5)*.007;
 return ReliefShape(low+relief*(.12+1.2*mountain),clamp(a.r*.64+b.r*.36,0.,1.),valley);
}
struct Ground{vec3 color;float height;float rugged;float wet;float forest;float dry;vec2 slope;};
Ground groundAt(vec3 p,vec2 t,float fallback,float fp){
 vec4 color=textureLod(visualColor,t,0.),e=textureLod(visualHeight,t,0.);
 vec3 base=color.a>.008?color.rgb/color.a:vec3(.29,.35,.24);
 vec4 climate=color.a>.008?clamp(textureLod(visualClimate,t,0.)/color.a,0.,1.):vec4(.15,.1,.1,0.);
 float broad=e.a>.008?e.r/e.a:fallback;
 float mountain=smoothstep(.10,.58,broad),forest=climate.r,dry=climate.g,wet=climate.b,ice=climate.a;
 ReliefShape shape=shapeAt(p,fp,mountain);
 float h=broad+shape.height;
 vec4 continent=band(p,19.,fp),a=band(p,129.,fp),b=band(p+vec3(.03,.04,.06),487.,fp),c=band(p,1709.,fp),d=band(p,5941.,fp),fine=band(p,23717.,fp);
 float regionVariation=smoothstep(.27,.70,.45*a.g+.35*b.g+.20*c.g);
 float clearing=smoothstep(.51,.77,.40*b.b+.38*c.g+.22*d.g);
 float canopy=smoothstep(.25,.72,.52*c.b+.31*d.b+.17*fine.g);
 float density=forest*(.47+.53*regionVariation)*(1.-.63*clearing)*(1.-smoothstep(.30,.76,h)*.85);
 vec3 grass=mix(base*vec3(1.20,1.18,.91),vec3(.39,.43,.24),.28);
 grass*=.85+.23*b.b+.17*c.g+.13*d.b;
 vec3 woodland=mix(base*vec3(.59,.79,.65),base*vec3(.92,1.09,.91),canopy);
 woodland*=.82+.33*regionVariation;
 float crownFreq=86000.; // frequency remains world-fixed
 vec4 crowns=featureBand(p+vec3(.04,.09,.03),crownFreq,fp);
 vec4 stands=featureBand(p,13567.,fp);
 float crownVisible=1.-smoothstep(.12,.48,crownFreq*fp);
 float standVisible=1.-smoothstep(.12,.48,13567.*fp);
 woodland*=mix(1.,.73+.54*stands.g,standVisible*.82);
 woodland*=mix(1.,.56+.85*crowns.g+.13*(crowns.b-.5),crownVisible);
 vec3 vegetation=mix(grass,woodland,density);
 float marsh=smoothstep(.28,.68,.53*b.a+.31*c.a+.16*d.g);
 float channels=(1.-smoothstep(.04,.19,abs(c.r-.5)))*smoothstep(.47,.72,b.g);
 vec3 bog=mix(vec3(.22,.31,.21),vec3(.35,.43,.25),marsh);
 bog=mix(bog,vec3(.12,.22,.22),channels*.53);bog*=.88+.25*d.b;
 vegetation=mix(vegetation,bog,wet*.78);
 vec3 sand=mix(vec3(.42,.33,.20),vec3(.69,.58,.37),regionVariation);
 float dunes=sin(dot(p,vec3(.76,.19,.65))*1900.+a.g*7.+b.g*2.5);
 sand*=.89+.16*a.b+.10*dunes*(1.-smoothstep(.25,.8,1900.*fp))+.09*d.g;
 base=mix(vegetation,sand,dry*.86);
 float exposed=smoothstep(.21,.72,h+shape.crest*.16-shape.valley*.04);
 vec3 rock=mix(vec3(.29,.27,.24),vec3(.57,.53,.46),.32+.48*b.b);
 rock*=.86+.24*c.b+.17*d.g+.12*fine.b;
 base=mix(base,rock,exposed*(.25+.75*mountain));
 float snowLine=.82-abs(p.y)*.37+(continent.g-.5)*.075;
 float snow=smoothstep(snowLine-.035,snowLine+.045,h+shape.crest*.075+(a.b-.5)*.045-shape.valley*.05);
 base=mix(base,vec3(.85,.89,.91)*(.92+.12*d.b),max(snow,ice*.93));
 return Ground(base,h,mountain,wet,forest,dry,(e.gb-.5)*32.);
}
vec3 waterAt(vec3 p,float distanceToLand,float lake,float fp){
 // Continuous gradient of distance, not displaced or blurred copies of land.
 // Lakes use their own palette and never fall back to deep ocean at the edge.
 vec4 n=band(p,103.,fp),micro=band(p,1901.,fp);
 float shelfWidth=mix(9.,17.,n.g),shallowWidth=mix(1.6,3.8,n.b);
 float shelf=exp(-distanceToLand/shelfWidth),shoreBlend=exp(-distanceToLand/shallowWidth);
 vec3 ocean=mix(vec3(.022,.071,.145),vec3(.035,.155,.217),shelf*.62);
 ocean=mix(ocean,vec3(.069,.285,.310),shoreBlend*.72);
 vec3 freshwater=mix(vec3(.048,.155,.225),vec3(.087,.245,.264),exp(-distanceToLand/mix(1.1,2.6,n.g))*.48);
 vec3 sea=mix(ocean,freshwater,lake);
 return sea*(.95+.10*n.r+.025*(micro.b-.5));
}
`;
