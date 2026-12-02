// Offline only. Bake bounded EZ-Tree geometry into our WebGL instance format.
import {TextureLoader,Texture} from 'three';
// Published generator initializes browser textures at import time. Geometry baking
// needs no images, so provide inert texture objects in this isolated Node tool.
TextureLoader.prototype.load=function(){return new Texture();};
const {Tree,TreePreset}=await import('@dgreenheck/ez-tree');
import {mkdir,writeFile,copyFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
const specs=['Pine Medium','Pine Small','Oak Medium','Aspen Medium','Ash Large','Ash Small'];
const output=[],recordCount=Buffer.alloc(4);recordCount.writeUInt32LE(specs.length*2*3);output.push(recordCount);
const details=[{sectionStride:2,segmentFactor:.68,leafStride:1,billboard:'single'},{sectionStride:3,segmentFactor:.5,leafStride:3,leafScale:1.55,billboard:'single'},{sectionStride:8,segmentFactor:.34,leafStride:9,leafScale:2.4,billboard:'single'}];
for(let species=0;species<specs.length;species++)for(let variant=0;variant<2;variant++){
 const tree=new Tree();
 if(!TreePreset?.[specs[species]]||typeof tree.createGeometry!=='function')throw Error('Expected EZ-Tree 1.1.0 geometry API and presets');
 tree.options.copy(structuredClone(TreePreset[specs[species]]));
 const o=tree.options;o.seed=19431+species*793+variant*107;
 o.branch.levels=Math.min(2,o.branch.levels);
 o.branch.children[0]=Math.min(o.branch.children[0],species<2?27:12);
 o.branch.children[1]=Math.min(o.branch.children[1],3);
 for(let i=0;i<=o.branch.levels;i++){o.branch.sections[i]=Math.min(o.branch.sections[i],i===0?10:5);o.branch.segments[i]=Math.min(o.branch.segments[i],i===0?7:5);}
 o.leaves.count=Math.min(o.leaves.count,species<2?14:10);o.leaves.billboard='single';
 if(species===1){o.branch.length[1]*=.72;o.branch.start[1]=Math.max(.10,o.branch.start[1]-.10);}
 if(species===5){o.branch.length[0]*=.66;o.branch.length[1]*=1.2;}
 const levels=details.map(d=>tree.createGeometry(d));
 const bounds=levels[0].branches.getAttribute('position'),leaf=levels[0].leaves.getAttribute('position');
 let max=0;for(const a of [bounds,leaf])for(let i=0;i<a.count;i++)max=Math.max(max,a.getY(i));
 if(!Number.isFinite(max)||max<=0)throw Error('Invalid tree extent');
 for(let lod=0;lod<3;lod++){
  const {branches,leaves}=levels[lod],vertices=[],uvs=[],indices=[];
  for(const [geometry,material] of [[branches,species===3?2:0],[leaves,species<2?5:6]]){
   const p=geometry.getAttribute('position'),n=geometry.getAttribute('normal'),uv=geometry.getAttribute('uv'),base=vertices.length/8;
   for(let i=0;i<p.count;i++){
    vertices.push(p.getX(i)/max,-p.getZ(i)/max,p.getY(i)/max,n.getX(i),-n.getZ(i),n.getY(i),material,.5);
    uvs.push(uv?.getX(i)??0,uv?.getY(i)??0);
   }
   const idx=geometry.getIndex();if(!idx)throw Error('Expected indexed geometry');
   for(let i=0;i<idx.count;i++)indices.push(idx.getX(i)+base);
  }
  const v=Float32Array.from(vertices),u=Float32Array.from(uvs),idx=Uint16Array.from(indices),count=v.length/8;
  if(count>=65536||indices.some(i=>i>=count)||!v.every(Number.isFinite)||!u.every(Number.isFinite)||indices.length/3>[5500,2400,1500][lod])throw Error('Geometry exceeds budget '+[species,variant,lod,count,indices.length/3]);
  const header=Buffer.alloc(20);[species,variant,lod,count,idx.length].forEach((v,i)=>header.writeUInt32LE(v,i*4));
  output.push(header,Buffer.from(v.buffer),Buffer.from(u.buffer),Buffer.from(idx.buffer));
  console.log(specs[species],variant,lod,indices.length/3,'triangles');
 }
}
const bytes=gzipSync(Buffer.concat(output),{level:9});
await mkdir('assets/vegetation',{recursive:true});
await writeFile('assets/vegetation/forest.bin.gz',bytes);
await copyFile('node_modules/@dgreenheck/ez-tree/LICENSE','assets/vegetation/EZ-TREE-LICENSE.txt');
console.log('Baked geometry bytes:',bytes.length);
