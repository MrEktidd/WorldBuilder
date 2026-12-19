import {BLOCK_NAMES,MAX_BLOCK_HTML,RICH_BLOCKS,LIVE_BLOCKS,backlinks} from './model.js';
import {button,node,$} from './dialog.js';
import {icon} from './radial.js';
import {richFragment,cleanRich,pasteRich,mention} from './rich-text.js';
import {articleImage} from './storage.js';
import {clamp} from '../geo.js';

const id=()=>crypto.randomUUID();
const entryName=article=>article?.title??'Missing article';
const table='<table><thead><tr><th>Heading</th><th>Heading</th></tr></thead><tbody><tr><td>Row</td><td>Row</td></tr><tr><td>Row</td><td>Row</td></tr></tbody></table>';
const blockContent={text:[''],heading:[''],table:[table],columns:['',''],stat:['Name','Details']};
const rangeEditor=range=>{
 const start=range?.startContainer;
 const element=start?.nodeType===Node.ELEMENT_NODE?start:start?.parentElement;
 return element?.closest('.studio-editable');
};
function selectionPoint(root,child,offset){
 const path=[];
 for(let node=child;node!==root;node=node.parentNode){
  if(!node?.parentNode)return null;
  path.unshift([...node.parentNode.childNodes].indexOf(node));
 }
 return {path,offset};
}

function selectionNode(root,{path,offset}){
 let node=root;
 for(const index of path){node=node.childNodes[index];if(!node)return null;}
 return [node,Math.min(offset,node.nodeType===Node.TEXT_NODE?node.length:node.childNodes.length)];
}

const validModes=['docked','floating','focus'];

// Both panes use the same editor structure. Prefix cloned IDs so old entry
// points retain their existing IDs and neither pane queries the other's controls.
export function secondaryArticleRoot(primary,host) {
 const root=primary.cloneNode(true);
 const scoped=[root,...root.querySelectorAll('[id]')];
 const ids=new Set(scoped.map(element=>element.id));
 for(const element of scoped)element.id='secondary-'+element.id;
 for(const element of root.querySelectorAll('[for],[aria-controls],[aria-labelledby],[aria-describedby]')){
  for(const attr of ['for','aria-controls','aria-labelledby','aria-describedby']){
   const value=element.getAttribute(attr);
   if(value)element.setAttribute(attr,value.split(/\s+/).map(id=>ids.has(id)?'secondary-'+id:id).join(' '));
  }
 }
 root.querySelectorAll('.studio-window-resize,.studio-dock-resize').forEach(element=>element.remove());
 root.dataset.secondary='true';
 root.setAttribute('aria-label','Second article editor');
 host.append(root);
 return root;
}
export class ArticleEditor {
 constructor(studio, root=$('studio-article')) {
  this.studio=studio;
  this.root=root;
  this.secondary=root.dataset.secondary==='true';
  this.controls=new Map([...root.querySelectorAll('[id]')].map(control=>[
   this.secondary?control.id.slice('secondary-'.length):control.id,control
  ]));
  this.history=new Map();
  this.cursors=new Map();
  this.scroll=this.control('studio-article-scroll');
  this.blocks=this.control('studio-blocks');
  this.title=this.control('studio-article-title');
  this.scrolls=new Map();
  this.tabs=[];
  this.imageUrls=[];
  for(const name of ['undo','redo'])this.control('studio-'+name).onclick=()=>this.replay(name==='redo');
  this.control('studio-close').onclick=()=>this.close();
  this.control('studio-minimize').onclick=()=>{
   this.minimize();
   if(this.secondary)this.studio.layout.navigate(this.studio.layout.section??'atlas',true);
  };
  if(!this.secondary)$('studio-resume').onclick=()=>{if(this.active)this.open(this.active);};
  this.control('studio-add-child').onclick=()=>studio.articleForm(null,{parent:this.active,editor:this});
  this.control('studio-move-article').onclick=()=>studio.library.chooseParent(this.active);
  this.control('studio-mention').onclick=()=>this.insertMention(this.editingRange());
  this.blocks.addEventListener('click',event=>{
   const chip=event.target.closest('[data-wb-kind]');
   if(!chip)return;
   const {wbKind,wbRef}=chip.dataset;
   if(wbKind==='article'&&studio.article(wbRef))this.open(wbRef);
   else if(wbKind==='entity'&&studio.entry(wbRef))studio.openEntity(studio.entry(wbRef));
   else this.repairMention(chip);
  });
  document.addEventListener('selectionchange',()=>{
   const range=getSelection()?.rangeCount?getSelection().getRangeAt(0):null;
   const editable=rangeEditor(range);
   if(editable&&this.blocks.contains(editable)&&editable.contains(range.endContainer)){
    this.formatRange=range.cloneRange();
    const block=editable.closest('[data-block]');
    const column=[...block.querySelectorAll('.studio-editable')].indexOf(editable);
    this.cursors.set(this.active,{block:block.dataset.block,column,
     start:selectionPoint(editable,range.startContainer,range.startOffset),
     end:selectionPoint(editable,range.endContainer,range.endOffset)});
   }
  });
  this.control('studio-article-settings').onclick=()=>studio.articleForm(this.active,{editor:this});
  this.control('studio-insert').onclick=event=>{
   const rect=event.currentTarget.getBoundingClientRect();
   this.menu(rect.x+rect.width/2,rect.bottom,null,event.currentTarget);
  };
  this.control('studio-pin').onclick=()=>this.pin(!this.pinned);
  this.control('studio-presentation').onchange=event=>this.mode(event.target.value);
  this.title.oninput=()=>{
   if(this.title.value.trim())this.update({title:this.title.value.trim()},'title',true);
  };
  this.title.onblur=()=>{this.breakUndoGroup();if(this.current)this.title.value=this.current.title;};
  for(const control of this.control('studio-format').querySelectorAll('[data-format]')){
   control.onpointerdown=event=>event.preventDefault();
   control.onclick=()=>{
    if(!this.restoreRange(this.editingRange()))return;
    const {format}=control.dataset;
    if(format==='quote')document.execCommand('formatBlock',false,'blockquote');
    else document.execCommand(format);
   };
  }
  this.blocks.oncontextmenu=event=>{
   event.preventDefault();
   const block=event.target.closest('[data-block]');
   this.menu(event.clientX,event.clientY,block?.dataset.block,event.target.closest('[contenteditable]')??this.blocks);
  };
  this.blocks.onkeydown=event=>{
   if(event.isComposing||event.ctrlKey||event.metaKey)return;
   if(event.key==='Enter'&&event.target.matches('[data-wb-kind]')){
    event.preventDefault();
    event.target.dispatchEvent(new MouseEvent('click',{bubbles:true}));
    return;
   }
   const block=event.target.closest('[data-block]');
   const context=event.key==='ContextMenu'||(event.shiftKey&&event.key==='F10');
   const slash=event.key==='/'&&event.target.isContentEditable&&
    (!event.target.textContent.trim()||event.target.textContent.endsWith('\n'));
   const selection=getSelection();
   if(event.key==='@'&&event.target.isContentEditable&&selection?.isCollapsed&&selection.rangeCount){
    const range=selection.getRangeAt(0);
    const text=range.startContainer.nodeType===Node.TEXT_NODE?range.startContainer.textContent.slice(0,range.startOffset):'';
    if(!text||/\s$/.test(text)){
     event.preventDefault();
     this.insertMention(range.cloneRange());
     return;
    }
   }
   if(!block||(!context&&!slash))return;
   event.preventDefault();
   const range=getSelection()?.rangeCount?getSelection().getRangeAt(0).getBoundingClientRect():null;
   const rect=range?.height?range:block.getBoundingClientRect();
   this.menu(rect.left+30,rect.bottom,block.dataset.block,event.target);
  };
  if(!this.secondary)this.setupWindow();
  else for(const control of ['studio-pin','studio-presentation']){
   const element=this.control(control);
   (control==='studio-presentation'?element.closest('label'):element).remove();
  }
  this.root.addEventListener('keydown',event=>{
   if(!(event.ctrlKey||event.metaKey)||event.isComposing)return;
   const key=event.key.toLowerCase();
   if(key!=='z'&&key!=='y')return;
   event.preventDefault();
   this.replay(key==='y'||event.shiftKey);
  });
 }

 control(id){return this.controls.get(id);}

 addSideAction(){
  const controls=this.root.querySelector('.studio-window-controls');
  const action=button('Open beside…',()=>this.studio.pickOtherArticle(this),'studio-open-beside');
  action.title='Open another article in the other pane';
  controls.prepend(action);
 }

 editingRange() {
  const editor=rangeEditor(this.formatRange);
  if(editor&&this.blocks.contains(editor))return this.formatRange;
  const cursor=this.cursors.get(this.active);
  if(cursor?.start&&cursor?.end){
   const block=[...this.blocks.children].find(element=>element.dataset.block===cursor.block);
   const editable=block?.querySelectorAll('.studio-editable')[cursor.column];
   const start=editable&&selectionNode(editable,cursor.start);
   const end=editable&&selectionNode(editable,cursor.end);
   if(start&&end){
    const range=document.createRange();
    range.setStart(...start);
    range.setEnd(...end);
    return range;
   }
  }
  const first=this.blocks.querySelector('.studio-editable');
  if(!first)return null;
  const range=document.createRange();
  range.selectNodeContents(first);
  range.collapse(false);
  return range;
 }

 restoreRange(range) {
  const editable=rangeEditor(range);
  if(!editable||!this.blocks.contains(editable)||!editable.contains(range.endContainer))return false;
  editable.focus({preventScroll:true});
  const selection=getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
  return true;
 }

 insertMention(range) {
  if(!range||!this.blocks.contains(range.startContainer))return;
  const entries=[
   {name:'@',kind:'Plain text'},
   ...this.studio.articleEntries().map(entry=>({...entry,mention:'article'})),
   ...this.studio.entries.map(entry=>({...entry,mention:'entity'}))
  ];
  this.studio.dialog.pick('Insert mention',entries,entry=>{
   if(!this.restoreRange(range))return;
   if(!entry.mention)document.execCommand('insertText',false,'@');
   else document.execCommand('insertHTML',false,mention(entry.mention,entry.id,entry.name).outerHTML+'&#160;');
  },'Find an article or world entity…');
 }

 releaseImages() {
  for(const url of this.imageUrls)URL.revokeObjectURL(url);
  this.imageUrls=[];
 }

 image(image) {
  const img=node('img');
  const url=URL.createObjectURL(image.src);
  this.imageUrls.push(url);
  img.src=url;
  img.alt=image.alt;
  img.loading='lazy';
  return img;
 }

 get current(){return this.studio.article(this.active);}

 mount(layout) {
  this.scrolls=new Map(Array.isArray(layout.scrolls)?layout.scrolls.filter(
   entry=>Array.isArray(entry)&&typeof entry[0]==='string'&&Number.isFinite(entry[1])
  ):[]);
  this.history.clear();
  this.cursors.clear();
  this.formatRange=null;
  this.rendered=null;
  this.tabs=Array.isArray(layout.tabs)?[...new Set(layout.tabs)].filter(id=>this.studio.article(id)):[];
  this.active=this.tabs.includes(layout.active)?layout.active:this.tabs.at(-1);
  this.dockWidth=Number.isFinite(layout.dockWidth)?layout.dockWidth:null;
  this.windowPosition=Array.isArray(layout.window)&&layout.window.length===2&&layout.window.every(Number.isFinite)?layout.window:null;
  this.root.style.removeProperty('width');
  this.root.style.removeProperty('height');
  this.windowSize=Array.isArray(layout.size)&&layout.size.length===2&&layout.size.every(Number.isFinite)?layout.size:null;
  if(!this.secondary)this.pin(Boolean(layout.pinned),false);
  this.mode(validModes.includes(layout.presentation)?layout.presentation:'docked',false);
  if(this.active&&!layout.minimized){this.open(this.active,false,false);this.scroll.scrollTop=this.scrolls.get(this.active)??0;}
  else this.minimize(false);
 }

 state(){
  const scrolls=new Map(this.scrolls);
  if(this.active&&!this.root.hidden)scrolls.set(this.active,this.scroll.scrollTop);
  return {tabs:this.tabs,active:this.active,minimized:this.root.hidden,scrolls:
   this.tabs.filter(id=>scrolls.has(id)).map(id=>[id,scrolls.get(id)])};
 }

 reset(){
  this.minimize(false);
  this.active=null;
  this.rendered=null;
  this.renderedArticle=null;
  this.tabs=[];
  this.scrolls.clear();
  this.history.clear();
  this.cursors.clear();
  this.formatRange=null;
  this.releaseImages();
  this.blocks.replaceChildren();
 }

 open(id, focus=false, persist=true) {
  if(!this.studio.article(id))return;
  const other=this.studio.otherEditor(this);
  if(other?.active===id&&!other.root.hidden){
   if(this.active===id&&this.root.hidden){this.active=null;this.tabs=this.tabs.filter(tab=>tab!==id);}
   $('atlas-app').dispatchEvent(new Event('workspace:show-split'));
   other.focusArticle();
   return;
  }
  if(other?.active===id&&other.root.hidden){
   other.active=null;
   other.tabs=other.tabs.filter(tab=>tab!==id);
   other.minimize(false);
  }
  const wasHidden=this.root.hidden;
  const same=this.active===id;
  if(!same&&this.active)this.scrolls.set(this.active,this.scroll.scrollTop);
  this.active=id;
  if(!this.tabs.includes(id))this.tabs=[...this.tabs,id];
  this.root.hidden=false;
  if(!this.secondary)$('studio-resume').hidden=true;
  if(!same||this.rendered!==id)this.render();
  this.renderTabs();
  this.studio.library.reveal(id);
  this.studio.renderLibrary();
  this.placeWindow();
  if(!same||wasHidden)this.scroll.scrollTop=this.scrolls.get(id)??0;
  this.refreshHistory();
  this.studio.articlePanesChanged();
  if(persist)this.studio.remember();
  if(focus)this.focusArticle();
 }

 focusArticle(){this.title.focus({preventScroll:true});}

 close(id=this.active) {
  this.tabs=this.tabs.filter(tab=>tab!==id);
  if(id===this.active){
   this.active=null;
   const next=this.tabs.findLast(tab=>{
    const other=this.studio.otherEditor(this);
    return !other||other.active!==tab||other.root.hidden;
   });
   if(next&&!this.root.hidden)this.open(next);
   else if(next)this.active=next;
   else{this.releaseImages();this.minimize();}
  }else{this.renderTabs();this.studio.remember();}
  this.studio.renderLibrary();
 }

 minimize(persist=true) {
  if(this.active&&!this.root.hidden)this.scrolls.set(this.active,this.scroll.scrollTop);
  this.root.hidden=true;
  if(!this.secondary){
   $('studio-resume').hidden=!this.current;
   if(this.current)$('studio-resume').textContent='▤  '+this.current.title;
  }
  this.studio.articlePanesChanged();
  if(persist)this.studio.remember();
 }

 mode(mode,persist=true) {
  this.root.dataset.mode=this.secondary?'docked':mode;
  if(!this.secondary){
   this.control('studio-pin').hidden=mode!=='floating';
   this.control('studio-presentation').value=mode;
  }
  this.placeWindow();
  if(persist)this.studio.remember();
 }

 pin(pinned,persist=true) {
  this.pinned=pinned;
  this.root.dataset.pinned=String(pinned);
  const control=this.control('studio-pin');
  control.setAttribute('aria-pressed',String(pinned));
  control.title=pinned?'Unpin window position':'Pin window position';
  control.setAttribute('aria-label',control.title);
  if(persist)this.studio.remember();
 }

 placeWindow() {
  if(this.dockWidth)this.root.style.setProperty('--dock-width',this.dockWidth+'px');
  else this.root.style.removeProperty('--dock-width');
  this.root.style.removeProperty('left');
  this.root.style.removeProperty('top');
  this.root.style.removeProperty('width');
  this.root.style.removeProperty('height');
  if(this.root.dataset.mode!=='floating'||innerWidth<=760)return;
  if(this.windowSize){
   this.root.style.width=clamp(this.windowSize[0],380,innerWidth-32)+'px';
   this.root.style.height=clamp(this.windowSize[1],260,innerHeight-115)+'px';
  }
  if(this.windowPosition&&!this.root.hidden){
   const [left,top]=this.windowPosition;
   this.root.style.left=clamp(left,8,innerWidth-this.root.offsetWidth-10)+'px';
   this.root.style.top=clamp(top,58,innerHeight-this.root.offsetHeight-32)+'px';
  }
 }

 setupWindow() {
  const header=this.control('studio-article-header');
  header.onpointerdown=event=>{
   if(this.pinned||this.root.dataset.mode!=='floating'||innerWidth<=760||event.button!==0||event.target.closest('button,select'))return;
   const bounds=this.root.getBoundingClientRect();
   const dx=event.clientX-bounds.left,dy=event.clientY-bounds.top;
   header.setPointerCapture(event.pointerId);
   header.onpointermove=move=>{
    this.windowPosition=[move.clientX-dx,move.clientY-dy];
    this.placeWindow();
   };
  };
  header.onlostpointercapture=()=>{
   header.onpointermove=null;
   this.studio.remember();
  };
  window.addEventListener('resize',()=>this.placeWindow());
  const inspector=$('world-inspector');
  new ResizeObserver(()=>{
   const width=innerWidth>960?inspector.getBoundingClientRect().width:0;
   this.root.style.setProperty('--studio-article-right',(width?width+12:12)+'px');
  }).observe(inspector);
  const edge=node('div','studio-window-resize');
  edge.tabIndex=0;
  edge.setAttribute('aria-label','Resize floating article');
  edge.setAttribute('role','separator');
  const resize=(width,height)=>{
   this.windowSize=[clamp(width,380,innerWidth-32),clamp(height,260,innerHeight-115)];
   this.placeWindow();
  };
  edge.onpointerdown=event=>{
   if(this.pinned||event.button!==0)return;
   const rect=this.root.getBoundingClientRect();
   const x=event.clientX,y=event.clientY;
   edge.setPointerCapture(event.pointerId);
   edge.onpointermove=move=>resize(rect.width+move.clientX-x,rect.height+move.clientY-y);
  };
  edge.onlostpointercapture=()=>{edge.onpointermove=null;this.studio.remember();};
  edge.onkeydown=event=>{
   if(this.pinned||!event.key.startsWith('Arrow'))return;
   event.preventDefault();
   const {offsetWidth:w,offsetHeight:h}=this.root;
   resize(w+({ArrowLeft:-20,ArrowRight:20}[event.key]??0),h+({ArrowUp:-20,ArrowDown:20}[event.key]??0));
   this.studio.remember();
  };
  this.root.append(edge);
  const dock=node('div','studio-dock-resize');
  dock.tabIndex=0;
  dock.setAttribute('role','separator');
  dock.setAttribute('aria-orientation','vertical');
  dock.setAttribute('aria-label','Resize docked article');
  const dockResize=width=>{
   this.dockWidth=clamp(width,310,820);
   this.placeWindow();
  };
  dock.onpointerdown=event=>{
   if(event.button!==0)return;
   const width=this.root.offsetWidth,x=event.clientX;
   dock.setPointerCapture(event.pointerId);
   dock.onpointermove=move=>dockResize(width+x-move.clientX);
  };
  dock.onlostpointercapture=()=>{dock.onpointermove=null;this.studio.remember();};
  dock.onkeydown=event=>{
   if(!['ArrowLeft','ArrowRight'].includes(event.key))return;
   event.preventDefault();
   dockResize(this.root.offsetWidth+(event.key==='ArrowLeft'?24:-24));
   this.studio.remember();
  };
  this.root.append(dock);
 }

 renderTabs() {
  this.tabs=this.tabs.filter(id=>this.studio.article(id));
  this.control('studio-tabs').replaceChildren(...this.tabs.map(id=>{
   const group=node('div','studio-tab');
   const open=button(entryName(this.studio.article(id)),()=>this.open(id));
   open.setAttribute('aria-pressed',String(id===this.active));
   open.title=open.textContent;
   const close=button('×',()=>this.close(id),'studio-tab-close');
   close.setAttribute('aria-label','Close '+open.textContent+' tab');
   group.append(open,close);
   return group;
  }));
 }

 breakUndoGroup(){
  const last=this.history.get(this.active)?.undo.at(-1);
  if(last)last.now=-Infinity;
 }

 refreshHistory(){
  const entry=this.history.get(this.active);
  this.control('studio-undo').disabled=!entry?.undo.length;
  this.control('studio-redo').disabled=!entry?.redo.length;
 }

 update(patch, group, editing=false) {
  const article=this.current;
  if(!article)return false;
  const before=Object.fromEntries(Object.keys(patch).map(key=>[key,article[key]]));
  if(!this.studio.patchArticle(this.active,patch,group,editing,true))return false;
  const entry=this.history.get(article.id)??{undo:[],redo:[]};
  const now=performance.now(),previous=entry.undo.at(-1);
  if(group&&previous?.group===group&&now-previous.now<=800&&entry.redo.length===0){
   previous.after=patch;
   previous.now=now;
  }else{
   entry.undo.push({before,after:patch,group,now});
   if(entry.undo.length>55)entry.undo.shift();
  }
  entry.redo=[];
  this.history.set(article.id,entry);
  this.refreshHistory();
  return true;
 }

 replay(redo=false){
  const entry=this.history.get(this.active);
  if(!entry)return;
  const from=redo?entry.redo:entry.undo,to=redo?entry.undo:entry.redo;
  const change=from.at(-1);
  if(!change)return;
  // An unrelated operation (e.g. global Studio undo) replaced this article.
  // Never replace that record with the stale copy held by the pane.
  const expected=redo?change.before:change.after;
  if(Object.entries(expected).some(([key,value])=>this.current?.[key]!==value)){
   this.history.delete(this.active);
   this.refreshHistory();
   return;
  }
  if(!this.studio.patchArticle(this.active,redo?change.after:change.before,undefined,false,true))return;
  from.pop();
  change.now=-Infinity;
  to.push(change);
  this.refreshHistory();
 }

 render(focusBlock) {
  const article=this.current;
  if(!article){this.close();this.rendered=null;return;}
  this.releaseImages();
  this.formatRange=null;
  this.rendered=article.id;
  this.renderedArticle=article;
  this.title.value=article.title;
  this.renderTabs();
  this.metadata();
  const cover=this.control('studio-article-cover');
  cover.replaceChildren(...(article.cover?[this.image(article.cover)]:[]));
  cover.hidden=!article.cover;
  const keep=this.scroll.scrollTop;
  this.blocks.replaceChildren(...article.blocks.map(block=>this.renderBlock(block)));
  if(!article.blocks.length)this.blocks.append(button('＋ Add a block',()=>this.insert('text',null),'studio-add-block'));
  this.scroll.scrollTop=keep;
  if(focusBlock){
   const block=[...this.blocks.children].find(wrap=>wrap.dataset.block===focusBlock);
   (block?.querySelector('[contenteditable],button')??block)?.focus();
  }
  this.renderBacklinks();
 }

 metadata() {
  const article=this.current, meta=this.control('studio-article-meta');
  const path=this.studio.library.path(article.id).slice(0,-1);
  meta.replaceChildren(node('span','studio-kicker',article.icon??'▤'));
  if(path.length>4){
   const root=path[0];
   meta.append(button(root.title,()=>this.open(root.id),'studio-chip'),node('span','studio-kicker','…'));
  }
  for(const parent of path.slice(-4))meta.append(button(parent.title,()=>this.open(parent.id),'studio-chip'));
  for(const tag of article.tags??[])meta.append(button('#'+tag,()=>{
   this.studio.layout.navigate('library',true);
   this.studio.library.filter.value=tag;
   this.studio.library.filter.oninput();
  },'studio-tag'));
  const children=this.studio.library.children.get(article.id)??[];
  const pages=this.control('studio-subarticles');
  pages.replaceChildren();
  if(children.length){
   pages.append(node('h3','','Subarticles'));
   for(const child of children.slice(0,24))pages.append(button(child.title,()=>this.open(child.id),'studio-chip'));
   if(children.length>24)pages.append(button('Browse all '+children.length,()=>{
    this.studio.layout.navigate('library',true);
    this.studio.library.expanded.add(article.id);
    this.studio.renderLibrary();
   },'studio-chip'));
  }
  if(article.entity){
   const entity=this.studio.entry(article.entity);
   if(entity)meta.append(button(entity.name,()=>this.studio.openEntity(entity),'studio-chip'));
   else meta.append(node('span','studio-missing','Linked entity unavailable'));
  }
  const position=article.position??this.studio.entry(article.entity)?.position;
  if(position)meta.append(button('Show on map',()=>this.studio.focusLocation(position),'studio-chip'));
 }

 renderBacklinks() {
  if(!this.current)return;
  const footer=this.control('studio-backlinks');
  const links=backlinks(this.studio.data.articles,this.active);
  footer.replaceChildren(node('h3','','Backlinks'));
  if(!links.length)footer.append(node('p','studio-empty','No incoming article links.'));
  else for(const article of links)footer.append(button(article.title,()=>this.open(article.id),'studio-chip'));
 }

 changeBlock(blockId,patch,editing=false) {
  const article=this.current;
  if(!article)return;
  return this.update({blocks:article.blocks.map(block=>block.id===blockId?{...block,...patch}:block)},blockId,editing);
 }

 renderBlock(block) {
  const articleId=this.active;
  const wrap=node('div','studio-block');
  wrap.dataset.block=block.id;
  wrap.dataset.type=block.type;
  const options=button('',event=>{
   const rect=event.currentTarget.getBoundingClientRect();
   this.menu(rect.left,rect.bottom,block.id,event.currentTarget);
  },'studio-block-options');
  options.setAttribute('aria-label',BLOCK_NAMES[block.type]+' block options');
  options.append(icon('plus'));
  wrap.append(options);
  if(RICH_BLOCKS.has(block.type)){
   const content=node('div','studio-rich');
   block.content.forEach((html,index)=>{
    const editable=node('div','studio-editable');
    editable.contentEditable='true';
    editable.setAttribute('role','textbox');
    editable.setAttribute('aria-multiline','true');
    editable.setAttribute('aria-label',BLOCK_NAMES[block.type]+(block.content.length>1?' '+(index+1):''));
    editable.dataset.placeholder=block.type==='text'?'Write here or press /…':block.type==='heading'?'Heading':'';
    editable.append(richFragment(html));
    this.refreshMentions(editable);
    editable.onpaste=pasteRich;
    editable.onblur=()=>this.breakUndoGroup();
    editable.ondrop=event=>event.preventDefault();
    editable.oninput=event=>{
     if(event.isComposing||this.active!==articleId)return;
     const sanitized=cleanRich(editable.innerHTML);
     const current=this.current.blocks.find(item=>item.id===block.id);
     if(!current||current.content[index]===sanitized)return;
     if(sanitized.length>MAX_BLOCK_HTML){
      editable.replaceChildren(richFragment(current.content[index]));
      this.studio.notify('This block is full. Add another block to continue.');
      return;
     }
     const next=current.content.map((text,i)=>i===index?sanitized:text);
     if(!this.changeBlock(block.id,{content:next},true))editable.replaceChildren(richFragment(current.content[index]));
    };
    editable.oncompositionend=()=>editable.oninput({isComposing:false});
    content.append(editable);
   });
   wrap.append(content);
  }else{
   const card=node('div','studio-block-card');
   wrap.append(card);
   this.renderCard(block,card);
  }
  return wrap;
 }

 renderCard(block, card) {
  const studio=this.studio;
  card.replaceChildren();
  if(block.type==='gallery'){
   const gallery=node('div','studio-gallery');
   for(const image of block.images){
    const figure=node('figure','studio-image');
    const remove=button('×',()=>this.changeBlock(block.id,{images:block.images.filter(item=>item.id!==image.id)}),'studio-icon');
    remove.setAttribute('aria-label','Remove '+image.alt);
    figure.append(this.image(image),remove);
    gallery.append(figure);
   }
   card.append(gallery,button('Add images',()=>this.addImages(block),'studio-chip'));
   return;
  }
  if(block.type==='article'){
   const article=studio.article(block.ref);
   card.append(button(entryName(article),()=>this.open(block.ref),'studio-link-block'));
   card.lastChild.disabled=!article;
   if(!article)this.appendRepair(card,block);
   return;
  }
  if(block.type==='entity'){
   const entry=studio.entry(block.ref);
   card.append(button(entry?.name??'Linked entity unavailable',()=>studio.openEntity(entry),'studio-link-block'));
   card.lastChild.disabled=!entry;
   if(!entry)this.appendRepair(card,block);
   return;
  }
  if(block.type==='map'){
   card.append(button('Show map location · '+studio.coordinateLabel(block.position),()=>studio.focusLocation(block.position),'studio-link-block'));
   return;
  }
  card.append(node('div','studio-kicker',BLOCK_NAMES[block.type]));
  if(block.type==='timeline'){
   studio.renderTimeline(card,false);
   return;
  }
  const entity=studio.entry(block.ref);
  if(entity)card.append(button(entity.name,()=>studio.openEntity(entity),'studio-chip'));
  else this.appendRepair(card,block);
  const detail=node('p','studio-live-text',block.type==='resources'?'Loading report…':'');
  card.append(detail);
  const result=studio.liveValue(block.type,entity);
  if(typeof result==='string')detail.textContent=result;
  else result.then(value=>{detail.textContent=value;}).catch(()=>{detail.textContent='Report unavailable.';});
 }

 referenceEntries(type) {
  if(type==='article')return this.studio.articleEntries().filter(entry=>entry.id!==this.active);
  return this.studio.entries.filter(entry=>!LIVE_BLOCKS.has(type)||entry.type==='state'||
   (type==='population'&&['burg','custom'].includes(entry.type)));
 }

 appendRepair(card,block) {
  card.append(button('Replace reference',()=>{
   this.studio.dialog.pick('Replace reference',this.referenceEntries(block.type),entry=>this.changeBlock(block.id,{ref:entry.id}));
  },'studio-chip'));
 }

 repairMention(chip) {
  const {wbKind}=chip.dataset, article=this.active;
  const block=chip.closest('[data-block]')?.dataset.block;
  const editable=chip.closest('[contenteditable]');
  if(!block||!editable)return;
  this.studio.dialog.pick('Replace mention',this.referenceEntries(wbKind),entry=>{
   if(this.active!==article||!chip.isConnected)return;
   chip.replaceWith(mention(wbKind,entry.id,entry.name));
   editable.dispatchEvent(new Event('input',{bubbles:true}));
   this.render(block);
  });
 }

 refreshMentions(container) {
  for(const chip of container.querySelectorAll('[data-wb-kind]')){
   const {wbKind,wbRef}=chip.dataset;
   const name=wbKind==='article'?this.studio.article(wbRef)?.title:this.studio.entry(wbRef)?.name;
   if(name&&name!==chip.textContent)chip.textContent=name;
   chip.title=name?'Open '+name:'Link unavailable · select to repair';
   chip.classList.toggle('studio-mention-missing',!name);
   if(name)chip.removeAttribute('aria-label');
   else chip.setAttribute('aria-label',chip.textContent+' · unavailable, select to repair');
   chip.setAttribute('role','link');
   chip.tabIndex=0;
  }
 }

 refreshReferences() {
  if(this.rendered!==this.active){this.render();return;}
  this.metadata();
  this.refreshMentions(this.blocks);
  this.refreshCards();
 }

 refreshCards() {
  if(!this.current||this.rendered!==this.active)return;
  for(const block of this.current.blocks){
   if(RICH_BLOCKS.has(block.type)||block.type==='gallery')continue;
   const card=this.blocks.querySelector('[data-block="'+block.id+'"] .studio-block-card');
   if(card)this.renderCard(block,card);
  }
 }

 menu(x,y,after,origin) {
  const action=(type,glyph)=>({name:BLOCK_NAMES[type],glyph,run:()=>this.insert(type,after)});
  const actions=[
   {name:'Writing',glyph:'text',children:[action('text','text'),action('heading','article'),action('stat','data'),action('columns','table')]},
   {name:'Media & layout',glyph:'media',children:[action('gallery','media'),action('table','table')]},
   {name:'Links',glyph:'link',children:[action('article','article'),action('entity','link'),action('map','place')]},
   {name:'World data',glyph:'data',children:[action('population','data'),action('geography','region'),action('resources','resource'),action('timeline','table')]}
  ];
  if(after){
   const blocks=this.current.blocks, index=blocks.findIndex(block=>block.id===after);
   const tools=[{name:'Remove block',glyph:'close',run:()=>this.moveBlock(after,0,true)}];
   if(index>0)tools.push({name:'Move up',glyph:'focus',run:()=>this.moveBlock(after,-1)});
   if(index<blocks.length-1)tools.push({name:'Move down',glyph:'focus',run:()=>this.moveBlock(after,1)});
   actions.push({name:'This block',glyph:'inspect',children:tools});
  }
  this.studio.radial.open(x,y,'Insert block',actions,origin);
 }

 moveBlock(id,step,remove=false) {
  const blocks=this.current.blocks.slice(), index=blocks.findIndex(block=>block.id===id);
  if(index<0)return;
  const [block]=blocks.splice(index,1);
  if(!remove)blocks.splice(index+step,0,block);
  this.update({blocks});
 }

 insert(type,after) {
  const article=this.current;
  if(!article)return;
  const block={type,id:id()};
  const add=patch=>{
   if(!this.studio.article(article.id)||this.active!==article.id)return;
   const blocks=this.current.blocks.slice();
   const index=after?blocks.findIndex(item=>item.id===after):-1;
   blocks.splice(index<0?blocks.length:index+1,0,{...block,...patch});
   if(this.update({blocks}))this.render(block.id);
  };
  if(RICH_BLOCKS.has(type)){add({content:blockContent[type]});return;}
  if(type==='gallery'){add({images:[]});return;}
  if(type==='timeline'){add({});return;}
  if(type==='map'){
   this.studio.dialog.pick('Insert map location',[
    {name:'Map center',kind:'Current view',position:this.studio.api.center()},
    ...this.studio.entries.filter(entry=>entry.position)
   ],entry=>add({position:entry.position}));
   return;
  }
  this.studio.dialog.pick('Insert '+BLOCK_NAMES[type].toLowerCase(),this.referenceEntries(type),entry=>add({ref:entry.id}));
 }

 addImages(block) {
  const article=this.active;
  this.studio.dialog.form('Add gallery images',[
   {label:'Images (PNG, JPEG, WebP or GIF)',name:'files',type:'file',required:true,multiple:true,accept:'image/png,image/jpeg,image/webp,image/gif'}
  ],({files})=>{
   const images=[...files].map(articleImage);
   if(this.active===article)this.changeBlock(block.id,{images:[...block.images,...images]});
  },'Add images');
 }
}
