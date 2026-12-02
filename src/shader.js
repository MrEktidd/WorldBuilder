export const vertex=`#version 300 es
in vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;
export const fragment=`#version 300 es
precision highp float;
uniform vec2 resolution;uniform vec2 rotation;uniform float distance,clock;
uniform sampler2D surface;uniform int mode,clouds,atmosphere,sunlight,grid,rivers;
out vec4 frag;
const float PI=3.14159265359;
float hash(vec3 p){p=fract(p*.3183099+vec3(.1,.2,.3));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float f=0.,a=.5;for(int i=0;i<5;i++){f+=a*noise(p);p=p*2.07+vec3(7.3,2.1,5.9);a*=.5;}return f;}
vec3 world(vec3 p){float c=cos(rotation.y),s=sin(rotation.y),a=cos(rotation.x),b=sin(rotation.x);float y=c*p.y+s*p.z,z=-s*p.y+c*p.z;return vec3(a*p.x+b*z,y,-b*p.x+a*z);}
vec2 uv(vec3 n){return vec2(atan(n.x,n.z)/(2.*PI)+.5,acos(clamp(n.y,-1.,1.))/PI);}
vec4 cellAt(ivec2 p){ivec2 sz=textureSize(surface,0);p.x=(p.x%sz.x+sz.x)%sz.x;p.y=clamp(p.y,0,sz.y-1);return texelFetch(surface,p,0)*255.;}
vec4 nearestData(vec2 t){return cellAt(ivec2(floor(t*vec2(textureSize(surface,0)))));}
// Decode categorical values before filtering; never interpolate biome IDs.
struct Material {vec3 color;float land;float lake;float height;float river;};
Material material(vec2 t);
float landAt(vec2 t){vec2 q=t*vec2(textureSize(surface,0))-.5;ivec2 i=ivec2(floor(q));vec2 f=fract(q);return mix(mix(float(abs(cellAt(i).b-1.)<.5),float(abs(cellAt(i+ivec2(1,0)).b-1.)<.5),f.x),mix(float(abs(cellAt(i+ivec2(0,1)).b-1.)<.5),float(abs(cellAt(i+ivec2(1,1)).b-1.)<.5),f.x),f.y);}
float detail(vec3 p,float frequency,float footprint){return mix(noise(p*frequency),.5,smoothstep(.30,.95,frequency*footprint));}

vec3 biomeColor(int b){if(b==1)return vec3(.67,.54,.35);if(b==2)return vec3(.51,.48,.36);if(b==3)return vec3(.43,.46,.24);if(b==4)return vec3(.35,.44,.24);if(b==5)return vec3(.26,.39,.19);if(b==6)return vec3(.20,.35,.19);if(b==7)return vec3(.12,.27,.16);if(b==8)return vec3(.15,.30,.21);if(b==9)return vec3(.18,.29,.23);if(b==10)return vec3(.42,.42,.34);if(b==11)return vec3(.78,.85,.87);if(b==12)return vec3(.20,.37,.27);return vec3(.34,.41,.29);}
Material material(vec2 t){
 vec2 q=t*vec2(textureSize(surface,0))-.5;ivec2 i=ivec2(floor(q));vec2 f=fract(q);
 Material m=Material(vec3(0),0.,0.,0.,0.);
 for(int y=0;y<2;y++)for(int x=0;x<2;x++){vec4 a=cellAt(i+ivec2(x,y));float w=(x==0?1.-f.x:f.x)*(y==0?1.-f.y:f.y);
 float land=float(abs(a.b-1.)<.5);m.land+=w*land;m.lake+=w*float(abs(a.b-2.)<.5);m.color+=biomeColor(int(a.g+.5))*w*land;m.height+=a.r*w*land;m.river+=a.a*w/255.;}
 m.color/=max(m.land,.0001);m.height/=max(m.land,.0001);return m;
}
void main(){vec2 p=(2.*gl_FragCoord.xy-resolution)/resolution.y*.48;vec3 ray=normalize(vec3(p,-1.)),origin=vec3(0,0,distance);float b=dot(origin,ray),d=b*b-dot(origin,origin)+1.;vec3 light=normalize(vec3(-.65,.55,1.));vec3 col=vec3(.018,.027,.046);vec2 star=floor(gl_FragCoord.xy);float st=hash(vec3(star,13.));if(st>.9984)col+=vec3(.35,.44,.55)*pow((st-.9984)/.0016,3.);float halo=b*b-dot(origin,origin)+1.025;
if(d<0.){if(atmosphere==1&&halo>0.)col+=vec3(.075,.22,.43)*pow(clamp(halo/.025,0.,1.),2.);frag=vec4(col,1);return;}
vec3 n=origin+ray*(-b-sqrt(d)),wn=normalize(world(n));vec2 t=uv(wn);
Material mat=material(t);float footprint=max(length(dFdx(wn)),length(dFdy(wn)));
float coarse=fbm(wn*34.),regional=fbm(wn*230.);
float fine=detail(wn,850.,footprint),grain=detail(wn,2900.,footprint),micro=detail(wn,9800.,footprint);
float elev=clamp((mat.height-20.)/80.,0.,1.);
float coastWidth=clamp(fwidth(mat.land)*.8,.025,.24);
float coverage=smoothstep(.5-coastWidth,.5+coastWidth,mat.land);
vec3 landColor=mat.color;
if(mode==0){
 float mountain=smoothstep(.18,.68,elev);
 float ridge=1.-abs(2.*regional-1.);
 float relief=(regional-.5)*.11+(fine-.5)*.052+(grain-.5)*.024;
 float eh=clamp(elev+relief*(.28+.72*mountain),0.,1.);
 landColor=mix(landColor,vec3(.43,.40,.34),mountain*.86);
 landColor=mix(landColor,vec3(.68,.69,.66),smoothstep(.51,.91,eh)*(.55+.45*ridge));
 float snow=smoothstep(.66,.90,eh+abs(wn.y)*.22+(coarse-.5)*.14);
 landColor=mix(landColor,vec3(.88,.90,.89),snow);
 landColor*=.80+.29*coarse+.18*regional+.15*fine+.11*grain+.07*micro;
 vec2 delta=1./vec2(textureSize(surface,0));
 float dx=texture(surface,t+vec2(delta.x,0)).r-texture(surface,t-vec2(delta.x,0)).r;
 float dy=texture(surface,t+vec2(0,delta.y)).r-texture(surface,t-vec2(0,delta.y)).r;
 float shade=clamp(1.+(dx-dy)*1.65,.62,1.38);
 landColor*=mix(1.,shade,smoothstep(.62,.98,mat.land));
 // Directional micro-relief, anchored to the sphere rather than screen pixels.
 vec3 tangent=normalize(vec3(wn.z+.00001,0.,-wn.x));
 float slope=detail(normalize(wn+tangent*.00023),850.,footprint)-fine;
 landColor*=clamp(1.+slope*(.16+.80*mountain),.75,1.25);
}else if(mode==1){landColor=mix(vec3(.20,.42,.29),vec3(.73,.61,.38),smoothstep(0.,.5,elev));landColor=mix(landColor,vec3(.91,.91,.87),smoothstep(.45,1.,elev));}
float shelf=0.;if(coverage<.999)for(int k=0;k<8;k++){float ang=float(k)*PI*.25;vec2 off=vec2(cos(ang),sin(ang))*.006;shelf+=landAt(t+off);}
shelf=clamp(shelf*.32,0.,1.);
vec3 sea=mix(vec3(.026,.085,.19),vec3(.055,.28,.33),shelf*.7);
sea=mix(sea,vec3(.10,.28,.38),smoothstep(.35,.65,mat.lake));sea*=.88+.17*coarse+.06*regional+.035*fine;
if(mode==0&&sunlight==1){vec3 reflected=reflect(-light,n);float spec=pow(max(dot(reflected,-ray),0.),105.);sea+=vec3(.42,.43,.37)*spec*.42;}
if(rivers==1){float river=mat.river;landColor=mix(landColor,vec3(.12,.30,.37),river*.72);}
col=mix(sea,landColor,coverage);
if(grid==1){vec2 lines=abs(fract(vec2(t.x*24.,t.y*12.)+.5)-.5);float line=1.-smoothstep(.012,.033,min(lines.x,lines.y));col=mix(col,vec3(.70,.85,.85),line*.35);}
if(clouds==1&&mode==0){vec3 cp=wn+vec3(clock*.0009,0.,0.);float warp=fbm(cp*5.);float c=fbm(cp*18.+vec3(warp*3.));float band=.045*sin(wn.y*19.+warp*6.);float density=smoothstep(.52,.71,c+band)*.83;col=mix(col,vec3(.89,.92,.94),density);}
float lit=sunlight==1?.30+.76*smoothstep(-.24,.85,dot(n,light)):1.;col*=lit;float rim=pow(1.-max(dot(n,-ray),0.),3.5);if(atmosphere==1)col=mix(col,vec3(.22,.48,.72),rim*.52);frag=vec4(col,1.);}
`;