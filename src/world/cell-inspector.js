import {BIOMES,project} from '../geo.js';
import {RESOURCES} from '../resource-model.js?v=0.1.77-r4';
import {cellRings} from './cell-data.js';
import {cellsInView} from './cell-index.js';

const $=id=>document.getElementById(id);
const format=value=>value.toLocaleString(undefined,{maximumFractionDigits:2});
const make=(tag,text)=>{
 const element=document.createElement(tag);
 if(text!==undefined)element.textContent=text;
 return element;
};
const kinds={0:'Ocean',1:'Land',2:'Lake'};

export class CellInspector {
 constructor(canvas,api) {
  this.canvas=canvas;
  this.context=canvas.getContext('2d');
  this.api=api;
  this.selected=-1;
  this.hover=-1;
  $('cell-boundaries').onchange=()=>{
   this.key=null;
   this.api.redraw();
   this.api.remember();
  };
 }

 setWorld(cells){
  this.cells=cells;
  this.selected=this.hover=-1;
  this.key=this.viewKey=null;
  this.visibleCells=null;
  this.draft=null;
  this.position=null;
  $('cell-boundaries').disabled=!cells?.data;
  $('cell-inspect-mode').disabled=!cells?.data;
  this.toggleTool(false);
 }

 get active(){return $('cell-inspect-mode').getAttribute('aria-pressed')==='true';}

 toggleTool(active){
  $('cell-inspect-mode').setAttribute('aria-pressed',String(active));
  $('globe').classList.toggle('inspecting-cells',active);
  this.api.redraw();
 }

 clear(){
  this.position=null;
  this.selected=-1;
  this.api.redraw();
 }

 hoverAt(position){
  const index=$('cell-boundaries').checked&&position?this.cells?.pick(position.lon,position.lat)??-1:-1;
  if(this.hover===index)return;
  this.hover=index;
  this.api.redraw();
 }

 inspect(position){
  this.position=position;
  const index=this.selected=this.cells?.pick(position.lon,position.lat)??-1;
  return index>=0;
 }

 render(){
  const i=this.selected, d=this.cells.data, planet=this.api.planet();
  const directory=this.api.directory();
  const value=key=>this.cells.value(i,key);
  const position=this.position;
  const population=this.cells.population(i,planet.radius);
  const authoredPopulation=this.cells.patches.get(d.ids[i])?.population!==undefined;
  const center=d.centers.subarray(i*2,i*2+2);
  const square=d.areas[i]*planet.radius**2;
  const field=(key,unit='')=>value(key)===null?null:format(value(key))+unit;
  const ref=(type,id,{zeroIsNone=true}={})=>{
   if(id==null)return null;
   if(id===0&&zeroIsNone)return 'Unassigned';
   const key=type+':'+id, entry=directory.entry(key);
   if(!entry)return 'Unresolved · '+id;
   const button=make('button',entry.name);
   button.type='button';button.className='entity-link';
   button.onclick=()=>this.api.open(entry);
   return button;
  };
  const group=(label,rows)=>{
   rows=rows.filter(([,value])=>value!=null);
   if(!rows.length)return;
   const section=make('section');
   section.append(make('h3',label));
   const list=make('dl');
   for(const [name,value] of rows){
    const info=make('dd');
    info.append(value);
    list.append(make('dt',name),info);
   }
   section.append(list);
   return section;
  };
  const neighbors=this.cells.neighbors(i);
  const full=d.format==='fmg';
  const elevation=value('elevation');
  const physical=full&&elevation!==null?planet.elevation({height:elevation,type:d.kinds[i]}):null;
  const locations=this.api.settlements(i);
  const routeLink=!this.cells.mask.has('route')&&value('routeLinks')!==null;
  const routes=Array.from(d.routeIds.subarray(d.routes[i],d.routes[i+1]),id=>ref('route',id,{zeroIsNone:false}));
  const list=values=>{
   const items=make('span');items.className='cell-ref-list';
   for(const value of values)if(value!=null)items.append(value instanceof Node?value:make('span',value));
   return items;
  };
  const geo=group('Geography',[
   ['Coordinates',this.api.coordinates(position)],
   ['Source center',Number.isFinite(center[0])?this.api.coordinates({lon:center[0],lat:center[1]}):null],
   ['Surface',kinds[d.kinds[i]]],['Area',square>0?'≈ '+planet.area(square):null],
   [full?'Relative elevation':'Exported elevation',field('elevation',full?' / 100':'')],
   ['Source elevation',physical],['Biome',BIOMES[value('biome')]],
   ['Temperature',field('temperature',' '+d.temperatureUnit)],['Precipitation',field('precipitation',' · Azgaar scale')],
   ['Feature',ref('feature',value('feature'),{zeroIsNone:false})],['River',ref('river',value('river'))],
   ['Adjacent cells',neighbors?String(neighbors.length):null]
  ]);
  const civilization=group('Civilization',[
   ['Territorial nation',ref('state',value('state'))],['Province',ref('province',value('province'))],
   ['Culture',ref('culture',value('culture'))],['Religion',ref('religion',value('religion'))],
   ['Settlements',locations.length?list(locations.map(record=>ref('burg',record.id))):value('burg')>0?'Source site moved, removed or unavailable':null],
   [authoredPopulation||this.cells.mask.has('population')?'Rural population':full?'Imported rural population':'Exported population',population===null?(value('population')===null?null:'Scale unavailable'):format(population)],
   ['Population density',population!==null&&square>0?format(population/square)+' people/km²':null]
  ]);
  const painted=this.api.painted(position);
  const deposits=RESOURCES.filter(resource=>painted.get(resource.id)>=.01)
   .map(resource=>resource.name+' · '+format(painted.get(resource.id)*100)+'% paint');
  const economy=group('Economy and resources',[
   ['Imported good',ref('good',value('good'))],
   ['Authored deposits',deposits.length?list(deposits):null],
   ['Development',field('development')],['Prosperity',field('prosperity')],
   ['Market',ref('market',value('market'))],['Routes',routeLink?(routes.length?list(routes):'None'):null]
  ]);
  const status=make('p',authoredPopulation?'Rural density assigned in WorldBuilder.':
   this.cells.mask.has('population')?'Imported population is inactive for this project.':full?'Azgaar Full JSON · cell population excludes settlements.':
   'Cells GeoJSON · exported population includes settlements. Named entity records may be unavailable.');
  status.className='quality-note';
  $('inspect-title').textContent='Cell '+d.ids[i];
  $('inspect-data').replaceChildren(...[geo,civilization,economy,status].filter(Boolean));
  $('inspector').dataset.cell='true';
 }

 preview(draft){
  this.draft=draft;
  this.key=null;
  this.api.redraw();
 }

 draw(view,visible){
  const d=this.cells?.data, enabled=$('cell-boundaries').checked;
  this.canvas.hidden=!visible||!d||(!enabled&&this.selected<0&&!this.draft?.size);
  if(this.canvas.hidden){this.key=null;return;}
  const {clientWidth:width,clientHeight:height}=this.canvas;
  if(!width||!height)return;
  const ratio=Math.min(devicePixelRatio||1,2);
  const key=[view.yaw,view.pitch,view.distance,width,height,ratio,this.selected,this.hover,enabled].join('/');
  if(key===this.key)return;
  const viewKey=key.split('/').slice(0,6).join('/');
  this.key=key;
  if(this.canvas.width!==Math.round(width*ratio))this.canvas.width=Math.round(width*ratio);
  if(this.canvas.height!==Math.round(height*ratio))this.canvas.height=Math.round(height*ratio);
  const context=this.context;
  context.setTransform(ratio,0,0,ratio,0,0);
  context.clearRect(0,0,width,height);
  const trace=index=>{
   for(const ring of cellRings(d,index)){
    for(let a=0,b=ring.length-2;a<ring.length;b=a,a+=2){
     const ax=ring[b],ay=ring[b+1],dx=ring[a]-ax,dy=ring[a+1]-ay;
     const steps=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dy))/1.5));
     let from=project(ax,ay,width,height,view);
     for(let i=1;i<=steps;i++){
      const t=i/steps;
      const to=project(ax+t*dx,ay+t*dy,width,height,view);
      if(from&&to){context.moveTo(from.x,from.y);context.lineTo(to.x,to.y);}
      from=to;
     }
    }
   }
  };
  if(this.draft?.size){
   context.beginPath();
   for(const index of this.draft.keys())trace(index);
   context.lineWidth=2;context.strokeStyle='#fff0a9';context.stroke();
  }
  if(enabled&&view.distance<1.18){
   if(this.viewKey!==viewKey){
    this.viewKey=viewKey;
    this.visibleCells=cellsInView(d.index,view,width/height,3601);
   }
   if(this.visibleCells.size<=3600){
    context.beginPath();
    for(const index of this.visibleCells)trace(index);
    context.lineWidth=.8;context.strokeStyle='#d0e9e075';context.stroke();
   }
  }
  for(const [index,color] of [[enabled?this.hover:-1,'#c9d9ec'],[this.selected,'#99f0dd']]){
   if(index<0)continue;
   context.beginPath();trace(index);
   context.strokeStyle='#141b26';context.lineWidth=3.5;context.stroke();
   context.strokeStyle=color;context.lineWidth=1.7;context.stroke();
  }
 }
}
