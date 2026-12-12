// The immutable source atlas is the fast path until a project changes ownership.
// A worker retains one cell-slot raster and derives the updated display and
// resource ownership from patches, without modifying the foundation.
export class PoliticalLayer {
 constructor(install,fail,waiting){this.install=install;this.fail=fail;this.waiting=waiting;}
 reset(surface){
  this.worker?.terminate();
  this.worker=null;
  this.surface=surface;
  this.key=null;
  this.result=null;
  this.pending=null;
  this.sequence=(this.sequence??0)+1;
 }
 update(directory){
  if(!this.surface)return;
  const {politics:source,width,height}=this.surface;
  this.states=[...directory.states.values()];
  const cells=directory.cells;
  const masked=cells.mask.has('state');
  const edited=cells.data&&cells.layers.has('state');
  if(!edited){
   if(this.pending!==null){this.sequence++;this.pending=null;}
   const baseline=masked?null:source;
   const key=masked?'uninhabited':'source';
   if(this.result?.key!==key)this.result={key,...baseline,width,height,
    ownership:baseline?.ownership??new Uint16Array(),boundaries:baseline?.boundaries??new Float32Array()};
   this.install({...this.result,states:this.states});
   return;
  }
  const key=[cells.layerRevision('state'),...this.states.map(state=>state.id)].join('/');
  if(this.result?.key===key){
   this.install({...this.result,states:this.states});
   return;
  }
  if(this.pending===key)return;
  if(!this.worker){
   const worker=new Worker(new URL('./political-worker.js',import.meta.url),{type:'module'});
   this.worker=worker;
   worker.postMessage({cells:cells.data,width,height});
   worker.onmessage=({data})=>{
    if(data.sequence!==this.sequence)return;
    this.pending=null;
    if(data.error){this.fail(data.error);return;}
    this.result=data;
    this.install({...data,states:this.states});
   };
   worker.onerror=()=>{
    this.pending=null;
    this.worker?.terminate();
    this.worker=null;
    this.fail('Political layers could not be rebuilt.');
   };
  }
  if(this.pending===null)this.waiting();
  this.pending=key;
  this.worker.postMessage({key,sequence:++this.sequence,states:this.states.map(state=>state.id),
   masked,patches:cells.rowPatches().flatMap(([row,patch])=>
    Object.hasOwn(patch,'state')?[[row,patch.state]]:[])});
 }
}
