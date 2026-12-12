import {rasterizeCellSlots,themePixels} from './thematic-data.js?v=0.1.85';

let cells,slots;
const width=2048,height=1024;
self.onmessage=({data:message})=>{
 if(message.cells){cells=message.cells;slots=null;return;}
 const {request,settings}=message;
 try{
  slots??=rasterizeCellSlots(cells,width,height);
  const pixels=themePixels(cells,slots,settings);
  self.postMessage({request,pixels,width,height},[pixels.buffer]);
 }catch(error){self.postMessage({request,error:error.message});}
};
