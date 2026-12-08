import {BLOCK_NAMES,MAX_ARTICLE_BLOCKS,MAX_BLOCK_HTML,MAX_IMAGE_SIZE,RICH_BLOCKS,LIVE_BLOCKS,backlinks} from './model.js';
import {button,node,$} from './dialog.js';
import {icon} from './radial.js';
import {richFragment,cleanRich,pasteRich} from './rich-text.js';
import {clamp} from '../geo.js';

const id=()=>crypto.randomUUID();
const entryName=article=>article?.title??'Missing article';
const table='<table><thead><tr><th>Heading</th><th>Heading</th></tr></thead><tbody><tr><td>Row</td><td>Row</td></tr><tr><td>Row</td><td>Row</td></tr></tbody></table>';
const blockContent={text:[''],heading:[''],table:[table],columns:['',''],stat:['Name','Details']};
const validModes=['docked','floating','focus'];
const readerSource=file=>new Promise((resolve,reject)=>{
 const reader=new FileReader();
 reader.onload=()=>resolve(reader.result);
 reader.onerror=()=>reject(Error('Could not read the selected image.'));
 reader.readAsDataURL(file);
});

export class ArticleEditor {
 constructor(studio) {
  this.studio=studio;
  this.root=$('studio-article');
  this.scroll=$('studio-article-scroll');
  this.blocks=$('studio-blocks');
  this.title=$('studio-article-title');
  this.scrolls=new Map();
  this.tabs=[];
  for(const name of ['undo','redo'])$('studio-'+name).onclick=()=>studio.replay(name==='redo');
  $('studio-close').onclick=()=>this.close();
  $('studio-minimize').onclick=()=>this.minimize();
  $('studio-resume').onclick=()=>{if(this.active)this.open(this.active);};
  $('studio-article-settings').onclick=()=>studio.articleForm(this.active);
  $('studio-insert').onclick=event=>{
   const rect=event.currentTarget.getBoundingClientRect();
   this.menu(rect.x+rect.width/2,rect.bottom,null,event.currentTarget);
  };
  $('studio-pin').onclick=()=>this.pin(!this.pinned);
  $('studio-presentation').onchange=event=>this.mode(event.target.value);
  this.title.oninput=()=>{
   if(this.title.value.trim())this.update({title:this.title.value.trim()},'title',true);
  };
  this.title.onblur=()=>{if(this.current)this.title.value=this.current.title;};
  for(const control of $('studio-format').querySelectorAll('[data-format]')){
   control.onpointerdown=event=>event.preventDefault();
   control.onclick=()=>{
    const selected=document.activeElement;
    const editable=this.blocks.contains(selected)&&selected.isContentEditable?selected:this.blocks.querySelector('[contenteditable]');
    if(!editable)return;
    editable.focus({preventScroll:true});
    document.execCommand(control.dataset.format);
   };
  }
  this.blocks.oncontextmenu=event=>{
   event.preventDefault();
   const block=event.target.closest('[data-block]');
   this.menu(event.clientX,event.clientY,block?.dataset.block,event.target.closest('[contenteditable]')??this.blocks);
  };
  this.blocks.onkeydown=event=>{
   if(event.isComposing||event.ctrlKey||event.metaKey)return;
   const block=event.target.closest('[data-block]');
   const context=event.key==='ContextMenu'||(event.shiftKey&&event.key==='F10');
   const slash=event.key==='/'&&event.target.isContentEditable&&
    (!event.target.textContent.trim()||event.target.textContent.endsWith('\n'));
   if(!block||(!context&&!slash))return;
   event.preventDefault();
   const range=getSelection()?.rangeCount?getSelection().getRangeAt(0).getBoundingClientRect():null;
   const rect=range?.height?range:block.getBoundingClientRect();
   this.menu(rect.left+30,rect.bottom,block.dataset.block,event.target);
  };
  this.setupWindow();
 }

 get current(){return this.studio.article(this.active);}

 mount(layout) {
  this.scrolls.clear();
  this.tabs=Array.isArray(layout.tabs)?[...new Set(layout.tabs)].filter(id=>this.studio.article(id)).slice(0,12):[];
  this.active=this.tabs.includes(layout.active)?layout.active:this.tabs.at(-1);
  this.windowPosition=Array.isArray(layout.window)&&layout.window.length===2&&layout.window.every(Number.isFinite)?layout.window:null;
  this.root.style.removeProperty('width');
  this.root.style.removeProperty('height');
  this.windowSize=Array.isArray(layout.size)&&layout.size.length===2&&layout.size.every(Number.isFinite)?layout.size:null;
  this.pin(Boolean(layout.pinned),false);
  this.mode(validModes.includes(layout.presentation)?layout.presentation:'docked',false);
  if(this.active&&!layout.minimized)this.open(this.active,false,false);
  else this.minimize(false);
 }

 open(id, focus=false, persist=true) {
  if(!this.studio.article(id))return;
  const same=this.active===id;
  if(!same&&this.active)this.scrolls.set(this.active,this.scroll.scrollTop);
  this.active=id;
  if(!this.tabs.includes(id))this.tabs=[...this.tabs.slice(-11),id];
  this.root.hidden=false;
  $('studio-resume').hidden=true;
  if(!same||this.rendered!==id)this.render();
  this.renderTabs();
  this.studio.renderLibrary();
  this.placeWindow();
  if(!same)this.scroll.scrollTop=this.scrolls.get(id)??0;
  if(persist)this.studio.remember();
  if(focus)this.title.focus({preventScroll:true});
 }

 close(id=this.active) {
  this.tabs=this.tabs.filter(tab=>tab!==id);
  if(id===this.active){
   this.active=null;
   if(this.tabs.length)this.open(this.tabs.at(-1));
   else this.minimize();
  }else{this.renderTabs();this.studio.remember();}
  this.studio.renderLibrary();
 }

 minimize(persist=true) {
  this.root.hidden=true;
  $('studio-resume').hidden=!this.current;
  if(this.current)$('studio-resume').textContent='▤  '+this.current.title;
  if(persist)this.studio.remember();
 }

 mode(mode,persist=true) {
  this.root.dataset.mode=mode;
  $('studio-pin').hidden=mode!=='floating';
  $('studio-presentation').value=mode;
  this.placeWindow();
  if(persist)this.studio.remember();
 }

 pin(pinned,persist=true) {
  this.pinned=pinned;
  this.root.dataset.pinned=String(pinned);
  const control=$('studio-pin');
  control.setAttribute('aria-pressed',String(pinned));
  control.title=pinned?'Unpin window position':'Pin window position';
  control.setAttribute('aria-label',control.title);
  if(persist)this.studio.remember();
 }

 placeWindow() {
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
  const header=$('studio-article-header');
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
 }

 renderTabs() {
  this.tabs=this.tabs.filter(id=>this.studio.article(id));
  $('studio-tabs').replaceChildren(...this.tabs.map(id=>{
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

 update(patch, group, editing=false) {
  return this.studio.patchArticle(this.active,patch,group,editing);
 }

 render(focusBlock) {
  const article=this.current;
  if(!article){this.close();this.rendered=null;return;}
  this.rendered=article.id;
  this.title.value=article.title;
  this.renderTabs();
  this.metadata();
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
  const article=this.current, meta=$('studio-article-meta');
  meta.replaceChildren(node('span','studio-kicker',this.studio.folder(article.folder)?.name??'Library'));
  if(article.entity){
   const entity=this.studio.entry(article.entity);
   if(entity)meta.append(button(entity.name,()=>this.studio.openEntity(entity),'studio-chip'));
   else meta.append(node('span','studio-missing','Linked entity unavailable'));
  }
  if(article.position)meta.append(button('Show on map',()=>this.studio.focusLocation(article.position),'studio-chip'));
 }

 renderBacklinks() {
  if(!this.current)return;
  const footer=$('studio-backlinks');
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
    editable.onpaste=pasteRich;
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
    const img=node('img');img.src=image.src;img.alt=image.alt;img.loading='lazy';
    gallery.append(img);
   }
   card.append(gallery);
   if(block.images.length<8)card.append(button('Add images',()=>this.addImages(block),'studio-chip'));
   return;
  }
  if(block.type==='article'){
   const article=studio.article(block.ref);
   card.append(button(entryName(article),()=>this.open(block.ref),'studio-link-block'));
   card.lastChild.disabled=!article;
   return;
  }
  if(block.type==='entity'){
   const entry=studio.entry(block.ref);
   card.append(button(entry?.name??'Linked entity unavailable',()=>studio.openEntity(entry),'studio-link-block'));
   card.lastChild.disabled=!entry;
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
  const detail=node('p','studio-live-text',block.type==='resources'?'Loading report…':'');
  card.append(detail);
  const result=studio.liveValue(block.type,entity);
  if(typeof result==='string')detail.textContent=result;
  else result.then(value=>{detail.textContent=value;}).catch(()=>{detail.textContent='Report unavailable.';});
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
  if(!article||article.blocks.length>=MAX_ARTICLE_BLOCKS){
   this.studio.notify('This article has reached its block limit.');
   return;
  }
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
  const entries=type==='article'?this.studio.articleEntries().filter(entry=>entry.id!==article.id):
   this.studio.entries.filter(entry=>!LIVE_BLOCKS.has(type)||entry.type==='state'||(type==='population'&&['burg','custom'].includes(entry.type)));
  this.studio.dialog.pick('Insert '+BLOCK_NAMES[type].toLowerCase(),entries,entry=>add({ref:entry.id}));
 }

 addImages(block) {
  const article=this.active;
  this.studio.dialog.form('Add gallery images',[
   {label:'Images (PNG, JPEG, WebP or GIF)',name:'files',type:'file',required:true,multiple:true,accept:'image/png,image/jpeg,image/webp,image/gif'}
  ],async({files})=>{
   if(files.length+block.images.length>8||[...files].some(file=>file.size>MAX_IMAGE_SIZE))throw Error('Use up to eight images per gallery, each no larger than 2 MiB.');
   const images=await Promise.all([...files].map(async file=>({src:await readerSource(file),alt:file.name.slice(0,160)})));
   if(this.active===article)this.changeBlock(block.id,{images:[...block.images,...images]});
  },'Add images');
 }
}
