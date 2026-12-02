import {meshVertex,meshFragment,skyVertex,skyFragment,shadowVertex,shadowFragment,forestAnchorVertex,forestAnchorFragment,forestVertex,forestFragment,forestShadowVertex} from './terrain-3d-shader.js';
import {terrainFrame,meshGrid,estimateTarget} from './terrain-camera.js';
import {renderDimensions} from './render-quality.js';
import {clamp} from './geo.js';
import {PHOTO_UNIT} from './photo-materials.js';
import {bindEnvironment,environmentUniforms,worldSun,TEMPERATURE_UNIT} from './environment.js';
import {SHADOW_UNIT,TerrainShadow,shadowFrame} from './terrain-shadow.js';
import {ForestRenderer} from './terrain-vegetation.js';
const ORBIT_FADE_END=.42;
const orbitComposite=`#version 300 es
precision highp float;
uniform sampler2D orbitColor;
uniform float opacity;
out vec4 frag;
void main(){frag=vec4(texelFetch(orbitColor,ivec2(gl_FragCoord.xy),0).rgb,opacity);}`;
const samplers={surface:0,visualColor:1,visualHeight:2,detailVolume:3,visualClimate:4,visualCoast:5,featureVolume:6,riverGrid:7,riverRecords:8,lakeLevels:9,photographs:PHOTO_UNIT,terrainShadow:SHADOW_UNIT,visualTemperature:TEMPERATURE_UNIT};
function program(gl,vs,fs,feedback=null){const shaders=[];let p;try{for(const [type,source] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){const s=gl.createShader(type);shaders.push(s);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));}p=gl.createProgram();for(const s of shaders)gl.attachShader(p,s);if(feedback)gl.transformFeedbackVaryings(p,feedback,gl.INTERLEAVED_ATTRIBS);gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));return p;}catch(e){if(p)gl.deleteProgram(p);throw e;}finally{for(const s of shaders)gl.deleteShader(s);}}
const cameraVectors={terrainCenter:'center',terrainEast:'east',terrainNorth:'north',camForward:'forward',camRight:'right',camUp:'up',camEye:'eye'};
const cameraUniforms=[...Object.keys(cameraVectors),'patchSpan','nearClip','farClip','meshAspect'];
function uniformLocations(gl,program,names){
 return Object.fromEntries(names.map(name=>[name,gl.getUniformLocation(program,name)]));
}
function bindCamera(gl,u,cam,aspect){
 for(const [name,key] of Object.entries(cameraVectors))gl.uniform3fv(u[name],cam[key]);
 for(const [name,value] of [['patchSpan',cam.span],['nearClip',cam.near],['farClip',cam.far],['meshAspect',aspect]])gl.uniform1f(u[name],value);
}
function bindSamplers(gl,uniforms){
 for(const [name,unit] of Object.entries(samplers))gl.uniform1i(uniforms[name],unit);
}

export class TerrainRenderer{
 constructor(globe){
  this.globe=globe;
  this.gl=globe.gl;
  this.canvas=globe.canvas;
  const gl=this.gl;
  this.mesh=program(gl,meshVertex,meshFragment);
  this.sky=program(gl,skyVertex,skyFragment);
  this.depthProgram=program(gl,shadowVertex,shadowFragment);
  this.anchorProgram=program(gl,forestAnchorVertex,forestAnchorFragment,['root']);
  this.forestProgram=program(gl,forestVertex,forestFragment);
  this.forestDepthProgram=program(gl,forestShadowVertex,shadowFragment);
  this.forest=new ForestRenderer(gl);
  this.shadow=new TerrainShadow(gl);
  this.shadow.resize(1);
  this.skyVAO=gl.createVertexArray();
  this.grids=new Map();
  this.lakeTex=gl.createTexture();
  const effects=['resolution','rotation','distance','clock','mode','clouds','atmosphere','sunlight','grid','rivers','photoMask',
   'shadowProjection','shadowReady',...environmentUniforms];
  this.uniforms=uniformLocations(gl,this.mesh,[...effects,...cameraUniforms,...Object.keys(samplers)]);
  this.skyUniforms=uniformLocations(gl,this.sky,[...effects,...cameraUniforms,...Object.keys(samplers)]);
  this.depthUniforms=uniformLocations(gl,this.depthProgram,[...effects,...cameraUniforms,...Object.keys(samplers)]);
  this.anchorUniforms=uniformLocations(gl,this.anchorProgram,[...effects,...cameraUniforms,...Object.keys(samplers),'meshResolution']);
  this.forestUniforms=uniformLocations(gl,this.forestProgram,[...effects,...cameraUniforms,...Object.keys(samplers)]);
  this.forestDepthUniforms=uniformLocations(gl,this.forestDepthProgram,[...effects,...cameraUniforms]);
  for(const [shader,u] of [[this.mesh,this.uniforms],[this.sky,this.skyUniforms],[this.depthProgram,this.depthUniforms],
   [this.anchorProgram,this.anchorUniforms],[this.forestProgram,this.forestUniforms]]){
   gl.useProgram(shader);
   bindSamplers(gl,u);
  }
  gl.useProgram(globe.program);
 }
 setSurface(s,fields){this.shadow.key=null;this.forest.setSurface(s);this.surface=s;this.fields={width:fields.width,height:fields.height,relief:fields.relief,lakes:fields.lakes};const gl=this.gl,v=fields.lakes||{width:1,height:1,data:new Uint8Array(1)};gl.activeTexture(gl.TEXTURE9);gl.bindTexture(gl.TEXTURE_2D,this.lakeTex);gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,v.width,v.height,0,gl.RED,gl.UNSIGNED_BYTE,v.data);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.activeTexture(gl.TEXTURE0);}
 grid(n){if(this.grids.has(n))return this.grids.get(n);const gl=this.gl,{vertices,indices}=meshGrid(n),vao=gl.createVertexArray(),vbo=gl.createBuffer(),ibo=gl.createBuffer();gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,vbo);gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ibo);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);gl.bindVertexArray(null);const g={vao,count:indices.length};this.grids.set(n,g);return g;}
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
 bindScene(u,cam,options,sun,width,height,time){
  const gl=this.gl;
  gl.uniform2f(u.resolution,width,height);
  gl.uniform1f(u.clock,time);
  for(const key of ['mode','clouds','atmosphere','sunlight','grid','rivers'])gl.uniform1i(u[key],Number(options[key]));
  bindEnvironment(gl,u,options,sun);
  bindCamera(gl,u,cam,width/height);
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
  const sun=worldSun(v,o),aspect=w/h;
  const inDaylight=sun.reduce((sum,x,i)=>sum+x*cam.center[i],0)>.085;
  const projection=shadowFrame(cam,sun);
  const n=quality==='performance'?112:quality==='high'?224:moving?144:224;
  const grid=this.grid(n);
  const forestQuality=quality==='performance'||moving?'performance':'high';
  const rootKey=[v.yaw,v.pitch,cam.span,n,o.landforms].join(',');
  const forestReady=o.vegetation!==false&&blend>.58&&cam.range<.035&&
   this.forest.prepare(v,forestQuality,rootKey,()=>{
    gl.useProgram(this.anchorProgram);
    this.bindScene(this.anchorUniforms,cam,o,sun,w,h,time);
    gl.uniform1f(this.anchorUniforms.meshResolution,n);
   });
  const shadowSize=quality==='performance'?512:moving?768:1536;
  const shadowKey=[v.yaw,v.pitch,cam.range,n,shadowSize,...sun,o.landforms,
   forestReady?forestQuality:'bare',...(forestReady?cam.eye:[])].join(',');
  gl.disable(gl.CULL_FACE);
  const shadowReady=o.sunlight&&o.shadows!==false&&inDaylight&&blend>=ORBIT_FADE_END&&
   this.shadow.draw(shadowSize,shadowKey,()=>{
    const u=this.depthUniforms;
    gl.useProgram(this.depthProgram);
    bindEnvironment(gl,u,o,sun);
    bindCamera(gl,u,cam,aspect);
    gl.uniformMatrix3fv(u.shadowProjection,false,projection);
    gl.bindVertexArray(grid.vao);
    gl.drawElements(gl.TRIANGLES,grid.count,gl.UNSIGNED_SHORT,0);
    if(forestReady&&quality!=='performance'){
     const forest=this.forestDepthUniforms;
     gl.useProgram(this.forestDepthProgram);
     bindCamera(gl,forest,cam,aspect);
     gl.uniformMatrix3fv(forest.shadowProjection,false,projection);
     this.forest.draw();
    }
   });
  gl.viewport(0,0,w,h);
  gl.clearDepth(1);
  gl.clear(gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  gl.useProgram(this.mesh);
  const u=this.uniforms;
  this.bindScene(u,cam,o,sun,w,h,time);
  gl.uniform2f(u.rotation,v.yaw,v.pitch);
  gl.uniform1f(u.distance,v.distance);
  gl.uniform1i(u.photoMask,this.globe.photos.activeMask);
  gl.uniformMatrix3fv(u.shadowProjection,false,projection);
  gl.uniform1i(u.shadowReady,Number(Boolean(shadowReady)));
  gl.bindVertexArray(grid.vao);
  gl.drawElements(gl.TRIANGLES,grid.count,gl.UNSIGNED_SHORT,0);
  if(forestReady){
   const u=this.forestUniforms;
   gl.useProgram(this.forestProgram);
   this.bindScene(u,cam,o,sun,w,h,time);
   gl.uniformMatrix3fv(u.shadowProjection,false,projection);
   gl.uniform1i(u.shadowReady,Number(Boolean(shadowReady)));
   this.forest.draw();
  }
  // Background fragments behind the terrain fail the depth test.
  gl.depthMask(false);
  gl.bindVertexArray(this.skyVAO);
  gl.useProgram(this.sky);
  this.bindScene(this.skyUniforms,cam,o,sun,w,h,time);
  gl.drawArrays(gl.TRIANGLES,0,3);
  gl.depthMask(true);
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
