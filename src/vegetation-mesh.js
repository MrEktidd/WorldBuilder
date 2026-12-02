// Original procedural geometry, common silhouette and deterministic variants across LODs.
// Interleaved position XYZ, normal XYZ, material, variation.
const TAU=Math.PI*2;
function rng(seed){let x=seed>>>0;return()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296;};}
const add=(a,b)=>a.map((v,i)=>v+b[i]),mul=(a,s)=>a.map(v=>v*s),sub=(a,b)=>a.map((v,i)=>v-b[i]),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=v=>mul(v,1/(Math.hypot(...v)||1));
function builder(){const v=[],idx=[];return {v,idx,vert(p,n,m,k){const i=v.length/8;v.push(...p,...n,m,k);return i;},tri(a,b,c){idx.push(a,b,c);},finish(){return {vertices:Float32Array.from(v),indices:Uint16Array.from(idx)};}};}
function cylinder(b,a,z,r0,r1,sides,mat,k){const axis=unit(sub(z,a)),u=unit(cross(axis,Math.abs(axis[2])>.9?[1,0,0]:[0,0,1])),w=cross(axis,u),start=b.v.length/8;
 for(let ring=0;ring<2;ring++)for(let j=0;j<sides;j++){const t=j*TAU/sides,n=add(mul(u,Math.cos(t)),mul(w,Math.sin(t)));b.vert(add(ring?z:a,mul(n,ring?r1:r0)),n,mat,k);}
 for(let j=0;j<sides;j++){const a=start+j,c=start+(j+1)%sides;b.tri(a,c,a+sides);b.tri(c,c+sides,a+sides);}}
function crown(b,center,radii,sides,rings,mat,k,seed){const rand=rng(seed),start=b.v.length/8;
 for(let y=0;y<=rings;y++)for(let x=0;x<sides;x++){const t=TAU*x/sides,phi=Math.PI*y/rings,rad=Math.sin(phi),f=.86+rand()*.28,n=[Math.cos(t)*rad,Math.sin(t)*rad,Math.cos(phi)],p=n.map((v,i)=>center[i]+v*radii[i]*f);b.vert(p,unit(n.map((v,i)=>v/Math.max(.01,radii[i]))),mat,k);}
 for(let y=0;y<rings;y++)for(let x=0;x<sides;x++){const a=start+y*sides+x,c=start+y*sides+(x+1)%sides;b.tri(a,c,a+sides);b.tri(c,c+sides,a+sides);}}
// Fine irregular foliage sprays extend past the solid inner crown. Every
// spray has its own tilted plane and tapered lobes; no whole-tree cards.
function spray(b,center,axis,length,width,k){
 const a=unit(axis),side=unit(cross(a,Math.abs(a[2])>.88?[0,1,0]:[0,0,1])),up=unit(cross(side,a));
 const tip=add(center,mul(a,length)),middle=add(center,mul(a,length*.48)),root=add(center,mul(a,-length*.12));
 const points=[root,add(middle,mul(side,width)),add(tip,mul(up,-length*.12)),add(middle,mul(side,-width)),add(middle,mul(up,width*.30))];
 const start=b.v.length/8;for(const p of points)b.vert(p,up,4,k);
 for(let i=0;i<4;i++)b.tri(start+i,start+(i+1)%4,start+4);
}
export function treeMesh(species,lod,variant=0){
 const b=builder(),rand=rng(711+species*103+variant*997),pine=species<2,acacia=species===5,tropic=species===4,sides=lod===0?7:lod===1?5:4,sections=lod===0?5:lod===1?3:1;
 let prev=[0,0,-.12];
 for(let i=1;i<=sections;i++){const t=i/sections,z=pine?t*.98:t*.82,p=[Math.sin(t*3+variant)*.022*t,Math.cos(t*4+variant)*.018*t,z];cylinder(b,prev,p,(1-(i-1)/sections)*.022+.002,(1-t)*.022+.001,sides,species===3?2:0,.5);prev=p;}
 const count=pine?(species===1?9:7):acacia?5:tropic?8:7;
 for(let i=0;i<count;i++){
  const t=i/Math.max(1,count-1),ang=i*2.399963+variant*.75+rand()*.45,spread=pine?(.19*(1-t)+.024)*(species===0?1:.78):acacia?.39:tropic?.31:.28;
  const rad=spread*(.65+rand()*.30),z=pine?.23+.67*t:acacia?.69+.13*t:tropic?.56+.31*t:.45+.42*t,tip=[Math.cos(ang)*rad,Math.sin(ang)*rad,z],base=[0,0,z-(pine?.055:.20)],k=rand();
  if(lod<2&&(lod===0||i%2===0))cylinder(b,base,tip,pine?.008:.013,.002,sides,0,k);
  const r=pine?[spread*.85,spread*.75,.09+spread*.24]:acacia?[.23,.22,.08]:[spread*.75,spread*.70,tropic?.19:.16];
  crown(b,tip,r,lod===0?8:lod===1?5:4,lod===0?5:lod===1?3:2,1,k,991+species*33+i*69+variant*7);
  if(lod===0){for(let j=0;j<2;j++){const a=ang+j*2.1,p=add(tip,[Math.cos(a)*r[0]*.55,Math.sin(a)*r[1]*.55,r[2]*.25]);crown(b,p,r.map(x=>x*.55),5,3,1,k,771+i*51+j*13);}
   for(let j=0;j<(pine?9:7);j++){const a=ang+j*2.399963+rand()*.55,rad=.65+rand()*.4,p=add(tip,[Math.cos(a)*r[0]*rad,Math.sin(a)*r[1]*rad,(rand()-.48)*r[2]*1.25]);spray(b,p,[Math.cos(a),Math.sin(a),pine?-.12-rand()*.3:(rand()-.45)*.9],Math.max(.012,r[0]*.78),r[0]*(pine?.27:.42),rand());}
  }
 }
 if(pine)crown(b,[0,0,.93],[.055,.055,.12],lod===0?7:4,lod===0?4:2,1,.6,99);
 return b.finish();
}

// Closed upper silhouettes for the distant LODs. The lower skirts tuck
// into slopes so a stand can share one terrain sample for several crowns.
const STAND_CROWNS=4,STAND_SIDES=5;
export const STAND_TRIANGLES=STAND_CROWNS*STAND_SIDES*3;
export function canopyMesh(species,stand,variant=0){
 const b=builder(),rand=rng(1631+species*271+variant*997),conifer=species<2;
 if(!stand){
  cylinder(b,[0,0,-.08],[0,0,conifer?.81:.67],species===3?.019:.032,.008,5,species===3?2:0,.5);
  if(conifer){
   // Several flares along one crown preserve the branching outline from below.
   const rings=[[.16,.080],[.23,.238],[.38,.120],[.44,.191],[.58,.079],[.62,.139],[.77,.057],[.80,.086],[.93,.035]];
   const sides=7,turn=rand()*TAU,start=b.v.length/8;
   for(const [ring,[z,r]] of rings.entries())for(let j=0;j<sides;j++){
    const a=turn+j*TAU/sides+(ring%2)*.15,nx=Math.cos(a),ny=Math.sin(a),width=r*(species===1?.87:1)*(.83+.35*rand());
    b.vert([nx*width+z*.04,ny*width,z],unit([nx,ny,.34+z*.42]),1,.34+rand()*.40);
   }
   const tip=b.vert([.035,-.01,1.03],[0,0,1],1,.85);
   for(let i=0;i<rings.length;i++)for(let j=0;j<sides;j++){
    const a=start+i*sides+j,c=start+i*sides+(j+1)%sides;
    if(i===rings.length-1)b.tri(a,c,tip);
    else{b.tri(a,c,a+sides);b.tri(c,c+sides,a+sides);}
   }
  }else{
   const wide=species===5?1.46:species===4?1.16:1;
   const lift=species===5?.09:0;
   crown(b,[.015,.025,.69+lift],[.295*wide,.265*wide,.30-lift],7,4,1,.57,389+variant*313);
   for(let i=0;i<3;i++){
    const angle=i*2.399963+rand()*.45,offset=(.14+rand()*.085)*wide;
    crown(b,[Math.cos(angle)*offset,Math.sin(angle)*offset,.55+lift+rand()*.18],[.195*wide,.166*wide,.205-lift*.5],6,3,1,.28+i*.17,415+i*29+variant*313);
   }
  }
  return b.finish();
 }
 const count=STAND_CROWNS,sides=STAND_SIDES;
 for(let i=0;i<count;i++){
  const angle=i*2.399963+rand()*.5,spread=i===0?0:.40+rand()*.29;
  const x=Math.cos(angle)*spread,y=Math.sin(angle)*spread;
  const height=i===0?1:.57+rand()*.37;
  const width=(conifer?.263:species===5?.49:.37)*(i===0?1:.82+rand()*.31);
  const skirt=-.53,shoulder=conifer?.36:.72;
  const start=b.v.length/8,turn=rand()*TAU;
  for(let ring=0;ring<2;ring++)for(let j=0;j<sides;j++){
   const a=turn+j*TAU/sides,nx=Math.cos(a),ny=Math.sin(a),variation=.90+rand()*.18;
   const r=width*variation*(ring?1:.78);
   b.vert([x+nx*r,y+ny*r,(ring?shoulder:skirt)*height],unit([nx,ny,ring?.47:-.23]),1,.28+i*.18);
  }
  const tip=b.vert([x+width*.18,y-width*.14,height],[0,0,1],1,.28+i*.18);
  for(let j=0;j<sides;j++){
   const a=start+j,c=start+(j+1)%sides;
   b.tri(a,c,a+sides);b.tri(c,c+sides,a+sides);b.tri(a+sides,c+sides,tip);
  }
 }
 return b.finish();
}
export function propMesh(type,lod=0){
 const b=builder();
 if(type===0){for(let i=0;i<5;i++){const a=i*2.4;crown(b,[Math.cos(a)*.26,Math.sin(a)*.26,.30+(i%2)*.1],[.35,.31,.42],lod?4:6,lod?2:3,1,.4+i*.08,441+i);}}
 else if(type===1)crown(b,[0,0,.22],[.55,.42,.45],lod?5:8,lod?3:5,3,.55,556);
 else if(type===2){cylinder(b,[-.48,0,.08],[.48,.08,.15],.12,.075,lod?5:8,0,.4);cylinder(b,[.08,.05,.12],[.25,.34,.22],.055,.014,5,0,.3);}
 else if(type===3){
  // Radial arching fern fronds, with alternating paired pinnae.
  for(let i=0;i<(lod?5:8);i++){
   const a=i*2.399963,e=[Math.cos(a),Math.sin(a),0],side=[-e[1],e[0],0];
   for(let j=0;j<(lod?4:7);j++){
    const t=(j+.5)/(lod?4:7),center=add(mul(e,t*.60),[0,0,.60*Math.sin(t*2.25)]),width=.14*Math.sin(t*Math.PI);
    for(const sign of [-1,1])spray(b,center,add(mul(side,sign),mul(e,.4)),width,.025,.5+i*.03);
   }
  }
 }else{
  // Thin, bent blade silhouettes, rather than a flat grass billboard.
  for(let i=0;i<(lod?7:13);i++){
   const a=i*2.399963,e=[Math.cos(a),Math.sin(a),0],s=[-e[1],e[0],0],base=mul(e,.035+i%3*.02),h=.27+(i%5)*.045;
   const p=[add(base,mul(s,.018)),add(base,mul(s,-.018)),add(add(base,mul(e,.10)),[0,0,h*.56]),add(add(base,mul(e,.23)),[0,0,h])],start=b.v.length/8;
   for(const v of p)b.vert(v,s,4,.35+i*.04);b.tri(start,start+1,start+2);b.tri(start,start+2,start+3);
  }
 }
 return b.finish();
}
