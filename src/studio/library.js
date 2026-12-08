import {$,button,node} from './dialog.js';

const pageSize=150;

export class ArticleLibrary {
 constructor(studio) {
  this.studio=studio;
  this.container=$('studio-library');
  this.filter=$('studio-library-filter');
  this.filter.oninput=()=>{this.limit=pageSize;this.render();};
  $('studio-new-article').onclick=()=>studio.articleForm();
  this.container.ondragover=event=>{
   const target=event.target.closest('[data-parent]');
   if(!this.dragged||!target||target.dataset.parent===this.dragged)return;
   event.preventDefault();
   event.dataTransfer.dropEffect='move';
   this.highlight(target);
  };
  this.container.ondragleave=event=>{
   if(!this.container.contains(event.relatedTarget))this.highlight();
  };
  this.container.ondrop=event=>{
   const target=event.target.closest('[data-parent]');
   if(!this.dragged||!target)return;
   event.preventDefault();
   this.move(this.dragged,target.dataset.parent||null);
   this.endDrag();
  };
  this.reset();
 }

 reset(expanded=[]) {
  this.expanded=new Set(Array.isArray(expanded)?expanded:[]);
  this.limit=pageSize;
  this.index(null);
  this.filter.value='';
 }

 index(articles) {
  if(this.articles===articles)return;
  this.articles=articles;
  this.byId=new Map();
  this.children=new Map();
  for(const article of articles??[]){
   this.byId.set(article.id,article);
   if(!this.children.has(article.parent))this.children.set(article.parent,[]);
   this.children.get(article.parent).push(article);
  }
 }

 updateContent(articles,article) {
  this.articles=articles;
  this.byId.set(article.id,article);
 }

 path(id) {
  const path=[];
  let article=this.byId.get(id);
  while(article){path.push(article);article=this.byId.get(article.parent);}
  return path.reverse();
 }

 reveal(id) {
  for(const ancestor of this.path(id).slice(0,-1))this.expanded.add(ancestor.id);
 }

 highlight(target) {
  this.dropTarget?.classList.remove('studio-drop-target');
  target?.classList.add('studio-drop-target');
  this.dropTarget=target;
 }

 endDrag() {
  this.dragged=null;
  this.highlight();
  this.container.classList.remove('studio-dragging');
 }

 move(id,parent) {
  if(!this.byId.has(id)||this.byId.get(id).parent===parent)return;
  if(parent&&(!this.byId.has(parent)||this.path(parent).some(article=>article.id===id))){
   this.studio.notify('Choose a parent outside this article’s own branch.');
   return;
  }
  if(parent)this.expanded.add(parent);
  this.studio.patchArticle(id,{parent});
  this.studio.remember();
 }

 chooseParent(id) {
  const excluded=new Set([id]), pending=[id];
  while(pending.length){
   for(const child of this.children.get(pending.pop())??[]){
    excluded.add(child.id);pending.push(child.id);
   }
  }
  const entries=this.studio.articleEntries().filter(entry=>!excluded.has(entry.id));
  this.studio.dialog.pick('Move article',[
   {id:null,name:'Library root',kind:'Top level'},...entries
  ],entry=>this.move(id,entry.id),'Find a parent article…');
 }

 render() {
  const term=this.filter.value.trim().toLocaleLowerCase();
  const included=new Set();
  if(term){
   for(const article of this.articles??[]){
    if(![article.title,...(article.tags??[])].some(text=>text.toLocaleLowerCase().includes(term)))continue;
    let current=article;
    while(current&&!included.has(current.id)){
     included.add(current.id);
     current=this.byId.get(current.parent);
    }
   }
  }
  const fragment=document.createDocumentFragment();
  const root=node('div','studio-root-drop','Move to Library root');
  root.dataset.parent='';
  fragment.append(root);
  const pending=[{list:this.children.get(null)??[],index:0,depth:0}];
  let visible=0,more=false;
  while(pending.length){
   const branch=pending.at(-1);
   const article=branch.list[branch.index++];
   if(!article){pending.pop();continue;}
   if(term&&!included.has(article.id))continue;
   if(visible===this.limit){more=true;break;}
   const children=this.children.get(article.id)??[];
   const open=term?true:this.expanded.has(article.id);
   fragment.append(this.row(article,branch.depth,children.length,open,Boolean(term)));
   visible++;
   if(children.length&&open)pending.push({list:children,index:0,depth:branch.depth+1});
  }
  if(!visible)fragment.append(node('p','studio-empty',term?'No matching articles.':'Create an article, then add subarticles inside it.'));
  if(more)fragment.append(button('Show more articles',()=>{this.limit+=pageSize;this.render();},'studio-show-more'));
  this.container.replaceChildren(fragment);
 }

 row(article,depth,children,open,filtering) {
  const row=node('div','studio-tree-row');
  row.style.setProperty('--tree-depth',Math.min(depth,10));
  row.dataset.parent=article.id;
  const expand=button(children?(open?'▾':'▸'):'',()=>{
   if(open)this.expanded.delete(article.id);else this.expanded.add(article.id);
   this.render();
   this.container.querySelector('[data-parent="'+article.id+'"] .studio-tree-expand')?.focus();
   this.studio.remember();
  },'studio-tree-expand');
  expand.disabled=!children||filtering;
  expand.setAttribute('aria-label',(open?'Collapse ':'Expand ')+article.title);
  if(children)expand.setAttribute('aria-expanded',String(open));
  const title=button('',()=>this.studio.editor.open(article.id),'studio-library-row');
  title.append(node('i','',article.icon??'▤'),node('span','',article.title));
  if(article.id===this.studio.editor.active)title.setAttribute('aria-current','true');
  title.draggable=true;
  title.ondragstart=event=>{
   this.dragged=article.id;
   this.container.classList.add('studio-dragging');
   event.dataTransfer.setData('text/plain',article.title);
   event.dataTransfer.effectAllowed='move';
  };
  title.ondragend=()=>this.endDrag();
  const add=button('+',()=>this.studio.articleForm(null,{parent:article.id}),'studio-tree-action');
  add.setAttribute('aria-label','Add subarticle to '+article.title);
  const move=button('↳',()=>this.chooseParent(article.id),'studio-tree-action');
  move.setAttribute('aria-label','Move '+article.title);
  row.append(expand,title,add,move);
  return row;
 }
}
