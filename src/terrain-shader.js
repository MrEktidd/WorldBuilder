import {BASE_WEIGHT,BROAD_WEIGHT,MOUNTAIN_START,MOUNTAIN_END} from './terrain-camera.js';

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
 if(abs(sourceShore)>4.)return t;
 float influence=1.-smoothstep(2.,4.,abs(sourceShore));
 vec3 q=p+(band(p,111.,fp).rgb-.5)*.0025;
 vec2 offset=(band(q,489.,fp).rg-.5)*2.25
            +(band(q,1517.,fp).gb-.5)*1.15
            +(band(q,4787.,fp).rg-.5)*.52
            +(band(p,15121.,fp).ba-.5)*.22
            +(band(p,47981.,fp).rg-.5)*.085;
 // Overview cells cover much more ground. Limit their sculpted shore scallops
 // to a small fraction of one source texel.
 float amplitude=mix(.24,1.,smoothstep(512.,4096.,sz.x));
 return t+offset*influence*amplitude/sz;
}
struct ReliefShape{float height;float crest;float valley;};
float crestProfile(float value){
 float centered=(value-.5)*2.;
 return exp(-6.9*centered*centered);
}
float ridgeBand(float value,float freq,float fp){
 return mix(crestProfile(value),.42,smoothstep(.22,.82,freq*fp));
}
float landscapeBase(vec2 t,float fallback){
 vec4 fine=textureLod(visualHeight,t,0.),broad=textureLod(visualHeight,t,1.35);
 float local=fine.a>.008?fine.r/fine.a:fallback;
 return ${BASE_WEIGHT}*mix(local,broad.a>.008?broad.r/broad.a:local,${BROAD_WEIGHT});
}
float mountainStrength(float elevation){return smoothstep(${MOUNTAIN_START},${MOUNTAIN_END},elevation);}

ReliefShape shapeAt(vec3 p,float fp,float mountain){
 // Large folds organize slopes into chains. Their finer ridges follow the
 // same warped axes, with opposing drainages between the spurs.
 vec4 warp=band(p,22.,fp);
 vec3 q=p+(warp.rgb-.5)*.027;
 vec3 axis=normalize(vec3(.46,.32,.81)+(warp.gbr-.5)*.82);
 vec3 aligned=q-axis*dot(q,axis)*.63;
 vec4 fold=band(aligned,63.,fp);
 vec3 branch=aligned+(fold.bga-.5)*.012;
 vec4 spur=band(branch,191.,fp);
 vec3 detail=branch+(spur.gbr-.5)*.0035;
 vec4 ravines=band(detail,487.,fp),ribs=band(detail+vec3(.03,.06,.09),1237.,fp);
 vec4 fine=band(q+vec3(.11,.03,.07),2963.,fp);

 float divide=ridgeBand(fold.r,63.,fp),buttress=ridgeBand(spur.g,191.,fp);
 float spurCrest=ridgeBand(ravines.r,487.,fp);
 float tier=smoothstep(.21,.85,divide);
 float basin=(1.-divide)*(.37+.63*(1.-buttress));
 float gully=ridgeBand(ravines.g,487.,fp)*(1.-.74*spurCrest)*(.26+.74*buttress);
 float incision=clamp(basin*.73+gully*.47,0.,1.);
 float alpine=.195*(divide-.49)+.104*(buttress-.48)*(.37+.63*tier)
    +.039*(spurCrest-.48)*(.39+.61*buttress)-.112*incision
    +.015*(ridgeBand(ribs.r,1237.,fp)-.48)*(.44+.56*spurCrest)
    +.006*(fine.a-.5);
 // A lower-frequency succession of rounded hills extends past the range.
 float rolling=(warp.r-.5)*.032+(fold.b-.5)*.064+(spur.a-.5)*.031+(ravines.b-.5)*.009;
 float relief=mix(rolling,alpine,mountain);
 return ReliefShape(clamp(relief,-.25,.27),.56*divide+.30*buttress+.14*spurCrest,incision);
}

float forestCoverage(vec3 p,float height,float climateForest,float grade,float fp){
 if(vegetation==0||climateForest<.07)return 0.;
 vec4 region=band(p,91.,fp);
 vec3 warp=p+(region.rgb-.5)*.0045;
 vec4 stand=band(warp,349.,fp),edge=band(warp,1133.,fp);
 float suit=1.08*climateForest+.97*(region.g-.5)+.86*(stand.b-.5)+.40*(edge.r-.5);
 float treeLine=.50-.16*abs(p.y)+.10*(region.r-.5);
 return smoothstep(.49,.86,suit)*(1.-smoothstep(treeLine-.13,treeLine+.067,height))
  *(1.-smoothstep(.46,.56,height))*(1.-smoothstep(.28,.68,grade))*(1.-.86*smoothstep(.52,.73,.67*stand.r+.33*region.r));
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
 float broad=landscapeBase(t,sourceHeight);
 float mountain=mountainStrength(broad);
 float dry=climate.g,wet=climate.b,ice=climate.a;
 ReliefShape shape=shapeAt(p,fp,mountain);
 float h=clamp(broad+shape.height,0.,1.);
 vec2 slope=(e.gb-.5)*32.;
 vec4 climateNoise=band(p,21.,fp);
 vec4 region=band(p,101.,fp);
 vec3 warped=p+(region.rgb-.5)*.0024;
 vec4 district=band(warped,421.,fp),detailPatch=band(warped,1531.,fp),grain=band(p,5939.,fp);
 vec4 fine=band(p,21973.,fp);

 // Canopy carpets share the geometry's stand mask. Fine lobes shade the
 // canopy as a surface and fade into the same stand color from orbit.
 float forest=forestCoverage(p,h,climate.r,length(slope)*.028,fp);
 float meadow=smoothstep(.23,.76,.49*district.g+.30*detailPatch.g+.21*grain.b);
 vec3 grass=biome*mix(vec3(.94,1.04,.86),vec3(1.43,1.37,.88),meadow);
 grass=mix(grass,vec3(.49,.44,.245),climateNoise.b*dry*.45);
 grass*=.91+.19*grain.g+.087*(fine.r-.5);
 vec3 ground=grass;
 float canopy=0.;
 if(forest>.001){
  vec4 lobes=featureBand(warped,2640.,fp),crown=featureBand(p+vec3(.04,.09,.03),10570.,fp);
  float lobeDetail=1.-smoothstep(.12,.48,2640.*fp),crownDetail=1.-smoothstep(.12,.48,10570.*fp);
  canopy=mix(.54,lobes.g,lobeDetail);
  float gaps=mix(.2,1.-smoothstep(.027,.19,lobes.a),lobeDetail);
  vec3 low=mix(vec3(.056,.144,.073),vec3(.065,.141,.113),clamp(wet*.64+abs(p.y)*.54,0.,1.));
  vec3 high=mix(vec3(.322,.391,.150),vec3(.167,.324,.205),clamp(wet*.67+abs(p.y)*.58,0.,1.));
  vec3 woods=mix(low,high,smoothstep(.25,.81,.45*canopy+.31*district.g+.24*detailPatch.b));
  woods*=.82+.38*canopy-.26*gaps;
  woods*=mix(1.,.78+.50*crown.g+.24*(crown.b-.5),crownDetail*.93);
  ground=mix(grass,woods,forest*.97);
 }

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
 float exposed=smoothstep(.22,.67,h+shape.crest*.15+slopeExposure-.045*shape.valley);
 float rock=exposed*(.44+.56*mountain);
 float bedding=dot(p,vec3(.44,.80,.27))*1720.+h*43.+district.r*3.0+region.g*4.;
 float stratum=(sin(bedding)+.45*sin(bedding*2.71))*(1.-smoothstep(.20,.80,2580.*fp));
 float talus=smoothstep(.25,.70,.45*district.r+.38*detailPatch.g+.17*grain.r);
 vec3 stone=mix(vec3(.192,.208,.226),vec3(.57,.489,.393),talus);
 stone=mix(stone,biome*.73,.16);
 stone=geologyTint(p,stone);
 stone*=.96+.17*stratum+.24*(detailPatch.r-.5)+.22*(grain.b-.5)+.13*(fine.g-.5);
 stone*=1.-.20*smoothstep(.32,.78,shape.valley);
 ground=mix(ground,stone,rock);
 if(landforms==1){
  float salt=dry*(1.-smoothstep(.038,.105,h))*(1.-smoothstep(1.,6.,length(slope)));
  salt*=smoothstep(.53,.71,.65*district.a+.35*region.r);
  float crust=(.89+.18*grain.a+.11*(fine.r-.5));
  ground=mix(ground,vec3(.78,.745,.62)*crust,salt*.89);
 }

 vec2 temperature=textureLod(visualTemperature,t,0.).rg;
 float degrees=temperature.r/max(temperature.g,.001)*255.-81.;
 float climateLine=mix(.38,.81,smoothstep(-13.,25.,degrees));
 float snowLine=mix(.745-abs(p.y)*.32,climateLine,smoothstep(.16,.67,temperature.g))+(climateNoise.g-.5)*.085;
 // Wind strips exposed crests and leaves snow in sheltered channels.
 float drift=(detailPatch.g-.5)*.043+(grain.a-.5)*.020;
 float snow=smoothstep(snowLine-.035,snowLine+.042,h+.13*shape.valley-.040*shape.crest+drift);
 snow=max(snow,(1.-smoothstep(-24.,-11.,degrees))*smoothstep(.27,.83,temperature.g)*smoothstep(.15,.32,h));
 snow=max(snow,ice*.94);
 float snowWind=sin(dot(p,vec3(.63,.20,.75))*7900.+detailPatch.b*3.)*(1.-smoothstep(.22,.82,7900.*fp));
 vec3 snowColor=mix(vec3(.58,.69,.79),vec3(.96,.974,.955),.62+.36*talus);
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
float materialDetail(vec3 p,vec3 normal,Ground g,float slope,vec3 dpdx,vec3 dpdy,float fp){
 float strength=1.-smoothstep(.00055,.00195,fp);
 if(photoMask==0||strength<.002)return 1.;
 vec3 q=terrainFrame(p),dx=terrainFrame(dpdx),dy=terrainFrame(dpdy);
 vec3 axis=pow(abs(normalize(terrainFrame(normal))),vec3(5.));
 axis/=axis.x+axis.y+axis.z;
 float mineral=clamp(g.rock+(.14+slope*.66)*g.rugged,0.,1.)*(1.-g.snow);
 float face=(photoMask&8)!=0?smoothstep(.095,.46,slope):0.;
 float dry=g.dry*(1.-mineral)*(1.-g.snow);
 float turf=(1.-g.dry)*(1.-mineral)*(1.-g.snow)*(1.-g.wet*.55)*(1.-g.forest*.94);
 float value=0.;
 if((photoMask&1)!=0&&turf>.025)value+=photoSample(q,dx,dy,axis,0.,153.)*turf*.66;
 if((photoMask&2)!=0&&mineral*(1.-face)>.025)value+=photoSample(q,dx,dy,axis,1.,124.)*mineral*(1.-face)*1.08;
 if((photoMask&4)!=0&&dry>.025)value+=photoSample(q,dx,dy,axis,2.,173.)*dry*.92;
 if((photoMask&8)!=0&&mineral*face>.025)value+=photoSample(q,dx,dy,axis,3.,175.)*mineral*face*1.38;
 if((photoMask&16)!=0&&g.snow>.025)value+=photoSample(q,dx,dy,axis,4.,220.)*g.snow*.74;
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
