// CC0 diffuse materials bundled locally; attribution in docs/materials.md.
// Requested once on first 3D activation; never block navigation.
export const MATERIALS=[
 {name:'Grass 004',url:new URL('../assets/materials/turf-color.jpg',import.meta.url).href},
 {name:'Aerial Rocks 02',url:new URL('../assets/materials/mountain-rock-color.jpg',import.meta.url).href},
 {name:'Dry Ground Rocks',url:new URL('../assets/materials/dry-ground-color.jpg',import.meta.url).href}
];
export const PHOTO_SIZE=512;
export function normalizePhoto(rgba){const n=rgba.length/4,out=new Uint8Array(n);let mean=0;for(let i=0;i<n;i++)mean+=.2126*rgba[i*4]+.7152*rgba[i*4+1]+.0722*rgba[i*4+2];mean/=n;for(let i=0;i<n;i++){const l=.2126*rgba[i*4]+.7152*rgba[i*4+1]+.0722*rgba[i*4+2];out[i]=Math.round(Math.max(0,Math.min(255,128+(l-mean)*1.35)));}return out;}
export async function loadPhoto(url){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
 try{const response=await fetch(url,{signal:controller.signal,cache:'force-cache',credentials:'omit'});if(!response.ok)throw Error('Material download failed');const image=await createImageBitmap(await response.blob());try{const canvas=document.createElement('canvas');canvas.width=canvas.height=PHOTO_SIZE;const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0,PHOTO_SIZE,PHOTO_SIZE);return normalizePhoto(ctx.getImageData(0,0,PHOTO_SIZE,PHOTO_SIZE).data);}finally{image.close();}}finally{clearTimeout(timer);}
}
