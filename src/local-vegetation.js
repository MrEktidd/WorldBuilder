// Stable geographic vegetation candidates: latitude rows, wrapped longitude columns, seeded jitter.
export function treeCandidates(yaw,pitch,radiusM,seed,budget=1800){
 const spacing=26,rows=Math.max(2,Math.round(Math.PI*radiusM/spacing)),step=Math.PI/rows;
 const wrap=(x,n)=>((x%n)+n)%n;
 const hash=(row,col,salt)=>{let x=(Math.imul(row+1,374761393)^Math.imul(col+1,668265263)^seed^salt)>>>0;x=Math.imul(x^(x>>>13),1274126177);return ((x^(x>>>16))>>>0)/4294967296;};
 const centerRow=Math.min(rows-1,Math.max(0,Math.floor((pitch+Math.PI/2)/step)));
 const reach=Math.ceil(Math.sqrt(budget/Math.PI))+5;
 const out=[],center=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
 for(let row=Math.max(0,centerRow-reach);row<=Math.min(rows-1,centerRow+reach);row++){
  const lat0=(row+.5)*step-Math.PI/2,cols=Math.max(1,Math.round(2*Math.PI*radiusM*Math.cos(lat0)/spacing)),dLon=2*Math.PI/cols;
  const col0=Math.floor(wrap(yaw+Math.PI,2*Math.PI)/dLon);
  const half=Math.min(reach,Math.floor(cols/2));
  const seen=new Set();
  for(let j=-half;j<=half;j++){
   const col=wrap(col0+j,cols);if(seen.has(col))continue;seen.add(col);
   const lat=lat0+(hash(row,col,17)-.5)*step*.78,lon=(col+.5+(hash(row,col,71)-.5)*.78)*dLon-Math.PI;
   const cp=Math.cos(lat),x=Math.sin(lon)*cp,y=Math.sin(lat),z=Math.cos(lon)*cp;
   const d=(x-center[0])**2+(y-center[1])**2+(z-center[2])**2;
   out.push({d,data:[x,y,z,hash(row,col,179)]});
  }
 }
 out.sort((a,b)=>a.d-b.d);
 return Float32Array.from(out.slice(0,budget).flatMap(x=>x.data));
}
