import {clamp} from './geo.js';
import {angle,cross,dot} from './planet-model.js';

export function segments({centers,radius,breaks}) {
 const output=[];
 const cut=new Set(breaks);
 const normal=v=>{const length=Math.hypot(...v);return v.map(value=>value/length);};
 for(let i=0;i<centers.length;i++){
  const a=centers[i], b=centers[i+1];
  if(b&&!cut.has(i+1)&&(breaks||angle(a,b)<radius*1.05)){
   const delta=b.map((value,k)=>value-a[k]);
   if(Math.hypot(...delta)>1e-10)output.push({
    center:normal(a.map((value,k)=>value+b[k])), east:normal(delta),
    span:Math.tan(angle(a,b)*.5)/radius
   });
  }else if(i===0||cut.has(i)||(!breaks&&angle(a,centers[i-1])>=radius*1.05)){
   output.push({center:a,east:normal(cross(Math.abs(a[1])<.99999?[0,1,0]:[0,0,1],a)),span:0});
  }
 }
 return output;
}

export function brushPartOpacity(position,{center,east,span},radius,phase,c,s){
 const depth=dot(position,center);
 if(depth<=0)return 0;
 const u=dot(position,east)/(radius*depth),v=dot(position,cross(center,east))/(radius*depth);
 const x=span?u-clamp(u,-span,span):c*u+s*v;
 const y=span?v:(c*v-s*u)/(.73+.11*Math.cos(2*phase));
 const edge=span?1:1+.12*Math.sin(6*x+4*y+phase)+.07*Math.cos(7*y-3*x);
 return .36*clamp(1-(x*x+y*y)/(edge*edge),0,1)**2.15;
}
