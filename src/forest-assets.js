// Bounded, versioned offline geometry pack. No runtime Three.js dependency.
const URL_PATH=new URL('../assets/vegetation/forest.bin.gz',import.meta.url);
export function decodeForestPack(buffer){
 const view=new DataView(buffer),size=view.byteLength;
 if(size<4||size>24*1024*1024)throw Error('Invalid forest asset size');
 const count=view.getUint32(0,true);if(count!==36)throw Error('Unexpected forest asset count');
 const models=new Map();let at=4;
 for(let i=0;i<count;i++){
  if(at+20>size)throw Error('Truncated model header');
  const [type,variant,lod,v,n]=Array.from({length:5},(_,j)=>view.getUint32(at+j*4,true));at+=20;
  if(type>=6||variant>=2||lod>=3||v<3||v>=65536||n%3||n>18000||at+v*40+n*2>size)throw Error('Invalid model dimensions');
  const vertices=new Float32Array(buffer.slice(at,at+v*32));at+=v*32;
  const uvs=new Float32Array(buffer.slice(at,at+v*8));at+=v*8;
  const indices=new Uint16Array(buffer.slice(at,at+n*2));at+=n*2;
  if(!vertices.every(Number.isFinite)||!uvs.every(Number.isFinite)||indices.some(i=>i>=v))throw Error('Invalid model data');
  const key=type+':'+lod+':'+variant;if(models.has(key))throw Error('Duplicate model');models.set(key,{vertices,uvs,indices});
 }
 if(at!==size)throw Error('Unexpected trailing model data');return models;
}
let pending;
export function loadForestAssets(){
 if(!pending)pending=(async()=>{const r=await fetch(URL_PATH,{credentials:'same-origin'});if(!r.ok||!r.body)throw Error('Forest assets unavailable');
  const stream=r.body.pipeThrough(new DecompressionStream('gzip'));return decodeForestPack(await new Response(stream).arrayBuffer());})();
 return pending;
}
