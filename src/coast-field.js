// Signed, capped distance to the opposite land/water class in source texels.
// Exact separable Euclidean transform in the cylindrical raster metric; longitude
// wraps. This is an illustrative shore-distance field, not measured bathymetry.
export const COAST_RANGE=32;
const INF=1e12;
function edt(src,len,out,v,z){
 let k=0;v[0]=0;z[0]=-Infinity;z[1]=Infinity;
 for(let q=1;q<len;q++){
  let p=v[k],s=((src[q]+q*q)-(src[p]+p*p))/(2*(q-p));
  while(k>0&&s<=z[k]){p=v[--k];s=((src[q]+q*q)-(src[p]+p*p))/(2*(q-p));}
  v[++k]=q;z[k]=s;z[k+1]=Infinity;
 }
 k=0;for(let q=0;q<len;q++){while(z[k+1]<q)k++;const p=v[k];out[q]=(q-p)*(q-p)+src[p];}
}
export function buildCoastField({width:w,height:h,data}){
 if(w<1||h<1||data.length!==w*h*4)throw Error('Invalid coast source');
 const n=w*h,field=new Uint8Array(n),temp=new Float32Array(n),max=Math.max(w*3,h);
 const src=new Float64Array(max),dst=new Float64Array(max),v=new Int32Array(max),z=new Float64Array(max+1);
 const isLand=i=>data[i*4+2]===1;
 for(const target of [true,false]){
  for(let x=0;x<w;x++){
   for(let y=0;y<h;y++)src[y]=isLand(y*w+x)===target?0:INF;
   edt(src,h,dst,v,z);for(let y=0;y<h;y++)temp[y*w+x]=dst[y];
  }
  for(let y=0;y<h;y++){
   const row=y*w;
   // Three repeated copies make the central copy periodic at the dateline.
   for(let x=0;x<w;x++){const d=temp[row+x];src[x]=d;src[x+w]=d;src[x+2*w]=d;}
   edt(src,3*w,dst,v,z);
   for(let x=0;x<w;x++){const i=row+x;if(isLand(i)===target)continue;
    const distance=Math.min(COAST_RANGE,Math.max(0,Math.sqrt(dst[x+w])-.5));
    const signed=target?-distance:distance;
    field[i]=Math.round(127.5+127.5*signed/COAST_RANGE);
   }
  }
 }
 return {width:w,height:h,data:field};
}
export function decodeCoast(value){return (value/255*2-1)*COAST_RANGE;}
