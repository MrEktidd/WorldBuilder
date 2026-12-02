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
             -smoothstep(.12,.61,incision)*(1.-ridgeBand(d.g,1979.,fp))*.015
             +(ridgeBand(d.r,1979.,fp)-.46)*.009*(.3+.7*minorCrest)
             +(ridgeBand(e.r,5939.,fp)-.46)*.0027;
 // Lowland hills have a different, softly rounded profile.
 float rolling=(a.b-.5)*.023+(b.g-.5)*.010+(c.b-.5)*.003+(d.b-.5)*.0012;
 float strength=smoothstep(.08,.80,mountain);
 return ReliefShape(rolling*(1.-.62*strength)+relief*strength,
  clamp(mainCrest*.57+sideCrest*.30+minorCrest*.13,0.,1.),incision);
}
struct Ground{
 vec3 color;
 float height;
 float rugged;
 float wet;
 float dry;
 float rock;
 float forest;
 float snow;
 float shelter;
 vec2 slope;
};

Ground groundAt(vec3 p,vec2 t,float sourceHeight,float fp){
 vec4 color=textureLod(visualColor,t,0.),e=textureLod(visualHeight,t,0.);
 vec3 biome=color.a>.008?color.rgb/color.a:vec3(.29,.35,.24);
 vec4 climate=color.a>.008?clamp(textureLod(visualClimate,t,0.)/color.a,0.,1.):vec4(.15,.1,.1,0.);
 float broad=e.a>.008?mix(e.r/e.a,sourceHeight,.23):sourceHeight;
 float mountain=smoothstep(.13,.63,broad);
 float dry=climate.g,wet=climate.b,ice=climate.a;
 ReliefShape shape=shapeAt(p,fp,mountain);
 float h=broad+shape.height;
 vec2 slope=(e.gb-.5)*32.;
 vec4 climateNoise=band(p,21.,fp);
 vec4 region=band(p,101.,fp);
 vec3 warped=p+(region.rgb-.5)*.0024;
 vec4 district=band(warped,421.,fp),detailPatch=band(warped,1531.,fp),grain=band(p,5939.,fp);
 vec4 fine=band(p,21973.,fp);

 // Vegetation forms stands with clearings, with a finer crown pattern inside each stand.
 float clearing=smoothstep(.50,.72,.36*district.g+.46*detailPatch.b+.18*grain.r);
 float canopy=smoothstep(.28,.63,.49*region.g+.33*district.b+.18*detailPatch.g);
 float forest=clamp(climate.r*(.68+.68*canopy)*(1.-.62*clearing)*(1.-.84*smoothstep(.29,.78,h)),0.,1.);
 float meadow=smoothstep(.23,.76,.49*district.g+.30*detailPatch.g+.21*grain.b);
 vec3 grass=biome*mix(vec3(.83,1.04,.87),vec3(1.45,1.39,.89),meadow);
 grass=mix(grass,vec3(.48,.44,.265),climateNoise.b*dry*.45);
 grass*=.87+.24*grain.g+.12*(fine.r-.5);
 vec3 woods=mix(biome*vec3(.36,.55,.49),biome*vec3(.87,1.08,.82),canopy);
 vec4 groves=featureBand(warped,9800.,fp),crowns=featureBand(p+vec3(.04,.09,.03),52700.,fp);
 float groveDetail=1.-smoothstep(.12,.48,9800.*fp);
 float crownDetail=1.-smoothstep(.12,.48,52700.*fp);
 woods*=mix(1.,.64+.73*groves.g,groveDetail);
 woods*=mix(1.,.55+.93*crowns.g+.19*(crowns.b-.5),crownDetail);
 vec3 ground=mix(grass,woods,forest);

 float marsh=smoothstep(.31,.68,.56*district.a+.27*detailPatch.a+.17*grain.g);
 float runnels=(1.-smoothstep(.03,.17,abs(detailPatch.r-.5)))*smoothstep(.42,.70,district.g);
 vec3 bog=mix(vec3(.115,.205,.157),vec3(.408,.425,.224),marsh);
 bog=mix(bog,vec3(.067,.15,.144),runnels*.69)*(.86+.25*grain.b);
 ground=mix(ground,bog,wet*.87);

 // Directional dune trains and ripples use terrain coordinates and fade below a pixel.
 float dunePhase=dot(p,vec3(.72,.27,.62))*1680.+region.g*7.+district.r*2.;
 float dune=landforms==1?sin(dunePhase)*(1.-smoothstep(.24,.9,1680.*fp)):0.;
 float ripple=landforms==1?sin(dunePhase*7.13+grain.r)*(1.-smoothstep(.24,.9,11978.*fp)):0.;
 vec3 sand=mix(vec3(.40,.275,.155),vec3(.72,.553,.352),.36+.40*region.b+.24*district.g);
 sand*=.97+.19*dune+.07*ripple+.13*(grain.g-.5);
 ground=mix(ground,sand,dry*.91);

 // High slopes expose bedrock, with angular strata and debris in gullies.
 float slopeExposure=length(slope)*.009;
 float exposed=smoothstep(.22,.67,h+shape.crest*.18+slopeExposure-.10*shape.valley);
 float rock=exposed*(.44+.56*mountain);
 float stratum=sin(dot(p,vec3(.34,.87,.29))*2660.+h*65.+district.r*5.);
 stratum*=1.-smoothstep(.20,.80,2660.*fp);
 float talus=smoothstep(.25,.70,.45*district.r+.38*detailPatch.g+.17*grain.r);
 vec3 stone=mix(vec3(.192,.208,.226),vec3(.57,.489,.393),talus);
 stone=mix(stone,biome*.73,.16);
 stone=geologyTint(p,stone);
 stone*=.94+.15*stratum+.26*(detailPatch.r-.5)+.18*(grain.b-.5)+.13*(fine.g-.5);
 ground=mix(ground,stone,rock);
 if(landforms==1){
  float salt=dry*(1.-smoothstep(.038,.105,h))*(1.-smoothstep(1.,6.,length(slope)));
  salt*=smoothstep(.53,.71,.65*district.a+.35*region.r);
  float crust=(.89+.18*grain.a+.11*(fine.r-.5));
  ground=mix(ground,vec3(.78,.745,.62)*crust,salt*.89);
 }

 vec2 temperature=textureLod(visualTemperature,t,0.).rg;
 float degrees=temperature.r/max(temperature.g,.001)*255.-81.;
 float climateLine=mix(.39,.87,smoothstep(-13.,25.,degrees));
 float snowLine=mix(.81-abs(p.y)*.36,climateLine,smoothstep(.16,.67,temperature.g))+(climateNoise.g-.5)*.085;
 // Wind strips exposed crests and leaves snow in sheltered channels.
 float drift=(detailPatch.g-.5)*.043+(grain.a-.5)*.020;
 float snow=smoothstep(snowLine-.035,snowLine+.042,h+.06*shape.valley-.047*shape.crest+drift);
 snow=max(snow,(1.-smoothstep(-24.,-11.,degrees))*smoothstep(.27,.83,temperature.g)*smoothstep(.15,.32,h));
 snow=max(snow,ice*.94);
 float snowWind=sin(dot(p,vec3(.63,.20,.75))*7900.+detailPatch.b*3.)*(1.-smoothstep(.22,.82,7900.*fp));
 vec3 snowColor=mix(vec3(.53,.654,.748),vec3(.945,.959,.954),.62+.36*talus);
 snowColor*=.94+.061*snowWind+.14*grain.b+.065*(fine.r-.5);
 ground=mix(ground,snowColor,snow);

 float shelter=clamp(shape.valley*mountain*.63+forest*(1.-canopy)*.25,0.,1.);
 return Ground(ground,h,mountain,wet,dry,rock,forest,snow,shelter,slope);
}

// Two footprints sample the same locally bundled photos, with a rotated detail
// layer and smoothly weighted projections across the sphere.
mat2 materialRotation(){return mat2(.80,-.60,.60,.80);}
float materialProjection(vec2 p,vec2 dx,vec2 dy,float layer,float frequency){
 float broad=frequency*.16;
 mat2 turn=materialRotation()*frequency;
 float coarse=textureGrad(photographs,vec3(p*broad,layer),dx*broad,dy*broad).r;
 float detail=textureGrad(photographs,vec3(turn*p+vec2(.24,.71),layer),turn*dx,turn*dy).r;
 return (coarse-.5)*.45+(detail-.5)*.83;
}
float photoSample(vec3 p,vec3 dx,vec3 dy,vec3 weights,float layer,float frequency){
 float sampleValue=0.;
 if(weights.x>.002)sampleValue+=weights.x*materialProjection(p.yz,dx.yz,dy.yz,layer,frequency);
 if(weights.y>.002)sampleValue+=weights.y*materialProjection(p.zx,dx.zx,dy.zx,layer,frequency);
 if(weights.z>.002)sampleValue+=weights.z*materialProjection(p.xy,dx.xy,dy.xy,layer,frequency);
 return sampleValue;
}
float materialDetail(vec3 p,Ground g,float slope,vec3 dpdx,vec3 dpdy,float fp){
 float strength=1.-smoothstep(.00055,.00195,fp);
 if(photoMask==0||strength<.002)return 1.;
 vec3 q=terrainFrame(p),dx=terrainFrame(dpdx),dy=terrainFrame(dpdy);
 vec3 axis=pow(abs(normalize(q)),vec3(6.));
 axis/=axis.x+axis.y+axis.z;
 // Share a mineral layer between exposed rock and ice, with lower contrast in snow.
 float rock=clamp(g.rock+(.20+slope*.62)*g.rugged,0.,1.)*(1.-g.snow);
 float mineral=rock+g.snow*.28;
 float dry=g.dry*(1.-rock)*(1.-g.snow);
 float foliage=(1.-g.dry)*(1.-rock)*(1.-g.snow)*(1.-g.wet*.55);
 float value=0.;
 if((photoMask&1)!=0&&foliage>.025)value+=photoSample(q,dx,dy,axis,0.,153.)*foliage*.85;
 if((photoMask&2)!=0&&mineral>.025)value+=photoSample(q,dx,dy,axis,1.,113.)*mineral*.94;
 if((photoMask&4)!=0&&dry>.025)value+=photoSample(q,dx,dy,axis,2.,173.)*dry*.92;
 return 1.+clamp(value,-.42,.46)*strength;
}

vec3 waterAt(vec3 p,float distanceToLand,float lake,float fp,float time){
 vec4 shelfNoise=band(p,163.,fp),sediment=band(p,583.,fp),grain=band(p,2917.,fp);
 // The imported raster stores relative water elevations where available.
 vec4 s=textureLod(surface,uv(p),0.)*255.;
 float depth=mix(.48,clamp((19.-s.r)/19.,0.,1.),smoothstep(0.,2.,s.r)*(1.-smoothstep(.10,.45,s.b)));
 float shelf=exp(-distanceToLand/mix(7.,17.,shelfNoise.g))*(1.-.26*depth);
 float shoal=exp(-distanceToLand/mix(1.1,4.3,sediment.g))*(1.-.19*depth);
 float sedimentCloud=smoothstep(.29,.76,.68*sediment.r+.32*grain.b);
 vec3 ocean=mix(vec3(.014,.050,.119),vec3(.026,.151,.228),shelf*(.68+.19*shelfNoise.b));
 vec3 shallows=mix(vec3(.026,.259,.289),vec3(.12,.454,.427),sedimentCloud);
 ocean=mix(ocean,shallows,shoal*.82);
 vec3 freshwater=mix(vec3(.039,.135,.172),vec3(.149,.306,.264),shoal*(.50+.23*sedimentCloud));
 vec3 sea=mix(ocean,freshwater,lake);
 // Exposed ocean edges catch broken surf. Inland waters are calmer.
 float crest=.5+.5*sin(distanceToLand*25.-time*1.7+grain.r*4.+sediment.g*5.);
 float surfWidth=.15+.31*grain.g;
 float surf=(1.-smoothstep(.035,surfWidth,distanceToLand))*smoothstep(.45,.73,sediment.b*.45+grain.r*.55);
 surf*=1.-smoothstep(.00042,.0015,fp);
 sea=mix(sea,vec3(.56,.71,.69),surf*(1.-lake)*(.33+.47*crest));
 return sea*(.92+.14*shelfNoise.r+.08*(grain.a-.5));
}
vec3 waterWave(vec3 p,float fp,float lake,float time){
 vec3 flow=vec3(.00019,-.00004,.000089)*time;
 vec4 broad=band(p+flow,1777.,fp),ripples=band(p-flow*.33,10631.,fp);
 float phase=dot(p,vec3(.79,.35,.48))*4930.+broad.r*6.-time*1.35;
 float swell=cos(phase)*(1.-smoothstep(.24,.80,4930.*fp));
 vec3 wave=(broad.rgb-.5)*.064+(ripples.gbr-.5)*.048+vec3(.79,.35,.48)*swell*.024;
 return (wave-p*dot(p,wave))*mix(1.,.58,lake);
}
`;
