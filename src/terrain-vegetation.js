import {BIOME_MATERIALS} from './render-fields.js';

const ROWS=256;
const TILE=Math.PI/ROWS;
const CELLS=24;
const MAX_CHUNKS=96;
const TAU=2*Math.PI;
const wrap=(i,n)=>((i%n)+n)%n;

function hash(x,y,salt){
 let n=Math.imul(x^salt,0x45d9f3b)^Math.imul(y+salt,0x119de1f3);
 n=Math.imul(n^(n>>>16),0x45d9f3b);
 return ((n^(n>>>16))>>>0)/4294967296;
}

export class ForestChunks{
 constructor(){this.chunks=new Map();}
 reset(surface){this.surface=surface;this.chunks.clear();this.activeKey=null;}
 update(view,quality){
  const row=Math.min(ROWS-1,Math.floor((view.pitch+Math.PI/2)/TILE));
  const yaw=wrap(view.yaw+Math.PI,TAU);
  const radius=quality==='performance'?1:2;
  const regions=[];
  for(let y=Math.max(0,row-radius);y<=Math.min(ROWS-1,row+radius);y++){
   const mid=(y+.5)*TILE-Math.PI/2;
   const columns=Math.max(1,Math.round(TAU*Math.cos(mid)/TILE));
   const col=Math.floor(yaw/TAU*columns);
   for(let x=-radius;x<=radius;x++){
    const column=wrap(col+x,columns);
    const key=y+':'+column;
    if(!regions.some(region=>region.key===key))regions.push({key,y,column,columns});
   }
  }
  const key=regions.map(region=>region.key).join('|')+':'+quality;
  if(key===this.activeKey)return null;
  this.activeKey=key;
  const chunks=regions.map(region=>this.chunk(region));
  const output=new Float32Array(chunks.reduce((size,chunk)=>size+chunk.length,0));
  let offset=0;
  for(const chunk of chunks){output.set(chunk,offset);offset+=chunk.length;}
  return output;
 }
 chunk({key,y,column,columns}){
  const cached=this.chunks.get(key);
  if(cached){this.chunks.delete(key);this.chunks.set(key,cached);return cached;}
  const {data,width,height}=this.surface,trees=[];
  for(let j=0;j<CELLS;j++)for(let i=0;i<CELLS;i++){
   const x=column*CELLS+i,v=y*CELLS+j;
   const lon=(column+(i+.13+.74*hash(x,v,11))/CELLS)/columns*TAU-Math.PI;
   const lat=(y+(j+.13+.74*hash(x,v,47))/CELLS)*TILE-Math.PI/2;
   const sx=Math.floor((lon/TAU+.5)*width),sy=Math.floor((.5-lat/Math.PI)*height);
   const index=(sy*width+sx)*4;
   const elevation=data[index],biome=data[index+1];
   if(data[index+2]!==1||elevation>83||biome===11)continue;
   const [forest,dry,wet]=BIOME_MATERIALS[biome]??BIOME_MATERIALS[0];
   // Broad variation defines stands and clearings within the source biome.
   const a=(lon/TAU+.5)*1024,b=(lat/Math.PI+.5)*512;
   const ax=Math.floor(a),by=Math.floor(b),fx=a-ax,fy=b-by;
   const mix=(u,v,t)=>u+(v-u)*t;
   const density=mix(mix(hash(ax,by,31),hash(wrap(ax+1,1024),by,31),fx),
    mix(hash(ax,by+1,31),hash(wrap(ax+1,1024),by+1,31),fx),fy);
   const stand=Math.max(0,Math.min(1,(density-.30)*2.1));
   const chance=Math.pow(forest,1.28)*(.08+1.42*stand*stand)*(1.-dry*.78)*(1.-wet*.36);
   if(hash(x,v,97)>chance)continue;
   const cos=Math.cos(lat);
   trees.push(Math.sin(lon)*cos,Math.sin(lat),Math.cos(lon)*cos,biome+hash(x,v,61)*.98);
  }
  const result=new Float32Array(trees);
  this.chunks.set(key,result);
  if(this.chunks.size>MAX_CHUNKS)this.chunks.delete(this.chunks.keys().next().value);
  return result;
 }
}

export function crownGeometry(){
 const sides=7,levels=7,vertices=[],indices=[];
 for(let tier=0;tier<levels;tier++)for(let side=0;side<sides;side++){
  const angle=(side+.5*(tier%2))/sides*TAU;
  vertices.push(Math.cos(angle),Math.sin(angle),tier);
 }
 for(let tier=0;tier<levels-1;tier++)for(let side=0;side<sides;side++){
  const next=(side+1)%sides;
  const a=tier*sides+side,b=tier*sides+next,c=a+sides,d=b+sides;
  indices.push(a,b,c,b,d,c);
 }
 return {vertices:new Float32Array(vertices),indices:new Uint16Array(indices)};
}

export class ForestRenderer{
 constructor(gl){
  this.gl=gl;
  this.chunks=new ForestChunks();
  this.instances=gl.createBuffer();
  this.roots=gl.createBuffer();
  this.feedback=gl.createTransformFeedback();
  this.anchorVAO=gl.createVertexArray();
  this.forestVAO=gl.createVertexArray();
  const {vertices,indices}=crownGeometry();
  this.indexCount=indices.length;
  const vbo=gl.createBuffer(),ibo=gl.createBuffer();
  gl.bindVertexArray(this.anchorVAO);
  this.attribute(0,this.instances,4,0);
  gl.bindVertexArray(this.forestVAO);
  this.attribute(0,vbo,3,0);
  gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
  this.attribute(1,this.instances,4,1);
  this.attribute(2,this.roots,4,1);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
  gl.bindVertexArray(null);
 }
 attribute(location,buffer,size,divisor){
  const gl=this.gl;
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.enableVertexAttribArray(location);
  gl.vertexAttribPointer(location,size,gl.FLOAT,false,0,0);
  gl.vertexAttribDivisor(location,divisor);
 }
 setSurface(surface){this.chunks.reset(surface);this.rootKey=null;this.count=0;}
 prepare(view,quality,rootKey,bindAnchor){
  const gl=this.gl;
  const trees=this.chunks.update(view,quality);
  if(trees){
   this.count=trees.length/4;
   this.rootKey=null;
   gl.bindBuffer(gl.ARRAY_BUFFER,this.instances);
   gl.bufferData(gl.ARRAY_BUFFER,trees,gl.STATIC_DRAW);
   gl.bindBuffer(gl.ARRAY_BUFFER,this.roots);
   gl.bufferData(gl.ARRAY_BUFFER,trees.byteLength,gl.DYNAMIC_COPY);
   gl.bindBuffer(gl.ARRAY_BUFFER,null);
  }
  if(!this.count)return false;
  if(this.rootKey!==rootKey){
   bindAnchor();
   gl.bindVertexArray(this.anchorVAO);
   gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK,this.feedback);
   gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,this.roots);
   gl.enable(gl.RASTERIZER_DISCARD);
   gl.beginTransformFeedback(gl.POINTS);
   gl.drawArrays(gl.POINTS,0,this.count);
   gl.endTransformFeedback();
   gl.disable(gl.RASTERIZER_DISCARD);
   gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,null);
   gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK,null);
   this.rootKey=rootKey;
  }
  return true;
 }
 draw(){
  const gl=this.gl;
  gl.bindVertexArray(this.forestVAO);
  gl.drawElementsInstanced(gl.TRIANGLES,this.indexCount,gl.UNSIGNED_SHORT,0,this.count);
 }
}
