import {longitude} from './cell-index.js';

export function politicalGeometry(cells,raster,{states,masked,patches}){
 const patch=new Map(patches);
 const slots=new Map(states.map((id,index)=>[id,index+1]));
 const Wide=states.length>65535?Uint32Array:Uint16Array;
 const rows=new Wide(cells.ids.length+1);
 for(let row=0;row<cells.ids.length;row++){
  if(cells.kinds[row]===1)rows[row+1]=slots.get(patch.get(row)??(masked?0:cells.columns.state?.[row]))??0;
 }
 const ownership=new Wide(raster.length);
 for(let i=0;i<raster.length;i++)ownership[i]=rows[raster[i]];
 const edges=new Map();
 const v=cells.vertices;
 const coord=index=>Math.round(longitude(v[index*2])*1e5)+','+Math.round(v[index*2+1]*1e5);
 for(let row=0;row<cells.ids.length;row++){
  const owner=rows[row+1];
  if(!owner)continue;
  for(let ring=cells.cellRings[row];ring<cells.cellRings[row+1];ring++){
   const start=cells.ringStarts[ring],end=cells.ringStarts[ring+1];
   for(let i=start,j=end-1;i<end;j=i++){
    const a=cells.ringVertices[i],b=cells.ringVertices[j];
    if(v[a*2]===v[b*2]&&v[a*2+1]===v[b*2+1])continue;
    const left=cells.format==='fmg'?Math.min(a,b):coord(a);
    const right=cells.format==='fmg'?Math.max(a,b):coord(b);
    const key=cells.format==='fmg'?left*(v.length/2)+right:left<right?left+':'+right:right+':'+left;
    if(!edges.has(key))edges.set(key,{a,b,owner,other:0});
    else {
     const edge=edges.get(key);
     if(edge?.owner===owner)edges.set(key,null);
     else if(edge)edge.other=owner;
    }
   }
  }
 }
 const boundaries=[],boundaryOwners=[];
 for(const edge of edges.values()){
  if(!edge)continue;
  const {a,b,owner,other}=edge;
  boundaries.push(v[a*2],v[a*2+1],v[b*2],v[b*2+1]);
  boundaryOwners.push(states[owner-1],states[other-1]??0);
 }
 return {ownership,boundaries:Float32Array.from(boundaries),boundaryOwners};
}
