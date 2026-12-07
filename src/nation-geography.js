import {BIOMES} from './geo.js';

// Area on the unit sphere. Apply the project's radius when displaying values
// so changing units or world size doesn't require another raster scan.
export function measureNationGeography({width,height,data},ownership,stateCount){
  if(!ownership?.length || !stateCount)return [];
  const stats=new Array(stateCount+1);
  const latitudeStep=Math.PI/height;
  const longitudeStep=2*Math.PI/width;
  let north=1;
  for(let y=0;y<height;y++){
    const south=Math.cos((y+1)*latitudeStep);
    const area=(north-south)*longitudeStep;
    north=south;
    const row=y*width;
    for(let x=0;x<width;x++){
      const cell=row+x,slot=ownership[cell],offset=cell*4;
      if(!slot || slot>stateCount || data[offset+2]!==1)continue;
      const stat=stats[slot]??={area:0,minHeight:null,maxHeight:null,
        biomes:new Float64Array(BIOMES.length),coastal:false,neighbours:new Set()};
      stat.area+=area;
      const biome=data[offset+1];
      stat.biomes[biome<BIOMES.length?biome:0]+=area;
      const level=data[offset];
      if(level>=20){
        stat.minHeight=Math.min(stat.minHeight??level,level);
        stat.maxHeight=Math.max(stat.maxHeight??level,level);
      }

      // Side contacts count. Corner contacts don't. Longitude wraps at the seam.
      const west=x>0?cell-1:row+width-1;
      const east=x+1<width?cell+1:row;
      if(!stat.coastal)stat.coastal=data[west*4+2]===0 || data[east*4+2]===0 ||
        (y>0 && data[(cell-width)*4+2]===0) ||
        (y+1<height && data[(cell+width)*4+2]===0);
      addNeighbour(stat,ownership,data,east,slot,stateCount);
      if(y+1<height)addNeighbour(stat,ownership,data,cell+width,slot,stateCount);
    }
  }
  // Each shared edge was visited once. Make the relationship reciprocal.
  for(let slot=1;slot<stats.length;slot++){
    const stat=stats[slot];
    if(!stat)continue;
    for(const other of stat.neighbours)stats[other].neighbours.add(slot);
  }
  return stats;
}

function addNeighbour(stat,ownership,data,cell,slot,stateCount){
  const other=ownership[cell];
  if(other && other!==slot && other<=stateCount && data[cell*4+2]===1)stat.neighbours.add(other);
}
