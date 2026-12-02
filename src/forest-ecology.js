// Geographically stable, bounded latitude-band tiles with wraparound.
export const CELL_M=12,TILE_CELLS=16;
const TAU=2*Math.PI,wrap=(v,n)=>((v%n)+n)%n;
export function hashCell(row,col,seed,salt=0){let x=(Math.imul(row+1,374761393)^Math.imul(col+1,668265263)^seed^salt)>>>0;x=Math.imul(x^(x>>>13),1274126177);return ((x^(x>>>16))>>>0)/4294967296;}
export const direction=(lon,lat)=>[Math.sin(lon)*Math.cos(lat),Math.sin(lat),Math.cos(lon)*Math.cos(lat)];
export const STAND_STRIDE=5;
export function tileLayout(radius,stride=1){const size=CELL_M*TILE_CELLS*stride,bands=Math.max(1,Math.round(Math.PI*radius/size));return {bands,step:Math.PI/bands,size};}
function bandLayout(b,radius,l){return Math.max(1,Math.round(TAU*radius*Math.cos(-Math.PI/2+(b+.5)*l.step)/l.size));}
export function visibleTiles(lon,lat,radius,reach,stride=1){
 const l=tileLayout(radius,stride),center=direction(lon,lat),b0=Math.floor((lat+Math.PI/2)/l.step),n=Math.ceil(reach/(radius*l.step))+1,out=[];
 for(let b=Math.max(0,b0-n);b<=Math.min(l.bands-1,b0+n);b++){
  const cols=bandLayout(b,radius,l),dl=TAU/cols,mid=-Math.PI/2+(b+.5)*l.step,c0=Math.floor(wrap(lon+Math.PI,TAU)/dl),half=Math.min(Math.ceil(cols/2),Math.ceil(reach/(radius*Math.max(.000001,Math.cos(mid))*dl))+2),seen=new Set();
  for(let k=-half;k<=half;k++){const c=wrap(c0+k,cols);if(seen.has(c))continue;seen.add(c);
   const p=direction(-Math.PI+(c+.5)*dl,mid),d=Math.hypot(...p.map((v,i)=>v-center[i]))*radius;
   if(d<=reach+l.size)out.push({b,c,key:stride+':'+b+':'+c,d,p});
  }
 }return out.sort((a,b)=>a.d-b.d||a.b-b.b||a.c-b.c);
}
export function surfaceBiome(s,lon,lat){const x=Math.min(s.width-1,Math.floor(wrap(lon+Math.PI,TAU)/TAU*s.width)),y=Math.min(s.height-1,Math.max(0,Math.floor((.5-lat/Math.PI)*s.height))),i=(y*s.width+x)*4;return s.data[i+2]===1?s.data[i+1]:-1;}
export function speciesFor(b,r){if(b===9)return r<.65?0:1;if(b===8)return r<.63?1:2;if(b===7||b===5)return r<.8?4:2;if(b===3)return 5;if(b===4)return r<.7?2:3;if(b===12)return r<.5?3:2;return r<.46?2:r<.72?3:r<.91?0:1;}
export function tileCandidates(tile,radius,seed,surface,stride=1){
 const l=tileLayout(radius,stride),dl=TAU/bandLayout(tile.b,radius,l),out=[],stand=stride!==1;
 const salt=stand?0x49272b:0;
 for(let j=0;j<TILE_CELLS;j++)for(let i=0;i<TILE_CELLS;i++){
  const row=tile.b*TILE_CELLS+j,col=tile.c*TILE_CELLS+i,h=s=>hashCell(row,col,seed,s^salt);
  const lat=-Math.PI/2+(tile.b+(j+.5+(h(13)-.5)*.8)/TILE_CELLS)*l.step,lon=-Math.PI+(tile.c+(i+.5+(h(37)-.5)*.8)/TILE_CELLS)*dl;
  const biome=surface?surfaceBiome(surface,lon,lat):6;if(![3,4,5,6,7,8,9,12].includes(biome))continue;
  out.push({p:direction(lon,lat),rnd:h(79),species:speciesFor(biome,h(113)),scale:.64+h(197)*.82,angle:h(223)*TAU,rank:h(257),tile:tile.key,stand});
 }return out;
}
export const SPECIES=[{name:'Pine',height:22,tint:[.16,.29,.11]},{name:'Spruce',height:25,tint:[.10,.24,.125]},{name:'Oak',height:19,tint:[.26,.38,.135]},{name:'Birch',height:17,tint:[.29,.38,.15]},{name:'Tropical hardwood',height:29,tint:[.115,.29,.105]},{name:'Acacia',height:10,tint:[.30,.34,.13]}];
export function forestBudget(quality,setting){
 const q=setting==='low'?0:setting==='ultra'?2:setting==='high'?1:quality==='performance'?0:quality==='high'?2:1;
 return {q,reach:[650,1050,1400][q],standReach:[2800,5000,6800][q],max:[1400,3400,5800][q],standMax:[650,1500,2600][q],
  near:[85,135,190][q],mid:[320,635,850][q],batch:[3,5,7][q],standBatch:[2,3,5][q],triangles:[250000,650000,1350000][q]};
}
export function classifyLOD(distance,height,screenHeight,b,rank){const projected=height*screenHeight/(.96*Math.max(distance,1)),jitter=.85+.3*rank;return distance<b.near*jitter&&projected>24?0:distance<b.mid*jitter&&projected>12?1:2;}
