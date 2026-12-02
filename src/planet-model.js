// Physical metadata; FMG height exponent maps land levels to metres before display-unit conversion.
export function unitKm(unit){return ({km:1,mi:1.609344,m:.001,ft:.0003048,yd:.0009144,nmi:1.852})[String(unit).toLowerCase()]??null;}
export function validRadius(n){return Number.isFinite(n)&&n>=10&&n<=10000000;}
export function derivePlanet(j){
 const s=j.settings??{},m=s.options?.map??{},u=m.units??{},g=j.mapCoordinates??m.geography?.coordinates??{};
 const unit=s.distanceUnit??u.distance?.unit,scale=Number(s.distanceScale??u.distance?.scale),factor=unitKm(unit);
 const w=Number(j.info?.width??m.graph?.width),h=Number(j.info?.height??m.graph?.height);
 const lat=Number(g.latT),lon=Number(g.lonT);
 const a=factor&&scale>0&&h>0&&lat>0&&lat<=180?h*scale*factor/(lat*Math.PI/180):null;
 const b=factor&&scale>0&&w>0&&lon>0&&lon<=360?w*scale*factor/(lon*Math.PI/180):null;
 const radius=validRadius(a)?a:validRadius(b)?b:null;
 const exponent=Number(s.heightExponent??u.height?.exponent);
 return {version:1,id:String(j.info?.mapId??j.info?.seed??""),seed:String(j.info?.seed??j.info?.mapId??""),radiusKm:radius,source:radius?"Azgaar distance scale (inferred sphere)":"Earth-sized fallback",latRadiusKm:validRadius(a)?a:null,lonRadiusKm:validRadius(b)?b:null,coverage:{lat,lon},distanceUnit:unit??null,distanceScale:Number.isFinite(scale)?scale:null,heightUnit:s.heightUnit??u.height?.unit??null,heightExponent:Number.isFinite(exponent)&&exponent>0&&exponent<=5?exponent:null};
}
export function elevationM(h,p){return Number.isFinite(h)&&h>=20&&p?.heightExponent>0?Math.pow(h-18,p.heightExponent):null;}
export function dimensions(radius){return {diameter:2*radius,circumference:2*Math.PI*radius,area:4*Math.PI*radius*radius};}
export function vector(p){const a=p.lon*Math.PI/180,b=p.lat*Math.PI/180;return [Math.cos(b)*Math.sin(a),Math.sin(b),Math.cos(b)*Math.cos(a)];}
export function dot(a,b){return a.reduce((s,v,i)=>s+v*b[i],0);}
export function cross(a,b){return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];}
export function angle(a,b){return Math.atan2(Math.hypot(...cross(a,b)),dot(a,b));}
export function distance(a,b,r){return angle(vector(a),vector(b))*r;}
export function routeLength(points,r){return points.slice(1).reduce((s,p,i)=>s+distance(points[i],p,r),0);}
export function polygonArea(points,r){if(points.length<3)return 0;const v=points.map(vector),a=v[0];let s=0;for(let i=1;i<v.length-1;i++){const b=v[i],c=v[i+1];s+=2*Math.atan2(dot(a,cross(b,c)),1+dot(a,b)+dot(b,c)+dot(c,a));}const area=Math.abs(s)%(4*Math.PI);return Math.min(area,4*Math.PI-area)*r*r;}
export function arcPoints(a,b){const u=vector(a),v=vector(b),theta=angle(u,v),sin=Math.sin(theta);if(theta<1e-9)return [a,b];if(Math.abs(sin)<1e-8)return [a,b];const n=Math.max(1,Math.ceil(theta*180/Math.PI));return Array.from({length:n+1},(_,i)=>{const t=i/n,x=u.map((q,k)=>(q*Math.sin((1-t)*theta)+v[k]*Math.sin(t*theta))/sin);return {lon:Math.atan2(x[0],x[2])*180/Math.PI,lat:Math.atan2(x[1],Math.hypot(x[0],x[2]))*180/Math.PI};});}
export function terrainProfile(p,r,mode,exaggeration){if(mode!=="physical"||!p?.heightExponent)return {relief:.013,power:1.65,physical:false,canopy:.00011};return {relief:Math.pow(82,p.heightExponent)*exaggeration/(r*1000),power:p.heightExponent,physical:true,canopy:25/(r*1000)};}
export const DAMIA_PLANET={"version":1,"id":"1794288597541","seed":"678482279","radiusKm":8032.395253778482,"source":"Azgaar distance scale (inferred sphere)","latRadiusKm":8032.395253778482,"lonRadiusKm":8031.326269379201,"coverage":{"lat":180,"lon":352.7},"distanceUnit":"mi","distanceScale":20,"heightUnit":"ft","heightExponent":2};
