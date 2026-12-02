// Original opacity atlases: tilted leaf lobes and fine needle sprays.
// Stored in two reserved layers of the existing photographic texture array.
export const NEEDLE_LAYER=7,LEAF_LAYER=8;
export function foliageMask(kind,size=512){
 const data=new Uint8Array(size*size);
 function ellipse(cx,cy,rx,ry,angle){
  const c=Math.cos(angle),s=Math.sin(angle),rad=Math.max(rx,ry)*size+2;
  const x0=Math.max(0,Math.floor(cx*size-rad)),x1=Math.min(size-1,Math.ceil(cx*size+rad)),y0=Math.max(0,Math.floor(cy*size-rad)),y1=Math.min(size-1,Math.ceil(cy*size+rad));
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const dx=(x+.5)/size-cx,dy=(y+.5)/size-cy,u=(dx*c+dy*s)/rx,v=(-dx*s+dy*c)/ry,d=u*u+v*v;
   if(d<1.18){const value=Math.round(Math.max(0,Math.min(1,(1.13-d)*5))*255),i=y*size+x;if(value>data[i])data[i]=value;}
  }
 }
 // central twig and alternating curved branches.
 ellipse(.50,.48,kind===0?.008:.012,.43,0);
 if(kind===0){
  for(let j=0;j<11;j++){
   const y=.10+j*.078,spread=.36*(1-j/14);
   for(const sign of [-1,1]){
    for(let k=0;k<10;k++){
     const t=(k+.3)/10,x=.5+sign*spread*t,cy=y+.10*t,needle=.085*(1-t*.32);
     ellipse(x,cy,needle,.011,sign*(.73+.18*Math.sin(k*2+j)));
     ellipse(x,cy,needle*.91,.010,sign*(-.80+.15*Math.cos(k*3+j)));
    }
   }
  }
  ellipse(.5,.89,.025,.09,0);
 }else{
  for(let j=0;j<8;j++){
   const y=.14+j*.096,spread=.28*(.70+.30*Math.sin(j*.6+.5));
   for(const sign of [-1,1]){
    ellipse(.5+sign*spread*.49,y+.025,spread*.55,.009,sign*.25);
    ellipse(.5+sign*spread*.90,y+.057,.133,.083,sign*(.47+j%3*.19));
    ellipse(.5+sign*spread*.39,y+.083,.104,.065,sign*.80);
    ellipse(.5+sign*spread*.66,y-.008,.078,.050,sign*-.48);
   }
  }
  ellipse(.5,.91,.07,.10,0);
 }
 return data;
}
