// Unit 15 is reserved for the orbital photograph; unit 6 belongs to weather.
export const ORBIT_BACKGROUND_UNIT=15;
const DEFAULT_IMAGE=new URL('../assets/orbit-background.webp',import.meta.url);
const DB='worldbuilder-orbital-background',STORE='images',KEY='custom';
function database(){return new Promise((resolve,reject)=>{const request=indexedDB.open(DB,1);request.onupgradeneeded=()=>request.result.createObjectStore(STORE);request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});}
async function storage(mode,operation){const db=await database();try{return await new Promise((resolve,reject)=>{const tx=db.transaction(STORE,mode),req=operation(tx.objectStore(STORE));tx.oncomplete=()=>resolve(req.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('Background storage aborted'));});}finally{db.close();}}
export class OrbitBackground{
 constructor(gl){this.gl=gl;this.texture=gl.createTexture();this.ready=false;this.aspect=1;this.enabled=true;this.revision=0;this.setBitmap(null);}
 setBitmap(bitmap){
  const gl=this.gl;if(gl.isContextLost())return;
  gl.activeTexture(gl.TEXTURE0+ORBIT_BACKGROUND_UNIT);gl.bindTexture(gl.TEXTURE_2D,this.texture);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  if(bitmap){gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,bitmap);this.aspect=bitmap.width/bitmap.height;this.ready=true;}
  else{gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([0,0,0,255]));this.ready=false;}
  gl.activeTexture(gl.TEXTURE0);
 }
 async decode(blob,revision){
  let bitmap=await createImageBitmap(blob);
  try{const max=Math.min(4096,this.gl.getParameter(this.gl.MAX_TEXTURE_SIZE));if(Math.max(bitmap.width,bitmap.height)>max){const ratio=max/Math.max(bitmap.width,bitmap.height),smaller=await createImageBitmap(bitmap,{resizeWidth:Math.max(1,Math.round(bitmap.width*ratio)),resizeHeight:Math.max(1,Math.round(bitmap.height*ratio)),resizeQuality:'high'});bitmap.close();bitmap=smaller;}
   if(revision!==this.revision)return false;this.setBitmap(bitmap);return true;
  }finally{bitmap.close();}
 }
 async loadDefault(revision){try{const r=await fetch(DEFAULT_IMAGE,{credentials:'same-origin'});if(!r.ok)return false;return await this.decode(await r.blob(),revision);}catch{return false;}}
 async restore(){
  const revision=++this.revision;
  try{const item=await storage('readonly',s=>s.get(KEY));if(item?.blob&&await this.decode(item.blob,revision))return item.name||'Custom space image';}catch(error){console.warn('Background restore unavailable',error);}
  return await this.loadDefault(revision)?'Bundled space image':'Procedural stars';
 }
 async choose(file){
  if(!file||!['image/webp','image/png','image/jpeg','image/avif'].includes(file.type))throw Error('Choose a WebP, PNG, JPEG or AVIF image.');
  if(file.size>25*1024*1024)throw Error('Choose an image smaller than 25 MB.');
  const revision=++this.revision;
  if(!await this.decode(file,revision))return null;
  let saved=true;try{await storage('readwrite',s=>s.put({blob:file,name:file.name},KEY));}catch{saved=false;}
  return {name:file.name,saved};
 }
 async reset(){const revision=++this.revision;this.setBitmap(null);try{await storage('readwrite',s=>s.delete(KEY));}catch(error){console.warn('Background reset could not persist',error);}return await this.loadDefault(revision)?'Bundled space image':'Procedural stars';}
 bind(u){const gl=this.gl;gl.uniform1i(u.orbitBackgroundEnabled,Number(this.ready&&this.enabled));gl.uniform1f(u.orbitBackgroundAspect,this.aspect);}
}
