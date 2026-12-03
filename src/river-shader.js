import {RIVER_PHASE_PERIOD} from './river-geometry.js';

export const riverGLSL=`// Analytic distances to nearby vector segments; smooth width and anti-aliasing
// survive zooming, unlike an enlarged river raster.
const float RIVER_TEXELS_PER_RADIAN=4096./(2.*PI);
const float RIVER_PHASE_PERIOD=${RIVER_PHASE_PERIOD}.;
struct RiverSample {float edge;float halfWidth;float valid;vec2 direction;vec2 toCenter;float along;float stage;};
RiverSample emptyRiver(float valid){return RiverSample(100.,.01,valid,vec2(1.,0.),vec2(0.),0.,-1.);}
vec4 riverRecord(uint i){
 uint w=uint(textureSize(riverRecords,0).x);
 return texelFetch(riverRecords,ivec2(int(i%w),int(i/w)),0);
}
RiverSample sampleRiver(vec2 t){
 ivec2 sz=textureSize(riverGrid,0);
 if(sz.x==1)return emptyRiver(0.);
 vec2 tc=vec2(fract(t.x),clamp(t.y,0.,.999999));
 ivec2 tile=clamp(ivec2(tc*vec2(sz)),ivec2(0),sz-1);
 uvec2 bin=texelFetch(riverGrid,tile,0).rg;
 if(bin.y>128u)return emptyRiver(0.);
 if(bin.y==0u)return emptyRiver(1.);
 vec2 p=tc*vec2(4096.,2048.);
 float metric=max(.12,sin(PI*tc.y));
 float best=100.,width=.01,along=0.,at=0.;vec2 heading=vec2(1.,0.),offset=vec2(0.);
 uint closest=0u;
 for(int j=0;j<128;j++){
  if(uint(j)>=bin.y)break;
  uint i=(bin.x+uint(j))*3u;vec4 line=riverRecord(i),w=riverRecord(i+1u);
  // Shift entire segment to the copy nearest the query (dateline safe).
  float shift=round((p.x-(line.x+line.z)*.5)/4096.)*4096.;
  vec2 a=(line.xy+vec2(shift,0.)-p)*vec2(metric,1.);
  vec2 b=(line.zw+vec2(shift,0.)-p)*vec2(metric,1.);
  vec2 d=b-a;float u=clamp(-dot(a,d)/max(dot(d,d),1e-10),0.,1.);
  vec2 toCenter=a+u*d;
  float radius=mix(w.x,w.y,u),edge=length(toCenter)-radius;
  if(edge<best){best=edge;width=radius;heading=d/max(length(d),1e-5);offset=toCenter;along=w.z+w.w*u;closest=i+2u;at=u;}
 }
 vec2 levels=closest==0u?vec2(-1.):riverRecord(closest).xy;
 return RiverSample(best,width,1.,heading,offset,along,mix(levels.x,levels.y,at));
}
vec3 shadeRiver(vec3 ground,vec3 p,RiverSample r,float fp,float rugged,float wet){
 // Same centerline for water, gravel margins and vegetation corridor.
 float aa=clamp(fp*(4096./(2.*PI))*.85,.0006,.22);
 // Fixed geographic variation in width; all shore effects share this edge.
 vec4 bends=band(p,3431.,fp),banks=band(p,11357.,fp),gravel=band(p,39821.,fp);
 float edgeVariation=(bends.r-.5)*.42+(banks.g-.5)*.30+(gravel.r-.5)*.12;
 r.edge+=edgeVariation*r.halfWidth;
 float water=1.-smoothstep(-aa,aa,r.edge);
 // Preserve subpixel line energy for narrow tributaries.
 water*=min(1.,r.halfWidth/max(aa,.0001));
 float broad=1.-smoothstep(.025,.10+r.halfWidth*(1.7+1.4*bends.g),max(0.,r.edge));
 float bank=1.-smoothstep(.004,.014+r.halfWidth*(.28+.32*banks.g),max(0.,r.edge));
 float flood=broad*(1.-rugged*.80);
 ground=mix(ground,ground*vec3(.76,.98,.72),flood*(.19+.25*banks.b));
 vec4 sediment=band(p,1987.,fp);
 vec3 bankColor=mix(vec3(.42,.39,.26),vec3(.25,.33,.23),wet);
 ground=mix(ground,bankColor,bank*(1.-water)*(.15+.14*sediment.g));
 float shallows=smoothstep(-r.halfWidth*(.22+.39*bends.b),0.,r.edge);
 vec3 channel=mix(vec3(.065,.164,.181),vec3(.20,.32,.27),shallows*(.48+.39*banks.r));
 float shoal=smoothstep(.52,.75,bends.a*.55+banks.b*.45)*shallows;
 channel=mix(channel,vec3(.31,.32,.22),shoal*.36);
 channel*=.91+.14*sediment.r+.07*(banks.a-.5)+.035*(gravel.b-.5);
 return mix(ground,channel,water*.94);
}
`;
