// River centerlines in 4096x2048 reference texels, not raster strokes.
// All widths are visual estimates (the world has no established physical radius).
export const RIVER_W=4096,RIVER_H=2048;
export const RIVER_GRID_W=512,RIVER_GRID_H=256,MAX_RIVER_RECORDS=128,RIVER_PHASE_PERIOD=8;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const wrap=(v,n)=>((v%n)+n)%n;
export function riverWidth(discharge,sourceWidth,progress){
 const flow=Number.isFinite(+discharge)&&+discharge>0?+discharge:90;
 const origin=clamp((+sourceWidth||.05)/.05,.55,2.1);
 const downstream=clamp(.014*Math.pow(flow/60,.43),.010,.16);
 return clamp(downstream*(.40+.60*Math.pow(clamp(progress,0,1),.65))*Math.pow(origin,.18),.006,.18);
}
// Smooth through original vertices, not around them: junctions keep their endpoints.
// Limit interpolated displacement to a fraction of a source texel.
export function appendRiverSegments(out,points,properties={},nodeIndices=null,stagePairs=null){
 const clean=[],indices=[];
 for(let index=0;index<points.length;index++){const p=points[index];if(!p||!Number.isFinite(p[0])||!Number.isFinite(p[1]))continue;
  let x=p[0],y=clamp(p[1],0,RIVER_H);if(clean.length){const prev=clean.at(-1);x=prev[0]+wrap(x-prev[0]+RIVER_W/2,RIVER_W)-RIVER_W/2;if(Math.hypot(x-prev[0],y-prev[1])<1e-6)continue;}clean.push([x,y]);indices.push(index);}
 if(clean.length<2)return;
 const cumulative=[0];for(let i=1;i<clean.length;i++)cumulative.push(cumulative[i-1]+Math.hypot(clean[i][0]-clean[i-1][0],clean[i][1]-clean[i-1][1]));
 const total=cumulative.at(-1);
 for(let i=0;i<clean.length-1;i++){
  const a=clean[i],b=clean[i+1],p=clean[Math.max(0,i-1)],q=clean[Math.min(clean.length-1,i+2)];
  const length=cumulative[i+1]-cumulative[i],pieces=clamp(Math.ceil(length/1.8),properties.stages?1:2,8);
  const point=t=>{const linear=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t],t2=t*t,t3=t2*t;
   const cubic=a.map((v,k)=>.5*((2*v)+(-p[k]+b[k])*t+(2*p[k]-5*v+4*b[k]-q[k])*t2+(-p[k]+3*v-3*b[k]+q[k])*t3));
   const dx=cubic[0]-linear[0],dy=cubic[1]-linear[1],limit=Math.min(.34,length*.20),factor=Math.min(1,limit/Math.max(Math.hypot(dx,dy),1e-8));return [linear[0]+dx*factor,clamp(linear[1]+dy*factor,0,RIVER_H)];};
  let start=a;
  for(let k=1;k<=pieces;k++){const end=k===pieces?b:point(k/pieces);
   const scale=clamp(Number(properties.widthScale)||1,.25,4);const w0=riverWidth(properties.discharge,properties.sourceWidth,(cumulative[i]+length*(k-1)/pieces)/total)*scale,w1=riverWidth(properties.discharge,properties.sourceWidth,(cumulative[i]+length*k/pieces)/total)*scale;
   // Normalize each segment around its midpoint to keep dateline binning local.
   const shift=Math.floor((start[0]+end[0])*.5/RIVER_W)*RIVER_W;
   out.push(start[0]-shift,start[1],end[0]-shift,end[1],w0,w1);
   if(stagePairs){
    const a=properties.stages?.[indices[i]],b=properties.stages?.[indices[i+1]];
    if(Number.isFinite(a)&&Number.isFinite(b))stagePairs.push(a+(b-a)*(k-1)/pieces,a+(b-a)*k/pieces);
    else stagePairs.push(-1,-1);
   }
   if(nodeIndices)nodeIndices.push(indices[i+1]);start=end;}
 }
}
// A sparse uniform grid of nearby segments. No global per-pixel segment search.
// Records are duplicated only into intersecting bins including bank/AA padding.
export function buildRiverAtlas(segments,stages){
 const empty=()=>({gridWidth:1,gridHeight:1,grid:new Uint32Array(2),recordWidth:1,recordHeight:1,records:new Float32Array(4),overflow:0});
 if(!segments?.length)return empty();
 if(segments.length%6)throw Error('Invalid river geometry');
 const gw=stages?RIVER_GRID_W*2:RIVER_GRID_W,gh=stages?RIVER_GRID_H*2:RIVER_GRID_H,cell=RIVER_W/gw,bins=new Array(gw*gh);
 const phase=new Float32Array(segments.length/3);
 let along=0;
 for(let i=0;i<segments.length;i+=6){
  const ax=segments[i],ay=segments[i+1],bx=segments[i+2],by=segments[i+3];
  if(![ax,ay,bx,by,segments[i+4],segments[i+5]].every(Number.isFinite))continue;
  // Cache records keep their original six-float format. Derive downstream
  // distance from contiguous pieces, including across the longitude seam.
  if(i===0||Math.abs(wrap(ax-segments[i-4]+RIVER_W*.5,RIVER_W)-RIVER_W*.5)>.001||Math.abs(ay-segments[i-3])>.001)along=0;
  const stretch=Math.max(.12,Math.sin(Math.PI*(ay+by)*.5/RIVER_H));
  const length=Math.hypot((bx-ax)*stretch,by-ay);
  phase[i/3]=along;phase[i/3+1]=length;
  along=(along+length)%RIVER_PHASE_PERIOD;
  // Longitude metric shrinks towards poles, so pad bins conservatively.
  const cos=Math.max(.12,Math.min(Math.sin(Math.PI*ay/RIVER_H),Math.sin(Math.PI*by/RIVER_H)));
  const width=Math.max(segments[i+4],segments[i+5]);
  const pad=stages?.[i/3]>=0?Math.max(.42,2.45*width+.06):Math.max(1.6,.85+width,2.45*width),px=pad/cos;
  const y0=clamp(Math.floor((Math.min(ay,by)-pad)/cell),0,gh-1),y1=clamp(Math.floor((Math.max(ay,by)+pad)/cell),0,gh-1);
  const x0=Math.floor((Math.min(ax,bx)-px)/cell),x1=Math.floor((Math.max(ax,bx)+px)/cell);
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const key=y*gw+wrap(x,gw);(bins[key]??=[]).push(i);}
 }
 const grid=new Uint32Array(gw*gh*2);let count=0,overflow=0;
 for(let i=0;i<bins.length;i++){const bin=bins[i];if(!bin)continue;if(bin.length>MAX_RIVER_RECORDS){grid[i*2+1]=MAX_RIVER_RECORDS+1;overflow++;continue;}grid[i*2]=count;grid[i*2+1]=bin.length;count+=bin.length;}
 const recordWidth=1024,recordHeight=Math.max(1,Math.ceil(count*3/recordWidth));
 if(recordHeight>2048)return {...empty(),overflow:bins.length};
 const records=new Float32Array(recordWidth*recordHeight*4);
 for(let i=0;i<bins.length;i++){
  const bin=bins[i];if(!bin||bin.length>MAX_RIVER_RECORDS)continue;
  let at=grid[i*2]*12;
  for(const k of bin){
   records.set(segments.subarray(k,k+6),at);
   records[at+6]=phase[k/3];records[at+7]=phase[k/3+1];
   records[at+8]=stages?.[k/3]??-1;records[at+9]=stages?.[k/3+1]??-1;
   at+=12;
  }
 }
 return {gridWidth:gw,gridHeight:gh,grid,recordWidth,recordHeight,records,overflow};
}
