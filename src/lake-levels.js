// Estimated lake surface elevations from adjoining land, at half source resolution.
// Each connected lake gets one level. Oceans remain at the zero datum.
export function buildLakeLevels(s){
 const w=Math.min(2048,s.width),h=Math.min(1024,s.height),n=w*h,kind=new Uint8Array(n),height=new Uint8Array(n),out=new Uint8Array(n),visited=new Uint8Array(n),queue=new Int32Array(n);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;let land=0,lake=0,total=0,hs=0;for(let yy=Math.floor(y*s.height/h);yy<Math.floor((y+1)*s.height/h);yy++)for(let xx=Math.floor(x*s.width/w);xx<Math.floor((x+1)*s.width/w);xx++){const k=(yy*s.width+xx)*4;total++;if(s.data[k+2]===2)lake++;if(s.data[k+2]===1){land++;hs+=s.data[k];}}kind[i]=lake>0&&lake>=land?2:land>=total*.5?1:0;height[i]=land?Math.round(hs/land):0;}
 const neighbors=(i,fn)=>{const x=i%w,y=Math.floor(i/w);fn(y*w+(x+w-1)%w);fn(y*w+(x+1)%w);if(y)fn(i-w);if(y<h-1)fn(i+w);};
 for(let i=0;i<n;i++){if(kind[i]!==2||visited[i])continue;let tail=1,head=0,count=0;const hist=new Uint32Array(101);queue[0]=i;visited[i]=1;
  while(head<tail){const p=queue[head++];neighbors(p,j=>{if(kind[j]===2&&!visited[j]){visited[j]=1;queue[tail++]=j;}else if(kind[j]===1){hist[Math.min(100,height[j])]++;count++;}});}
  let level=20,k=0;for(let v=0;v<=100&&count;v++){k+=hist[v];if(k>=count*.25){level=Math.max(20,v-1);break;}}
  const value=Math.round(Math.max(0,Math.min(80,level-20))*255/80);for(let j=0;j<tail;j++)out[queue[j]]=value;
 }
 // Extend the flat level a few pixels onto adjacent land for the shore ramp.
 let a=out,b=new Uint8Array(n);for(let pass=0;pass<4;pass++){b.set(a);for(let i=0;i<n;i++)if(kind[i]===1&&!a[i]){let v=0;neighbors(i,j=>{v=Math.max(v,a[j]);});b[i]=v;}[a,b]=[b,a];}
 return {width:w,height:h,data:a};
}
