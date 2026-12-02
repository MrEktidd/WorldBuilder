// Shared by terrain vertices, camera probes and the close water material.
export const riverTerrainGLSL=`
vec3 riverTangent(vec3 p,vec2 direction){
 vec3 east=normalize(vec3(p.z+1e-8,0.,-p.x));
 return east*direction.x-cross(p,east)*direction.y;
}
float riverMetresPerTexel(){return planetRadiusM/RIVER_TEXELS_PER_RADIAN;}
const vec2 RIVER_TERRACE=vec2(.86,1.58);
float channelHeight(vec3 p,vec2 t,float fp,float height,float shore,float datum){
 // The same footprint reaches adjoining rings at shared vertices.
 // Narrow channels fade from displacement while their geometry is sub-grid.
 float footprint=fp*RIVER_TEXELS_PER_RADIAN;
 if(rivers==0||localDetailGain<=.15||shore<=.025||footprint>.96)return height;
 RiverSample r=sampleRiver(t);
 if(r.valid<.5||r.edge>=r.halfWidth*1.45)return height;
 float resolved=1.-smoothstep(.42,1.25,footprint/r.halfWidth);
 float lod=resolved*smoothstep(.15,.92,localDetailGain)*smoothstep(.025,.31,shore);
 if(lod<.001)return height;
 float x=1.+r.edge/r.halfWidth;
 float width=r.halfWidth*riverMetresPerTexel();
 float depth=clamp(pow(width,.74)*.89,1.8,74.)/planetRadiusM;
 // Lower the valley around the waterline and grade the final few metres
 // across the channel to the same elevation as its centreline.
 float shoulder=1.-smoothstep(.88,2.45,x);
 float cut=height-depth*shoulder*.32;
 float terrace=1.-smoothstep(RIVER_TERRACE.x,RIVER_TERRACE.y,x);
 if(terrace>.001){
  float cosine=length(p.xz);
  vec2 offset=r.toCenter*vec2(cosine/max(.12,cosine),1.);
  vec3 center=normalize(p+riverTangent(p,offset)/RIVER_TEXELS_PER_RADIAN);
  float centerShore,centerDatum;
  // Filter terrain roughness across the width of the reach. In the wetted
  // core this is the water level, so it can also fill small local hollows.
  float stageFootprint=clamp(width*2.7,24.,440.)/planetRadiusM;
  float centerHeight=baseDisplacement(center,uv(center),stageFootprint,centerShore,centerDatum);
  float stage=max(centerDatum,centerHeight-depth);
  float pool=1.-smoothstep(.92,1.11,x);
  cut=mix(cut,mix(min(cut,stage),stage,pool),terrace);
 }
 return mix(height,max(datum,cut),lod);
}
`;

// The near material uses continuous downstream coordinates. The octave
// frequencies share the same period as the atlas, including at the dateline.
export const riverWaterGLSL=`
vec3 riverCurrent(RiverSample r,float fp,float time,float day){
 float footprint=fp*RIVER_TEXELS_PER_RADIAN;
 float water=(1.-smoothstep(-footprint*.75,footprint*.75,r.edge))
             *smoothstep(.42,1.55,r.halfWidth/max(footprint,.00015));
 if(water<.001)return vec3(0.);
 // A broad pattern survives farther zoom levels than the close ripple normals.
 float metres=riverMetresPerTexel();
 float desired=max(48.,max(r.halfWidth*metres*.68,fp*planetRadiusM*3.));
 float frequency=exp2(round(log2(max(8.,metres/desired))));
 float across=dot(r.toCenter,vec2(-r.direction.y,r.direction.x))/r.halfWidth;
 float along=mod(r.along,RIVER_PHASE_PERIOD)*frequency-time*.29;
 vec2 pattern=noiseVolumeAt(vec3(along+across*.24,across*2.7,11.37)).rg;
 float streak=smoothstep(.39,.79,pattern.r*.79+pattern.g*.21);
 return vec3(.18,.28,.25)*(streak-.21)*water*mix(.20,1.,day);
}
vec3 riverBankNormal(vec3 p,RiverSample r,vec3 groundNormal,float drop){
 if(r.valid<.5||abs(drop)*planetRadiusM<.08||r.edge>=r.halfWidth*1.4)return groundNormal;
 float x=1.+r.edge/r.halfWidth;
 float fraction=clamp((x-RIVER_TERRACE.x)/(RIVER_TERRACE.y-RIVER_TERRACE.x),0.,1.);
 float terrace=1.-smoothstep(RIVER_TERRACE.x,RIVER_TERRACE.y,x);
 float shoulder=1.-smoothstep(.88,2.45,x);
 float bankSlope=(6.*fraction*(1.-fraction)/(RIVER_TERRACE.y-RIVER_TERRACE.x)+.20*shoulder)
                *drop*RIVER_TEXELS_PER_RADIAN/(r.halfWidth*max(.39,terrace));
 vec3 outward=-toLocal(riverTangent(p,r.toCenter))/max(length(r.toCenter),.001);
 // Shade the smooth cross-section independently of the triangle normals so
 // coarse rings cannot leave sawtooth lighting along an otherwise soft bank.
 return normalize(groundNormal-outward*clamp(bankSlope,-1.7,1.7));
}
float riverMaterialLOD(RiverSample r,float fp,float shore){
 float pixels=r.halfWidth/max(.00015,fp*RIVER_TEXELS_PER_RADIAN);
 return smoothstep(.9,4.1,pixels)*smoothstep(.04,.76,localDetailGain)*smoothstep(.015,.23,shore);
}
vec3 shadeChannel(vec3 land,vec3 p,RiverSample r,vec3 normal,vec3 radial,vec3 ray,vec3 light,
                  vec3 terrainLight,float fp,float wet,float time,float day,float visibility){
 float metres=riverMetresPerTexel(),width=r.halfWidth*metres,fpM=fp*planetRadiusM;
 float x=1.+r.edge/r.halfWidth;
 vec4 bankShape=localBand(p,max(32.,width*.53),fp);
 vec4 grit=localBand(p,max(2.,width*.032),fp);
 float outline=x+(bankShape.r-.5)*.19+(grit.b-.5)*.060;
 float aa=clamp(fpM/max(width,.1)*.82,.012,.70);
 float water=1.-smoothstep(1.-aa,1.+aa,outline);
 float gravel=(1.-smoothstep(1.10,1.31+bankShape.g*.46,outline))*(.53+.40*bankShape.r);
 float damp=1.-smoothstep(.98,1.10+bankShape.b*.19,outline);
 vec3 pebbles=mix(vec3(.25,.209,.142),vec3(.47,.417,.30),smoothstep(.26,.70,grit.g));
 vec3 wetGravel=mix(pebbles,vec3(.197,.175,.127),damp*(.49+.33*wet));
 vec3 bank=mix(land,wetGravel,gravel*.85)*(1.-.24*damp);
 if(water<=.001)return bank*terrainLight;

 vec3 flow=normalize(toLocal(riverTangent(p,r.direction)));
 vec3 across=normalize(cross(flow,radial));
 float grade=clamp(dot(normal,flow),-.35,.86);
 float rapid=smoothstep(.07,.49,grade);
 float crossMetres=dot(r.toCenter,vec2(-r.direction.y,r.direction.x))*metres;
 float frequency=exp2(round(log2(max(16.,metres/21.))));
 float wavelength=metres/frequency;
 float speed=mix(1.9,5.8,rapid)*clamp(.74+width*.005,.78,1.62);
 float stream=(mod(r.along,RIVER_PHASE_PERIOD)*metres-time*speed)/wavelength;
 // Longitudinal streaks and shorter ripples advect at different speeds.
 float drift=sin(crossMetres/max(1.6,wavelength*.73))*.36;
 vec4 current=noiseVolumeAt(vec3(stream*.5+drift,crossMetres/max(1.,wavelength*.30),7.2));
 float coarse=1.-smoothstep(.26,1.10,fpM/max(.1,wavelength));
 vec4 ripples=noiseVolumeAt(vec3(stream*2.-time*.06,crossMetres/max(.7,wavelength*.82),19.7));
 float fine=1.-smoothstep(.12,.51,fpM/max(.1,wavelength));
 float eddy=1.-smoothstep(.28,.87,abs(outline-.57));
 vec3 surfaceNormal=normalize(radial+flow*(grade*.62+(ripples.r-.5)*fine*.24+(current.r-.5)*coarse*.10)
                        +across*((current.g-.5)*coarse*.25+(ripples.g-.5)*fine*.08));

 float shoal=smoothstep(.42,.99,outline+bankShape.b*.19);
 vec3 basin=mix(vec3(.035,.175,.182),vec3(.079,.263,.233),bankShape.a*.74);
 vec3 submerged=mix(pebbles*vec3(.63,.85,.77),vec3(.17,.38,.31),.62);
 vec3 channel=mix(basin,submerged,shoal*.78);
 channel*=.94+.15*(current.b-.5)*coarse+.12*(grit.r-.5)*shoal;
 channel*=sunlight==1?mix(vec3(.18,.27,.42),vec3(.74,.91,.93)*mix(.70,1.,visibility),day):vec3(1.);
 float fresnel=.035+.965*pow(1.-max(0.,dot(-ray,surfaceNormal)),4.7);
 vec3 reflection=skyColor(reflect(ray,surfaceNormal),light,day);
 if(atmosphere==1)channel=mix(channel,reflection,fresnel*(.59-.17*rapid)*mix(.68,1.,visibility));
 if(sunlight==1){
  float glint=max(0.,dot(reflect(-light,surfaceNormal),-ray));
  channel+=vec3(.95,.81,.57)*(pow(glint,25.)*.11+pow(glint,106.)*.44)*visibility*day;
 }
 float streak=smoothstep(.59,.85,current.a*.76+ripples.b*.24)*coarse;
 float broken=smoothstep(.44,.73,ripples.a)*fine;
 float riffles=(streak*.66+broken*.34)*(rapid*.84+eddy*(.11+shoal*.23))*smoothstep(.03,.78,bankShape.r);
 float lip=(1.-smoothstep(.026,.125,abs(outline-.94)))*streak*(.12+.38*rapid);
 channel=mix(channel,vec3(.72,.84,.78)*mix(.18,1.,day),clamp(riffles+lip,0.,.72));
 return mix(bank*terrainLight,channel,water);
}
`;
