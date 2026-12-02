// Continuous visual fields are derived from the authoritative categorical raster.
// RGB is premultiplied by land coverage; RG stores relative elevation and coverage.
export const PALETTE=[
 [87,104,75],[180,151,105],[140,128,101],[124,133,74],[101,126,72],
 [78,111,62],[65,103,64],[44,83,56],[48,91,67],[61,89,72],
 [123,122,102],[211,219,218],[63,105,78]
];
export function buildVisualFields(surface){
 const {width,height,data}=surface,n=width*height;
 if(data.length!==n*4)throw Error('Invalid surface length');
 const color=new Uint8Array(n*4),elevation=new Uint8Array(n*2);
 for(let i=0,j=0,k=0;i<n;i++,j+=4,k+=2){
  if(data[j+2]!==1)continue;
  const rgb=PALETTE[data[j+1]]||PALETTE[0];
  color[j]=rgb[0];color[j+1]=rgb[1];color[j+2]=rgb[2];color[j+3]=255;
  elevation[k]=Math.round(Math.max(0,Math.min(80,data[j]-20))*255/80);elevation[k+1]=255;
 }
 return {width,height,color,elevation};
}
