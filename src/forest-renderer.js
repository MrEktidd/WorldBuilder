import {visibleTiles,tileCandidates,SPECIES,forestBudget,classifyLOD,direction} from './forest-ecology.js';
import {loadForestAssets} from './forest-assets.js';
import {treeMesh,propMesh} from './vegetation-mesh.js';
import {forestVertex,forestFragment,forestDepthFragment} from './vegetation-shader.js';
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const TINTS=[...SPECIES.map(s=>s.tint),[.22,.34,.115],[.31,.30,.27],[.21,.15,.09],[.23,.40,.12],[.34,.43,.16]];
const uniforms=['terrainCenter','terrainEast','terrainNorth','camForward','camRight','camUp','camEye','sunWorld','nearClip','farClip','meshAspect','planetRadiusM','clock','speciesTint','windEnabled','shadowPass','shadowProjection','shadowOrigin','shadowBias','sunlight','celestial','atmosphere','translucencyEnabled','shadowReady','terrainShadow','photographs','photoMask'];
export class ForestRenderer{
 constructor(gl,compile,placementVertex,placementFragment,placementNames,bindPlacement){
  Object.assign(this,{gl,compile,bindPlacement});this.cache=new Map();this.meshes=new Map();this.groups=new Map();this.revision=0;this.stats={};this.signature='';
  this.shader=compile(gl,forestVertex,forestFragment);this.depth=compile(gl,forestVertex,forestDepthFragment);
  this.u=Object.fromEntries(uniforms.map(k=>[k,gl.getUniformLocation(this.shader,k)]));this.du=Object.fromEntries(uniforms.map(k=>[k,gl.getUniformLocation(this.depth,k)]));
  this.place=compile(gl,placementVertex,placementFragment,['placementResult']);this.pu=Object.fromEntries(placementNames.map(k=>[k,gl.getUniformLocation(this.place,k)]));
  this.inBuffer=gl.createBuffer();this.outBuffer=gl.createBuffer();this.feedback=gl.createTransformFeedback();this.vao=gl.createVertexArray();
  gl.bindVertexArray(this.vao);gl.bindBuffer(gl.ARRAY_BUFFER,this.inBuffer);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,4,gl.FLOAT,false,16,0);gl.bindVertexArray(null);
  this.assetsPromise=loadForestAssets().then(models=>{this.assets=models;this.clearMeshes();this.renderKey='';this.onReady?.();return true;}).catch(error=>{console.warn('Using original procedural forest assets',error);return false;});
 }
 clearMeshes(){const gl=this.gl;for(const m of this.meshes.values()){gl.deleteVertexArray(m.vao);for(const b of m.buffers)gl.deleteBuffer(b);}this.meshes.clear();this.groups.clear();}
 invalidate(){this.cache.clear();this.signature='';this.renderKey='';this.revision++;}
 sample(candidates,cam,options,sun,width,height,time){
  if(!candidates.length)return [];
  const gl=this.gl,input=Float32Array.from(candidates.flatMap(c=>[...c.p,c.rnd])),output=new Float32Array(candidates.length*4);
  gl.useProgram(this.place);this.bindPlacement(this.pu,cam,options,sun,width,height,time);
  gl.bindVertexArray(this.vao);gl.bindBuffer(gl.ARRAY_BUFFER,this.inBuffer);gl.bufferData(gl.ARRAY_BUFFER,input,gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER,this.outBuffer);gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER,output.byteLength,gl.DYNAMIC_READ);
  gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK,this.feedback);gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,this.outBuffer);
  gl.enable(gl.RASTERIZER_DISCARD);
  try{gl.beginTransformFeedback(gl.POINTS);gl.drawArrays(gl.POINTS,0,candidates.length);gl.endTransformFeedback();}
  finally{gl.disable(gl.RASTERIZER_DISCARD);gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,null);gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK,null);}
  gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER,this.outBuffer);gl.getBufferSubData(gl.TRANSFORM_FEEDBACK_BUFFER,0,output);gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER,null);gl.bindVertexArray(null);
  const placed=[];
  for(let i=0;i<candidates.length;i++){const c=candidates[i],h=output[i*4],cover=output[i*4+1],valid=output[i*4+3];
   if(valid<.5||!Number.isFinite(h))continue;
   if(c.rnd<Math.min(.95,cover*1.50))placed.push({...c,h,cover,type:c.species});
   if(c.rank<.16&&cover>.15)placed.push({...c,h,cover,type:c.rnd<.54?9:6,scale:.7+c.scale*1.15,rank:c.rank+.1});
   if(c.rank>.40&&c.rank<.52&&cover>.10)placed.push({...c,h,cover,type:10,scale:.7+c.scale*.75});
   if(c.rank>.94&&cover>.12)placed.push({...c,h,cover,type:c.rnd>.6?8:7,scale:.9+c.scale*1.5});
  }return placed;
 }
 prepare(cam,view,options,sun,quality,width,height,time,surface){
  const radius=cam.profile.radiusM??6371000,rangeM=cam.range*radius;
  if(!cam.local||cam.gain<.90||rangeM>9500||options.vegetation===false||options.forest3d===false){this.groups.clear();this.renderKey='';this.stats={trees:0,props:0,triangles:0,near:0,mid:0,far:0,tiles:0,pending:0};return;}
  const budget=forestBudget(quality,options.forestQuality);
  const worldEye=cam.center.map((v,i)=>v*(1+cam.eye[2])+cam.east[i]*cam.eye[0]+cam.north[i]*cam.eye[1]);
  const lon=Math.atan2(worldEye[0],worldEye[2]),lat=Math.atan2(worldEye[1],Math.hypot(worldEye[0],worldEye[2]));
  const axis=v=>cam.center.map((x,i)=>x*v[2]+cam.east[i]*v[0]+cam.north[i]*v[1]),look=axis(cam.forward),right=axis(cam.right);
  const focus=rangeM>budget.reach?direction(view.yaw,view.pitch):direction(lon,lat),flon=Math.atan2(focus[0],focus[2]),flat=Math.asin(focus[1]);
  const signature=[radius,cam.profile.seed,cam.profile.relief,cam.profile.power,cam.profile.physical,options.landforms,options.rivers,options.vegetation,Boolean(options.reliefReady)].join(',');
  if(signature!==this.signature){this.invalidate();this.signature=signature;}
  const renderKey=[view.yaw,view.pitch,view.distance,...cam.eye,...cam.forward,...cam.right,width,height,quality,options.forestQuality,options.forestDensity,options.forestProps].join(',');
  if(this.renderKey===renderKey&&this.stats.pending===0)return;
  this.renderKey=renderKey;this.groups.clear();this.stats={trees:0,props:0,triangles:0,near:0,mid:0,far:0,tiles:0,pending:0};
  const tiles=visibleTiles(flon,flat,radius,budget.reach),active=new Set(tiles.map(t=>t.key)),missing=tiles.filter(t=>!this.cache.has(t.key));
  if(missing.length){
   const chunk=missing.slice(0,budget.batch),all=chunk.flatMap(t=>tileCandidates(t,radius,cam.profile.seed??0,surface));
   const placed=this.sample(all,cam,options,sun,width,height,time),byTile=new Map(chunk.map(t=>[t.key,[]]));
   for(const c of placed)byTile.get(c.tile)?.push(c);
   for(const [key,value] of byTile)this.cache.set(key,value);this.revision++;
  }
  for(const key of this.cache.keys()){if(this.cache.size<=384)break;if(!active.has(key))this.cache.delete(key);}
  const candidates=[],aspect=width/height;
  for(const t of tiles){const data=this.cache.get(t.key);if(!data)continue;this.stats.tiles++;
   for(const c of data){const p=c.p,world=p.map(v=>v*(1+c.h)),delta=world.map((v,i)=>v-worldEye[i]),distance=Math.hypot(...delta)*radius,horizontal=Math.hypot(...p.map((v,i)=>v-focus[i]))*radius;
    if(horizontal>budget.reach||distance>Math.max(3700,rangeM+budget.reach))continue;
    const size=c.type<6?SPECIES[c.type].height*c.scale:c.scale*(c.type===10?.65:c.type===9?1.35:1.9),depth=dot(delta,look)*radius,side=dot(delta,right)*radius;
    if(depth<-size*2&&distance>100)continue;
    if(Math.abs(side)>Math.max(0,depth)*(.48*aspect+.65)+size+60&&distance>150)continue;
    if(c.type>=6&&(options.forestProps===false||distance>(c.type===10?100:c.type===9?165:260)))continue;
    const density=(options.forestDensity??100)/100;
    if(c.rank>Math.min(1,density)*(1-.82*Math.max(0,Math.min(1,(horizontal-budget.mid)/(budget.reach-budget.mid)))))continue;
    candidates.push({c,distance,size});
   }
  }
  candidates.sort((a,b)=>a.distance-b.distance||a.c.rank-b.c.rank);
  let triangles=0;const triangleLimit=[300000,800000,1500000][budget.q];
  for(const {c,distance,size} of candidates.slice(0,budget.max)){
   let lod=c.type<6?classifyLOD(distance,size,height,budget,c.rank):distance<100?0:1;
   const variant=c.type<6?Number(c.rank>.5):0;
   let cost=this.mesh({type:c.type,lod,variant}).count/3;
   while(c.type<6&&lod<2&&triangles+cost>triangleLimit){lod++;cost=this.mesh({type:c.type,lod,variant}).count/3;}
   if(triangles+cost>triangleLimit)continue;triangles+=cost;
   const key=c.type+':'+lod+':'+variant;
   if(!this.groups.has(key))this.groups.set(key,{type:c.type,lod,variant,data:[]});
   const root=c.h-(c.type<6?Math.min(3,size*.10):.15)/radius;
   this.groups.get(key).data.push(...c.p,root,size,c.angle,c.rnd,c.rank);
   if(c.type<6){this.stats.trees++;this.stats[['near','mid','far'][lod]]++;}else this.stats.props++;
  }
  this.stats.pending=Math.max(0,missing.length-budget.batch);this.stats.cached=this.cache.size;this.stats.baked=Boolean(this.assets);
  this.uploadGroups();
 }
 mesh(group){
  const key=group.type+':'+group.lod+':'+group.variant;if(this.meshes.has(key))return this.meshes.get(key);
  const gl=this.gl,model=group.type<6?(this.assets?.get(key)??treeMesh(group.type,group.lod,group.variant)):propMesh(group.type-6,group.lod),vao=gl.createVertexArray(),vbo=gl.createBuffer(),ibo=gl.createBuffer(),instances=gl.createBuffer();
  gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,vbo);gl.bufferData(gl.ARRAY_BUFFER,model.vertices,gl.STATIC_DRAW);
  for(const [i,n,offset] of [[0,3,0],[1,3,12],[2,2,24]]){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,32,offset);}
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ibo);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,model.indices,gl.STATIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER,instances);for(const [i,offset] of [[3,0],[4,16]]){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.FLOAT,false,32,offset);gl.vertexAttribDivisor(i,1);}
  const buffers=[vbo,ibo,instances];if(model.uvs){const uv=gl.createBuffer();buffers.push(uv);gl.bindBuffer(gl.ARRAY_BUFFER,uv);gl.bufferData(gl.ARRAY_BUFFER,model.uvs,gl.STATIC_DRAW);gl.enableVertexAttribArray(5);gl.vertexAttribPointer(5,2,gl.FLOAT,false,8,0);}
  gl.bindVertexArray(null);const m={vao,instances,buffers,count:model.indices.length};this.meshes.set(key,m);return m;
 }
 uploadGroups(){const gl=this.gl;for(const group of this.groups.values()){const mesh=this.mesh(group);gl.bindBuffer(gl.ARRAY_BUFFER,mesh.instances);gl.bufferData(gl.ARRAY_BUFFER,Float32Array.from(group.data),gl.DYNAMIC_DRAW);group.count=group.data.length/8;group.mesh=mesh;this.stats.triangles+=mesh.count/3*group.count;}}
 draw(cam,options,sun,width,height,time,projection,origin,bias,shadowReady,depth=false){
  if(!this.groups.size)return;
  const gl=this.gl,u=depth?this.du:this.u;gl.useProgram(depth?this.depth:this.shader);
  for(const [k,v] of Object.entries({terrainCenter:cam.center,terrainEast:cam.east,terrainNorth:cam.north,camForward:cam.forward,camRight:cam.right,camUp:cam.up,camEye:cam.eye,sunWorld:sun,shadowOrigin:origin}))gl.uniform3fv(u[k],v);
  for(const [k,v] of Object.entries({nearClip:cam.near,farClip:cam.far,meshAspect:width/height,planetRadiusM:cam.profile.radiusM??6371000,clock:time,shadowBias:bias}))gl.uniform1f(u[k],v);
  for(const [k,v] of Object.entries({windEnabled:Number(options.forestWind!==false),shadowPass:Number(depth),sunlight:Number(options.sunlight),celestial:Number(Boolean(options.celestial)),atmosphere:Number(options.atmosphere),translucencyEnabled:Number(options.forestTranslucency!==false),shadowReady:Number(shadowReady),terrainShadow:12,photographs:10,photoMask:options.photoMask??0}))gl.uniform1i(u[k],v);
  gl.uniformMatrix3fv(u.shadowProjection,false,projection);
  for(const group of this.groups.values()){if(depth&&group.lod===2)continue;gl.uniform3fv(u.speciesTint,TINTS[group.type]);gl.bindVertexArray(group.mesh.vao);gl.drawElementsInstanced(gl.TRIANGLES,group.mesh.count,gl.UNSIGNED_SHORT,0,group.count);}
  gl.bindVertexArray(null);
 }
}
