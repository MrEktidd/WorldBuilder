import {applyRiverAlpha,deriveRivers,geoPoint,makeRiver} from '../src/river-model.js';

export const riverRadius=6371000;
const degreesPerMetre=180/(Math.PI*riverRadius);
const riverBend=northing=>168*Math.sin(northing/550)+295*Math.sin(northing/1360);

export function makeRiverValley(){
 const width=512,height=256,data=new Uint8Array(width*height*4);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const east=(x+.5-width/2)/width,north=(height/2-y-.5)/height;
  const land=Math.hypot(east,north)<.36;
  const foothills=(1-Math.exp(-((east/.021)**2)))*28;
  const hills=8*Math.sin(35*east+12*north)**2+5*Math.sin(25*north-57*east)**2;
  const level=land?Math.round(33+foothills+hills):0;
  data.set([level,land?6:0,Number(land),0],(y*width+x)*4);
 }
 const nodes=[];
 for(let north=-8400;north<=8400;north+=350)nodes.push(geoPoint(riverBend(north)*degreesPerMetre,north*degreesPerMetre));
 const riverModel=[makeRiver('valley',nodes,{name:'Valley River',discharge:245,worldbuilderWidth:.72})];
 const {alpha,segments}=deriveRivers(riverModel,width,height);
 applyRiverAlpha(data,alpha);
 return {width,height,data,riverModel,riverSegments:segments};
}
