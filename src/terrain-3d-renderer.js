import {meshVertex,meshFragment,skyVertex,skyFragment} from './terrain-3d-shader.js';
import {terrainFrame,meshGrid,estimateTarget} from './terrain-camera.js';
import {renderDimensions} from './render-quality.js';
import {clamp} from './geo.js';
import {MATERIALS,PHOTO_SIZE,loadPhoto} from './photo-materials.js';
const ORBIT_FADE_END=.42;
const orbitComposite=`#version 300 es
precision highp float;
uniform sampler2D orbitColor;
uniform float opacity;
out vec4 frag;
void main(){frag=vec4(texelFetch(orbitColor,ivec2(gl_FragCoord.xy),0).rgb,opacity);}`;
const samplers={surface:0,visualColor:1,visualHeight:2,detailVolume:3,visualClimate:4,visualCoast:5,featureVolume:6,riverGrid:7,riverRecords:8,lakeLevels:9,photographs:10};
function program(gl,vs,fs){const shaders=[];let p;try{for(const [type,source] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){const s=gl.createShader(type);shaders.push(s);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));}p=gl.createProgram();for(const s of shaders)gl.attachShader(p,s);gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));return p;}catch(e){if(p)gl.deleteProgram(p);throw e;}finally{for(const s of shaders)gl.deleteShader(s);}}
export class TerrainRenderer{
 constructor(globe){this.globe=globe;this.gl=globe.gl;this.canvas=globe.canvas;const gl=this.gl;this.mesh=program(gl,meshVertex,meshFragment);this.sky=program(gl,skyVertex,skyFragment);this.skyVAO=gl.createVertexArray();this.grids=new Map();this.photoMask=0;this.photoStarted=false;this.photoEnabled=true;this.lakeTex=gl.createTexture();this.photoTex=gl.createTexture();
  const names=['resolution','rotation','distance','clock','mode','clouds','atmosphere','sunlight','grid','rivers','terrainCenter','terrainEast','terrainNorth','camForward','camRight','camUp','camEye','patchSpan','nearClip','farClip','meshAspect','photoMask',...Object.keys(samplers)];
  this.uniforms=Object.fromEntries(names.map(n=>[n,gl.getUniformLocation(this.mesh,n)]));this.skyUniforms=Object.fromEntries(['resolution','camForward','camRight','camUp','atmosphere'].map(n=>[n,gl.getUniformLocation(this.sky,n)]));gl.useProgram(this.mesh);for(const [k,v] of Object.entries(samplers))gl.uniform1i(this.uniforms[k],v);
  // Complete neutral array before any network request.
  gl.activeTexture(gl.TEXTURE10);gl.bindTexture(gl.TEXTURE_2D_ARRAY,this.photoTex);gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);gl.texStorage3D(gl.TEXTURE_2D_ARRAY,10,gl.R8,PHOTO_SIZE,PHOTO_SIZE,3);gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,0,PHOTO_SIZE,PHOTO_SIZE,3,gl.RED,gl.UNSIGNED_BYTE,new Uint8Array(PHOTO_SIZE*PHOTO_SIZE*3).fill(128));gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_WRAP_T,gl.REPEAT);gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  gl.activeTexture(gl.TEXTURE0);gl.useProgram(globe.program);
 }
 setSurface(s,fields){this.surface=s;this.fields={width:fields.width,height:fields.height,relief:fields.relief,lakes:fields.lakes};const gl=this.gl,v=fields.lakes||{width:1,height:1,data:new Uint8Array(1)};gl.activeTexture(gl.TEXTURE9);gl.bindTexture(gl.TEXTURE_2D,this.lakeTex);gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,v.width,v.height,0,gl.RED,gl.UNSIGNED_BYTE,v.data);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.activeTexture(gl.TEXTURE0);}
 grid(n){if(this.grids.has(n))return this.grids.get(n);const gl=this.gl,{vertices,indices}=meshGrid(n),vao=gl.createVertexArray(),vbo=gl.createBuffer(),ibo=gl.createBuffer();gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,vbo);gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);const a=gl.getAttribLocation(this.mesh,'meshXY');gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ibo);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);gl.bindVertexArray(null);const g={vao,count:indices.length};this.grids.set(n,g);return g;}
 async photos(update){if(this.photoStarted)return;this.photoStarted=true;update('Loading bundled CC0 materials…');let done=0;
  await Promise.all(MATERIALS.map(async (m,i)=>{try{const pixels=await loadPhoto(m.url);if(this.gl.isContextLost())return;const gl=this.gl;gl.activeTexture(gl.TEXTURE10);gl.bindTexture(gl.TEXTURE_2D_ARRAY,this.photoTex);gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,i,PHOTO_SIZE,PHOTO_SIZE,1,gl.RED,gl.UNSIGNED_BYTE,pixels);gl.generateMipmap(gl.TEXTURE_2D_ARRAY);gl.activeTexture(gl.TEXTURE0);this.photoMask|=1<<i;done++;update(done+'/3 photographic materials ready');}catch(e){console.warn(m.name,e);}}));update(done===3?'Photographic materials ready':done?done+'/3 materials · procedural fallback':'Photographic materials unavailable · procedural fallback');}
 camera(view,tilt,bearing,blend){
  const height=estimateTarget(this.surface,this.fields,view.yaw,view.pitch);
  // Crossfade with both cameras overhead, then tilt the terrain camera.
  const t=clamp((blend-ORBIT_FADE_END)/(1-ORBIT_FADE_END),0,1);
  const angle=t*t*(3-2*t);
  return terrainFrame(view,tilt*angle,bearing*angle,height,
   (yaw,pitch)=>estimateTarget(this.surface,this.fields,yaw,pitch,true));
 }
 prepareOrbitLayer(w,h){
  const gl=this.gl;
  if(!this.orbitLayer){
   const shader=program(gl,skyVertex,orbitComposite);
   this.orbitLayer={shader,framebuffer:gl.createFramebuffer(),texture:gl.createTexture(),
    color:gl.getUniformLocation(shader,'orbitColor'),opacity:gl.getUniformLocation(shader,'opacity')};
  }
  const layer=this.orbitLayer;
  if(layer.w===w&&layer.h===h)return layer;
  gl.activeTexture(gl.TEXTURE11);
  gl.bindTexture(gl.TEXTURE_2D,layer.texture);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindFramebuffer(gl.FRAMEBUFFER,layer.framebuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,layer.texture,0);
  const status=gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  if(status!==gl.FRAMEBUFFER_COMPLETE)throw Error('Could not create the orbital transition layer');
  layer.w=w;layer.h=h;
  return layer;
 }
 render(v,o,time,scale,tilt,bearing,quality,moving,blend=1){
  const gl=this.gl,c=this.canvas,{w,h}=renderDimensions(c.clientWidth,c.clientHeight,devicePixelRatio,scale);
  if(c.width!==w||c.height!==h){c.width=w;c.height=h;}gl.viewport(0,0,w,h);
  const cam=this.camera(v,tilt,bearing,blend);
  const layer=blend<ORBIT_FADE_END?this.prepareOrbitLayer(w,h):null;
  if(layer){
   gl.bindFramebuffer(gl.FRAMEBUFFER,layer.framebuffer);
   try{this.globe.render(v,o,time,scale);}finally{gl.bindFramebuffer(gl.FRAMEBUFFER,null);}
  }
  gl.disable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.bindVertexArray(this.skyVAO);gl.useProgram(this.sky);
  let u=this.skyUniforms;gl.uniform2f(u.resolution,w,h);for(const [name,value] of [['camForward',cam.forward],['camRight',cam.right],['camUp',cam.up]])gl.uniform3fv(u[name],value);gl.uniform1i(u.atmosphere,Number(o.atmosphere));gl.drawArrays(gl.TRIANGLES,0,3);
  gl.clearDepth(1);gl.clear(gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.useProgram(this.mesh);u=this.uniforms;
  gl.uniform2f(u.resolution,w,h);gl.uniform2f(u.rotation,v.yaw,v.pitch);gl.uniform1f(u.distance,v.distance);gl.uniform1f(u.clock,time);
  for(const k of ['mode','clouds','atmosphere','sunlight','grid','rivers'])gl.uniform1i(u[k],Number(o[k]));
  for(const [name,value] of [['terrainCenter',cam.center],['terrainEast',cam.east],['terrainNorth',cam.north],['camForward',cam.forward],['camRight',cam.right],['camUp',cam.up],['camEye',cam.eye]])gl.uniform3fv(u[name],value);
  for(const [name,value] of [['patchSpan',cam.span],['nearClip',cam.near],['farClip',cam.far],['meshAspect',w/h]])gl.uniform1f(u[name],value);
  gl.uniform1i(u.photoMask,this.photoEnabled?this.photoMask:0);
  // Fixed bounded geometry levels: at most 100,352 triangles, no tile downloads.
  const n=quality==='performance'?112:quality==='high'?224:moving?144:224,g=this.grid(n);
  gl.bindVertexArray(g.vao);gl.drawElements(gl.TRIANGLES,g.count,gl.UNSIGNED_SHORT,0);
  gl.disable(gl.DEPTH_TEST);
  if(layer){
   gl.bindVertexArray(this.skyVAO);gl.useProgram(layer.shader);
   gl.uniform1i(layer.color,11);gl.uniform1f(layer.opacity,1-blend/ORBIT_FADE_END);
   gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
   gl.drawArrays(gl.TRIANGLES,0,3);gl.disable(gl.BLEND);
  }
  gl.bindVertexArray(null);gl.useProgram(this.globe.program);
 }
}
