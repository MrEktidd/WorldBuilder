// The map toolbar is anchored to the desktop shell, not to a resizable pane.
const $=id=>document.getElementById(id);
const storageKey='worldbuilder.workspace.docks.v1';
const limit=(value,min,max)=>Math.max(min,Math.min(max,value));

export function installAtlasDocks(){
 const app=$('atlas-app'), left=$('sidebar'), secondary=$('studio-secondary-host');
 const right=$('workspace-right'), article=$('studio-article'), inspector=$('world-inspector');
 const toolbar=$('workspace-toolbar'), mapbar=$('studio-mapbar'), viewport=$('viewport');
 const marker=document.createComment('narrow atlas toolbar');
 mapbar.before(marker);
 const wide=matchMedia('(min-width:1000px)');
 let focus=null,lastDrag=null,queued=0,prefs={};
 try{prefs=JSON.parse(localStorage.getItem(storageKey)??'{}')??{};}catch{}
 const store=()=>{
  try{localStorage.setItem(storageKey,JSON.stringify(prefs));}catch{}
 };
 const visible=()=>{
  const focusedEditor=article.dataset.mode==='focus'&&!article.hidden;
  const docked=!article.hidden&&article.dataset.mode==='docked';
  return {left:!app.classList.contains('collapsed')||!secondary.hidden,
   right:docked||!inspector.hidden, rightFolded:!docked&&!inspector.hidden&&inspector.dataset.collapsed==='true',
   focusedEditor};
 };
 const space=()=>Math.max(0,app.clientWidth-$('workspace-toolbar').getBoundingClientRect().left);
 function defaults(side){
  if(side==='left'){
   if(!secondary.hidden)return Math.max(330,app.clientWidth*.32);
   if(app.classList.contains('database-expanded')&&!left.querySelector('[data-panel=data]').hidden)return Math.min(1050,app.clientWidth*.58);
   return parseFloat(app.style.getPropertyValue('--studio-sidebar-width'))||274;
  }
  if(!article.hidden&&article.dataset.mode==='docked')
   return parseFloat(article.style.getPropertyValue('--dock-width'))||Math.max(340,app.clientWidth*.35);
  return parseFloat(inspector.style.getPropertyValue('--entity-width'))||Math.min(430,Math.max(290,app.clientWidth*.25));
 }
 function slots(){
  const v=visible(),room=space();
  const min=240;
  const guess=side=>v[side]?Math.round(limit(Number(prefs[side])||defaults(side),min,Math.max(min,room))):0;
  let l=guess('left'),r=v.rightFolded?48:guess('right');
  // While both panes are visible, share the room; keep the other pane usable.
  const combined=Math.max(0,room-(l&&r?0:160));
  if(l+r>combined){
   if(v.rightFolded)l=Math.min(l,Math.max(0,combined-r));
   else if(lastDrag==='left'){r=Math.min(r,Math.max(min,combined-l));l=Math.min(l,combined-r);}
   else if(lastDrag==='right'){l=Math.min(l,Math.max(min,combined-r));r=Math.min(r,combined-l);}
   else if(l&&r){l=limit(Math.round(l*combined/(l+r)),min,combined-min);r=combined-l;}
   else if(l)l=combined;else r=combined;
  }
  if(focus==='left')return {l:room,r:0};
  if(focus==='right')return {l:0,r:room};
  return {l:Math.max(0,l),r:Math.max(0,r)};
 }
 function refresh(){
  queued=0;
  const desktop=wide.matches,v=visible();
  if(app.classList.contains('workspace-docks')!==desktop)app.classList.toggle('workspace-docks',desktop);
  if(toolbar.hidden===desktop)toolbar.hidden=!desktop;
  if(desktop&&mapbar.parentNode!==toolbar)toolbar.append(mapbar);
  else if(!desktop&&mapbar.parentNode!==viewport)marker.after(mapbar);
  if(!desktop||!v[focus]||v.focusedEditor||focus==='right'&&v.rightFolded)focus=null;
  if(desktop&&focus)app.dataset.paneFocus=focus;else delete app.dataset.paneFocus;
  if(!desktop)return;
  const {l,r}=slots();
  app.style.setProperty('--workspace-left',l+'px');
  app.style.setProperty('--workspace-right',r+'px');
  for(const [side,selectors,list] of [
   ['left','#studio-sidebar-resize,#workspace-secondary-resize',[l]],
   ['right','#entity-resize,#workspace-right-resize',[r]]
  ]){
   for(const edge of app.querySelectorAll(selectors)){
    edge.setAttribute('aria-valuemin','0');
    edge.setAttribute('aria-valuemax',String(Math.round(space())));
    edge.setAttribute('aria-valuenow',String(Math.round(list[0])));
   }
  }
  for(const button of app.querySelectorAll('[data-pane-max]')){
   const active=focus===button.dataset.paneMax;
   button.setAttribute('aria-pressed',String(active));
   button.title=active?'Restore split':'Fill workspace';
   button.setAttribute('aria-label',button.title+' ('+button.dataset.paneName+')');
   button.textContent=active?'↙':'⤢';
  }
 }
 function schedule(){if(!queued)queued=requestAnimationFrame(refresh);}
 function max(side){focus=focus===side?null:side;refresh();}
 function resize(side,desired){
  const other=side==='left'?'right':'left';
  const room=space(),v=visible();
  if(desired>=room-28){if(focus!==side){focus=side;refresh();}return;}
  if(focus)focus=null;
  const current=slots(),otherWidth=other==='left'?current.l:current.r;
  const maxWidth=room-(v[other]?Math.min(otherWidth,240):160);
  prefs[side]=Math.round(limit(desired,240,Math.max(240,maxWidth)));
  lastDrag=side;refresh();
 }
 function close(side,edge){
  focus=null;
  if(side==='left')(!secondary.hidden?secondary.querySelector('#secondary-studio-close'):$('studio-fold'))?.click();
  else if(edge.id==='entity-resize')$('entity-close').click();
  else{
   if(!article.hidden&&article.dataset.mode==='docked')$('studio-close').click();
   if(!inspector.hidden)$('entity-close').click();
  }
  refresh();
 }
 function bind(edge,side){
  if(!edge)return;
  const sign=side==='left'?1:-1;
  const width=()=>side==='left'?slots().l:slots().r;
  let origin;
  edge.addEventListener('pointerdown',event=>{
   if(!wide.matches||event.button!==0)return;
   event.stopImmediatePropagation();
   origin={x:event.clientX,width:width()};edge.setPointerCapture(event.pointerId);
  },true);
  edge.addEventListener('pointermove',event=>{
   if(!origin||!edge.hasPointerCapture(event.pointerId))return;
   event.stopImmediatePropagation();
   origin.desired=origin.width+(event.clientX-origin.x)*sign;
   resize(side,origin.desired);
  },true);
  edge.addEventListener('lostpointercapture',event=>{
   if(!origin)return;
   event.stopImmediatePropagation();
   const collapse=origin.desired<=32;origin=null;
   if(collapse)close(side,edge);
   store();
  },true);
  edge.addEventListener('keydown',event=>{
   if(!wide.matches||!['Home','End','ArrowLeft','ArrowRight'].includes(event.key))return;
   event.preventDefault();event.stopImmediatePropagation();
   if(event.key==='Home')close(side,edge);
   else if(event.key==='End'){focus=side;refresh();}
   else resize(side,width()+sign*(event.key==='ArrowRight'?24:-24));
   store();
  },true);
  edge.addEventListener('dblclick',event=>{
   if(!wide.matches)return;
   event.preventDefault();event.stopImmediatePropagation();
   delete prefs[side];focus=null;lastDrag=null;store();refresh();
  },true);
 }
 function addMax(container,side,name){
  if(!container)return;
  const button=document.createElement('button');
  button.type='button';button.className='studio-icon workspace-pane-max';
  button.dataset.paneMax=side;button.dataset.paneName=name;button.textContent='⤢';
  button.addEventListener('click',()=>max(side));
  container.prepend(button);
 }
 bind($('studio-sidebar-resize'),'left');
 bind($('workspace-secondary-resize'),'left');
 bind($('entity-resize'),'right');
 bind($('workspace-right-resize'),'right');
 for(const grip of article.querySelectorAll('.studio-dock-resize'))bind(grip,'right');
 addMax(left.querySelector('.studio-side-header'),'left','navigation');
 addMax(secondary.querySelector('.studio-window-controls'),'left','left article');
 addMax(article.querySelector('.studio-window-controls'),'right','right article');
 addMax(inspector.querySelector('.entity-toolbar'),'right','inspector');
 new ResizeObserver(schedule).observe(app);
 const states=new MutationObserver(refresh);
 states.observe(app,{attributes:true,attributeFilter:['class','hidden']});
 states.observe(secondary,{attributes:true,attributeFilter:['hidden']});
 states.observe(inspector,{attributes:true,attributeFilter:['hidden','data-collapsed']});
 states.observe(article,{attributes:true,attributeFilter:['hidden','data-mode']});
 app.addEventListener('workspace:show-split',()=>{if(focus){focus=null;refresh();}});
 const showMap=()=>{if(focus){focus=null;refresh();}};
 mapbar.addEventListener('pointerdown',showMap,true);
 mapbar.addEventListener('focusin',showMap);
 wide.addEventListener('change',refresh);
 refresh();
}
