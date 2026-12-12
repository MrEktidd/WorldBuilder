// Equirectangular cloud fraction from NASA Visible Earth, remapped for the
// fictional planet. Both orbital opacity and local volume use this map.
export const WEATHER_UNIT=6;
const WEATHER_URL=new URL('../assets/materials/weather-clouds.jpg',import.meta.url);

export class WeatherMap{
 constructor(gl){
  this.gl=gl;
  this.texture=gl.createTexture();
  this.upload(1,1,new Uint8Array([0]));
 }
 upload(width,height,pixels){
  const gl=this.gl;
  gl.activeTexture(gl.TEXTURE0+WEATHER_UNIT);
  gl.bindTexture(gl.TEXTURE_2D,this.texture);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,width,height,0,gl.RED,gl.UNSIGNED_BYTE,pixels);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.activeTexture(gl.TEXTURE0);
 }
 load(){
  if(!this.loading)this.loading=this.loadImage();
  return this.loading;
 }
 async loadImage(){
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),15000);
  try{
   const response=await fetch(WEATHER_URL,{credentials:'same-origin',signal:controller.signal});
   if(!response.ok)throw Error('Cloud map is unavailable');
   const image=await createImageBitmap(await response.blob());
   try{
    if(this.gl.isContextLost())return false;
    const canvas=document.createElement('canvas');
    canvas.width=image.width;canvas.height=image.height;
    const context=canvas.getContext('2d',{willReadFrequently:true});
    context.drawImage(image,0,0);
    const rgba=context.getImageData(0,0,image.width,image.height).data;
    const pixels=new Uint8Array(image.width*image.height);
    for(let i=0;i<pixels.length;i++)pixels[i]=rgba[i*4];
    this.upload(image.width,image.height,pixels);
    return true;
   }finally{image.close();}
  }catch(error){
   console.warn('Weather map unavailable',error);
   return false;
  }finally{
   clearTimeout(timer);
  }
 }
}
