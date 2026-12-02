export const terrainGLSL=`// All detail bands are anchored in planetary space; no zoom-dependent reseeding.
vec3 terrainFrame(vec3 p){return mat3(.36,.80,-.48,-.80,.52,.30,.48,.30,.82)*p;}
vec4 noiseVolumeAt(vec3 q){vec3 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return textureLod(detailVolume,(i+f+.5)/64.,0.);}
vec4 band(vec3 p,float frequency,float fp){float fade=smoothstep(.22,.82,frequency*fp);if(fade>=.999)return vec4(.5);return mix(noiseVolumeAt(terrainFrame(p)*frequency),vec4(.5),fade);}
vec4 featureBand(vec3 p,float frequency,float fp){float fade=smoothstep(.12,.48,frequency*fp);if(fade>=.999)return vec4(.23,.55,.5,.44);return mix(textureLod(featureVolume,terrainFrame(p)*(frequency/8.),0.),vec4(.23,.55,.5,.44),fade);}
float ridge(float v){return 1.-abs(2.*v-1.);}
float shoreDistance(vec2 t){return (textureLod(visualCoast,t,0.).r*2.-1.)*32.;}
float shoreUnits(vec2 t){return shoreDistance(t)*4096./float(textureSize(surface,0).x);}
// Perturb the source sampling coordinates once. The same coordinates determine
// land, lake identity and signed shore distance, so no displaced water copies exist.
// Amplitudes are in source texels; detailed source data alone receives refinement.
vec2 naturalShoreUV(vec3 p,vec2 t,float fp,float sourceShore){
 vec2 sz=vec2(textureSize(surface,0));
 if(sz.x<4096.||abs(sourceShore)>4.)return t;
 float influence=1.-smoothstep(2.,4.,abs(sourceShore));
 vec3 q=p+(band(p,111.,fp).rgb-.5)*.0025;
 vec2 offset=(band(q,489.,fp).rg-.5)*2.25
            +(band(q,1517.,fp).gb-.5)*1.15
            +(band(q,4787.,fp).rg-.5)*.52
            +(band(p,15121.,fp).ba-.5)*.22
            +(band(p,47981.,fp).rg-.5)*.085;
 return t+offset*influence/sz;
}
struct ReliefShape{float height;float crest;float valley;};
// Smooth, directional ridges and drainage-like incision. No Voronoi/cell
// features enter the elevation field. Finer octaves follow the main ridge.
float crestProfile(float value){float r=2.*value-1.;return exp(-5.5*r*r);}
float ridgeBand(float value,float freq,float fp){
 return mix(crestProfile(value),.46,smoothstep(.22,.82,freq*fp));
}
ReliefShape shapeAt(vec3 p,float fp,float mountain){
 // Slowly varying directional warp organizes the ridges into curved chains.
 vec4 warp=band(p,28.,fp);
 vec3 q=p+(warp.rgb-.5)*.023;
 vec3 along=normalize(vec3(.58,.23,.78));
 vec3 r=q-along*dot(q,along)*.55;
 vec4 a=band(r,73.,fp);
 vec3 branch=r+(a.gba-.5)*.010;
 vec4 b=band(branch,219.,fp);
 vec3 spur=branch+(b.gba-.5)*.0032;
 vec4 c=band(spur,659.,fp),d=band(spur+vec3(.011,.023,.037),1979.,fp);
 vec4 e=band(spur+vec3(.041,.013,.017),5939.,fp);
 float mainCrest=ridgeBand(a.r,73.,fp);
 float sideCrest=ridgeBand(b.r,219.,fp);
 float minorCrest=ridgeBand(c.r,659.,fp);
 float foothills=smoothstep(.12,.75,mainCrest);
 float drainage=(1.-ridgeBand(b.b,219.,fp))*(.35+.65*(1.-sideCrest));
 float incision=drainage*ridgeBand(c.g,659.,fp);
 float relief=(mainCrest-.46)*.145
             +(sideCrest-.46)*.076*(.27+.73*foothills)
             +(minorCrest-.46)*.027*(.20+.80*sideCrest)
             -(incision-.22)*.028
             +(ridgeBand(d.r,1979.,fp)-.46)*.009*(.3+.7*minorCrest)
             +(ridgeBand(e.r,5939.,fp)-.46)*.0027;
 // Lowland hills have a different, softly rounded profile.
 float rolling=(a.b-.5)*.023+(b.g-.5)*.010+(c.b-.5)*.003+(d.b-.5)*.0012;
 float strength=smoothstep(.08,.80,mountain);
 return ReliefShape(rolling*(1.-.62*strength)+relief*strength,
  clamp(mainCrest*.57+sideCrest*.30+minorCrest*.13,0.,1.),incision);
}
struct Ground{vec3 color;float height;float rugged;float wet;float forest;float dry;vec2 slope;};
Ground groundAt(vec3 p,vec2 t,float fallback,float fp){
 vec4 color=textureLod(visualColor,t,0.),e=textureLod(visualHeight,t,0.);
 vec3 base=color.a>.008?color.rgb/color.a:vec3(.29,.35,.24);
 vec4 climate=color.a>.008?clamp(textureLod(visualClimate,t,0.)/color.a,0.,1.):vec4(.15,.1,.1,0.);
 float broad=e.a>.008?e.r/e.a:fallback;
 float mountain=smoothstep(.15,.67,broad),forest=climate.r,dry=climate.g,wet=climate.b,ice=climate.a;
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
 float exposed=smoothstep(.29,.76,h+shape.crest*.095-shape.valley*.09);
 vec3 rock=mix(vec3(.29,.27,.24),vec3(.57,.53,.46),.32+.48*b.b);
 rock*=.91+.15*c.b+.08*d.g+.06*fine.b;
 // Weathered rock and vegetation follow major drainage rather than speckled bumps.
 base=mix(base,base*vec3(.79,.90,.77),shape.valley*mountain*.30);
 base=mix(base,rock,exposed*(.25+.75*mountain));
 float snowLine=.82-abs(p.y)*.37+(continent.g-.5)*.075;
 float snow=smoothstep(snowLine-.040,snowLine+.055,h+shape.crest*.048+(a.b-.5)*.030-shape.valley*.085);
 base=mix(base,vec3(.85,.89,.91)*(.92+.12*d.b),max(snow,ice*.93));
 // Local material refinement inherits the regional base and relief. It adds
 // bounded contrast only, never an independent height map or new cell pattern.
 float local=1.-smoothstep(.000010,.000050,fp);
 if(local>.001){
  vec4 textureA=band(p+vec3(.12,.03,.07),9533.,fp);
  vec4 textureB=band(p+vec3(.05,.17,.02),31211.,fp);
  vec4 textureC=band(p,97319.,fp);
  float meadow=smoothstep(.30,.74,.52*textureA.g+.34*textureB.r+.14*textureC.g);
  float canopyGap=smoothstep(.53,.78,.52*textureA.b+.48*textureB.g);
  float forestTexture=(.66+.65*textureB.b+.20*(textureC.r-.5))*(1.-.23*canopyGap);
  float grassTexture=.90+.21*meadow+.12*(textureC.b-.5);
  float rockTexture=.94+.13*(textureA.r-.5)+.10*(textureB.g-.5)+.07*(textureC.a-.5);
  float reeds=smoothstep(.29,.72,.57*textureA.a+.30*textureB.b+.13*textureC.g);
  float marshTexture=.76+.40*reeds+.14*(textureC.r-.5);
  float contrast=mix(grassTexture,forestTexture,density);
  contrast=mix(contrast,marshTexture,wet*.82);
  contrast=mix(contrast,rockTexture,smoothstep(.25,.70,exposed)*mountain);
  contrast=mix(contrast,.97+.06*textureB.r,max(snow,ice));
  base*=mix(1.,contrast,local*.88);
  base=mix(base,base*vec3(.81,.92,.78),wet*local*smoothstep(.42,.74,textureA.g)*.22);
  // Fine mineral and vegetation tones, not geometric embossing.
  vec3 warmth=vec3(.028,.012,-.018)*(textureA.r-.5);
  base+=warmth*local*(1.-max(snow,ice))*(.4+.6*dry);
 }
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
