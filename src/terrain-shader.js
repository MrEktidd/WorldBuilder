import {BASE_WEIGHT,BROAD_WEIGHT,MOUNTAIN_START,MOUNTAIN_END,HILL_GAIN,ALPINE_GAIN} from './terrain-camera.js';
import {detailReliefGLSL} from './relief-detail.js';

export const terrainNoiseGLSL=`// All detail bands are anchored in planetary space; no zoom-dependent reseeding.
vec3 terrainFrame(vec3 p){return mat3(.36,.80,-.48,-.80,.52,.30,.48,.30,.82)*p;}
vec4 noiseVolumeAt(vec3 q){vec3 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return textureLod(detailVolume,(i+f+.5)/64.,0.);}
vec4 band(vec3 p,float frequency,float fp){float fade=smoothstep(.22,.82,frequency*fp);if(fade>=.999)return vec4(.5);return mix(noiseVolumeAt(terrainFrame(p)*frequency),vec4(.5),fade);}
`;

export const terrainGLSL=`${terrainNoiseGLSL}
float shoreDistance(vec2 t){return (textureLod(visualCoast,t,0.).r*2.-1.)*32.;}
float shoreUnits(vec2 t){return shoreDistance(t)*4096./float(textureSize(surface,0).x);}
// Perturb the source sampling coordinates once. The same coordinates determine
// land, lake identity and signed shore distance, so no displaced water copies exist.
// Amplitudes are in source texels; detailed source data alone receives refinement.
vec2 shorelineOffset(vec3 p,float fp){
 vec3 q=p+(band(p,111.,fp).rgb-.5)*.0025;
 return (band(q,489.,fp).rg-.5)*2.25
            +(band(q,1517.,fp).gb-.5)*1.15
            +(band(q,4787.,fp).rg-.5)*.52
            +(band(p,15121.,fp).ba-.5)*.22
            +(band(p,47981.,fp).rg-.5)*.085;
}
vec2 naturalShoreUV(vec3 p,vec2 t,float fp,float sourceShore){
 vec2 sz=vec2(textureSize(surface,0));
 if(abs(sourceShore)>4.)return t;
 float influence=1.-smoothstep(2.,4.,abs(sourceShore));
 vec2 offset=shorelineOffset(p,fp);
 // Overview cells cover much more ground. Limit their sculpted shore scallops
 // to a small fraction of one source texel.
 float amplitude=mix(.24,1.,smoothstep(512.,4096.,sz.x));
 return t+offset*influence*amplitude/sz;
}
struct ReliefShape{float height;float crest;float valley;};
${detailReliefGLSL}
float landscapeBase(vec2 t,float fallback){
 vec4 fine=textureLod(visualHeight,t,0.),broad=textureLod(visualHeight,t,1.35);
 float local=fine.a>.008?fine.r/fine.a:fallback;
 return ${BASE_WEIGHT}*mix(local,broad.a>.008?broad.r/broad.a:local,${BROAD_WEIGHT});
}
float mountainStrength(float elevation){return smoothstep(${MOUNTAIN_START},${MOUNTAIN_END},elevation);}

ReliefShape shapeAt(vec3 p,float fp,float mountain){
 // The source landscape sets where mountains occur. The shared elevation
 // atlas supplies ridge profiles and valleys within that broad shape.
 vec2 detail=reliefFromAtlas(p,fp);
 float crest=smoothstep(.02,.77,detail.r);
 float valley=smoothstep(-.03,.71,-detail.r);
 float height=mix(detail.g*${HILL_GAIN},detail.r*${ALPINE_GAIN},mountain);
 return ReliefShape(height,crest,valley);
}

float forestCoverage(vec3 p,float height,float climateForest,float grade,float fp){
 if(vegetation==0||climateForest<.10)return 0.;
 vec4 region=band(p,52.,fp);
 vec3 warp=p+(region.rgb-.5)*.0038;
 vec4 stand=band(warp,221.,fp),edge=band(warp,853.,fp);
 float suit=.99*climateForest+.78*(region.g-.5)+1.05*(stand.b-.5)+.24*(edge.r-.5);
 float treeLine=.55-.23*abs(p.y)+.06*(region.r-.5);
 return smoothstep(.49,.78,suit)*(1.-smoothstep(treeLine-.16,treeLine+.025,height))
  *(1.-smoothstep(.32,.70,grade))*(1.-.95*smoothstep(.495,.685,.76*stand.r+.24*region.r));
}
struct Ground{
 vec3 color;
 float height;
 float rugged;
 float wet;
 float dry;
 float rock;
 float forest;
 float coolForest;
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

 // Forest cover works at stand scale. Aerial photographs supply the
 // close canopy texture without drawing or shading individual meshes.
 float forest=forestCoverage(p,h,climate.r,length(slope)*.027,fp);
 float meadow=smoothstep(.27,.73,.45*district.g+.35*detailPatch.g+.20*grain.b);
 vec3 grass=biome*mix(vec3(1.06,1.04,.91),vec3(1.43,1.32,.95),meadow);
 grass=mix(grass,vec3(.49,.44,.245),climateNoise.b*dry*.45);
 grass*=.94+.13*grain.g+.07*(fine.r-.5);
 float cool=clamp(abs(p.y)*.73+climate.r*.18-wet*.30,0.,1.);
 float canopy=.56;
 vec3 ground=grass;
 if(forest>.001){
  canopy=.36+.37*detailPatch.r+.27*grain.b;
  vec3 shaded=mix(vec3(.116,.190,.094),vec3(.081,.151,.112),cool);
  vec3 sunlit=mix(vec3(.322,.381,.169),vec3(.22,.321,.198),cool);
  vec3 woods=mix(shaded,sunlit,smoothstep(.26,.73,.66*district.g+.21*detailPatch.b+.13*canopy));
  woods*=.88+.29*canopy;
  ground=mix(grass,woods,forest*.96);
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

 // Bedrock follows broad exposure and mineral variation. The surface
 // luminance comes from photography and lighting instead of height bands.
 float exposed=smoothstep(.27,.71,h+shape.crest*.075+length(slope)*.009);
 float rock=exposed*(.40+.60*mountain);
 float talus=smoothstep(.28,.68,.62*district.r+.38*detailPatch.g);
 vec3 stone=mix(vec3(.238,.258,.283),vec3(.60,.543,.467),talus);
 stone=geologyTint(p,mix(stone,biome*.76,.1));
 stone*=.93+.16*detailPatch.r+.12*(grain.b-.5);
 ground=mix(ground,stone,rock);
 if(landforms==1){
  float salt=dry*(1.-smoothstep(.038,.105,h))*(1.-smoothstep(1.,6.,length(slope)));
  salt*=smoothstep(.53,.71,.65*district.a+.35*region.r);
  float crust=(.89+.18*grain.a+.11*(fine.r-.5));
  ground=mix(ground,vec3(.78,.745,.62)*crust,salt*.89);
 }

 vec2 temperature=textureLod(visualTemperature,t,0.).rg;
 float degrees=temperature.r/max(temperature.g,.001)*255.-81.;
 float climateLine=mix(.46,.85,smoothstep(-13.,25.,degrees));
 float snowLine=mix(.81-abs(p.y)*.34,climateLine,smoothstep(.16,.67,temperature.g))+(climateNoise.g-.5)*.085;
 // Wind strips exposed crests and leaves snow in sheltered channels.
 float drift=(district.g-.5)*.043+(detailPatch.a-.5)*.012;
 float snow=smoothstep(snowLine-.046,snowLine+.059,mix(broad,h,.59)+.058*shape.valley-.026*shape.crest+drift);
 snow=max(snow,(1.-smoothstep(-24.,-11.,degrees))*smoothstep(.27,.83,temperature.g)*smoothstep(.15,.32,h));
 snow=max(snow,ice*.94);
 vec3 snowColor=mix(vec3(.58,.69,.79),vec3(.96,.974,.955),.62+.36*talus);
 snowColor*=.91+.09*grain.b+.042*(fine.r-.5);
 ground=mix(ground,snowColor,snow);

 float shelter=clamp(shape.valley*mountain*.63+forest*(1.-canopy)*.25,0.,1.);
 return Ground(ground,h,mountain,wet,dry,rock,forest,cool,snow,shelter,slope);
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
 float woodland=g.forest*(1.-g.snow)*(1.-mineral);
 float evergreen=smoothstep(.16,.54,g.coolForest);
 if((photoMask&32)!=0&&woodland*(1.-evergreen)>.025)
  value+=photoSample(q,dx,dy,axis,5.,610.)*woodland*(1.-evergreen)*1.42;
 if((photoMask&64)!=0&&woodland*evergreen>.025)
  value+=photoSample(q,dx,dy,axis,6.,710.)*woodland*evergreen*1.34;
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
