// Periodic 3D material feature atlas. Baked once, no per-pixel nearest-point search.
// R: individual peak profile; G: softly lit crown; B: cell variation; A: ridge/valley proximity.
export function buildFeatureVolume(size=64,cells=8){
 if(!Number.isInteger(size)||!Number.isInteger(cells)||size<cells*4||cells<2)throw Error('Invalid material atlas size');
 let seed=0x4d6f756e;const rand=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296;};
 const points=new Float32Array(cells**3*5);
 for(let i=0;i<points.length;i+=5){points[i]=.17+rand()*.66;points[i+1]=.17+rand()*.66;points[i+2]=.17+rand()*.66;points[i+3]=.62+rand()*.38;points[i+4]=rand();}
 const wrap=x=>(x+cells)%cells,byte=x=>Math.round(Math.max(0,Math.min(1,x))*255),data=new Uint8Array(size**3*4);
 for(let z=0;z<size;z++)for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const px=(x+.5)*cells/size,py=(y+.5)*cells/size,pz=(z+.5)*cells/size,ix=Math.floor(px),iy=Math.floor(py),iz=Math.floor(pz);
  let first=Infinity,second=Infinity,dx=0,dy=0,dz=0,weight=0,variation=0;
  for(let oz=-1;oz<=1;oz++)for(let oy=-1;oy<=1;oy++)for(let ox=-1;ox<=1;ox++){
   const cx=ix+ox,cy=iy+oy,cz=iz+oz,i=((wrap(cz)*cells+wrap(cy))*cells+wrap(cx))*5;
   const a=px-cx-points[i],b=py-cy-points[i+1],c=pz-cz-points[i+2],d=a*a+b*b+c*c;
   if(d<first){second=first;first=d;dx=a;dy=b;dz=c;weight=points[i+3];variation=points[i+4];}else if(d<second)second=d;
  }
  const r=Math.sqrt(first),crest=Math.max(0,1-r/.88),edge=Math.min(1,(Math.sqrt(second)-r)*2.2);
  const crown=Math.sqrt(Math.max(0,1-(r/.83)**2)),light=(-dx*.52-dy*.69+dz*.38)/Math.max(.25,r);
  const i=((z*size+y)*size+x)*4;
  data[i]=byte(crest**1.65*weight);
  data[i+1]=byte(.20+.55*crown+.20*light*crown);
  data[i+2]=byte(variation);
  data[i+3]=byte(edge);
 }
 return {size,cells,data};
}
