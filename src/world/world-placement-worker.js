import {cellTransfers} from './cell-data.js';
import {transformSurface} from './world-placement.js';

self.onmessage=({data})=>{
 try{
  const surface=transformSurface(data.surface,data.placement);
  const transfers=[surface.data.buffer,surface.temperature?.buffer,surface.riverSegments?.buffer,
   surface.politics?.ownership?.buffer,surface.politics?.boundaries?.buffer,
   ...(surface.cellData?cellTransfers(surface.cellData):[])];
  self.postMessage({surface},[...new Set(transfers.filter(Boolean))]);
 }catch(error){self.postMessage({error:error.message});}
};
