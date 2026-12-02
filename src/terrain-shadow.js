// Local orthographic depth map. Reuse it during weather-only redraws.
export const SHADOW_UNIT=12;

const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=v=>{const length=Math.hypot(...v);return v.map(x=>x/length);};

export function shadowFrame(cam,sun,local=false){
 const dot=(a,b)=>a.reduce((sum,x,i)=>sum+x*b[i],0);
 const light=unit([dot(sun,cam.east),dot(sun,cam.north),dot(sun,cam.center)]);
 const right=unit(cross(Math.abs(light[2])>.98?[0,1,0]:[0,0,1],light));
 const up=cross(light,right);
 const radius=cam.profile?.radiusM??6371000;
 const extent=local?Math.max(380/radius,Math.min(2200/radius,cam.range*2.4)):Math.min(.165,.023+cam.range*3.5);
 const depth=local?Math.max(900/radius,extent*3):.26;
 return new Float32Array(Array.from({length:9},(_,index)=>{
  const axis=index%3,coordinate=Math.floor(index/3);
  return [right[coordinate]/extent,up[coordinate]/extent,-light[coordinate]/depth][axis];
 }));
}

export class TerrainShadow{
 constructor(gl){
  this.gl=gl;
  this.depth=gl.createTexture();
  this.framebuffer=gl.createFramebuffer();
  this.key=null;
 }
 resize(size){
  if(this.size===size)return true;
  const gl=this.gl;
  gl.activeTexture(gl.TEXTURE0+SHADOW_UNIT);
  gl.bindTexture(gl.TEXTURE_2D,this.depth);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,size,size,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.bindFramebuffer(gl.FRAMEBUFFER,this.framebuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,this.depth,0);
  gl.drawBuffers([gl.NONE]);
  gl.readBuffer(gl.NONE);
  const complete=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  gl.activeTexture(gl.TEXTURE0);
  if(complete)this.size=size;
  return complete;
 }
 draw(size,key,drawDepth){
  if(!this.resize(size))return false;
  if(this.key===key)return true;
  const gl=this.gl;
  gl.bindFramebuffer(gl.FRAMEBUFFER,this.framebuffer);
  gl.viewport(0,0,size,size);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  gl.clearDepth(1);
  gl.clear(gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.POLYGON_OFFSET_FILL);
  gl.polygonOffset(1.25,2);
  try{drawDepth();}
  finally{
   gl.disable(gl.POLYGON_OFFSET_FILL);
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  }
  this.key=key;
  return true;
 }
}
