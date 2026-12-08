const tags=new Set(['B','STRONG','I','EM','U','S','BR','DIV','P','UL','OL','LI','BLOCKQUOTE','TABLE','THEAD','TBODY','TR','TH','TD','CODE','H2','H3','H4','HR','PRE']);
const discarded=new Set(['SCRIPT','STYLE','NOSCRIPT','IFRAME','OBJECT','EMBED','TEMPLATE','SVG','MATH']);

export function richFragment(html) {
 const source=document.createElement('template');
 source.innerHTML=html;
 const result=document.createDocumentFragment();
 function append(parent,child,depth) {
  if(depth>64)return;
  if(child.nodeType===Node.TEXT_NODE){parent.append(child.textContent);return;}
  if(child.nodeType!==Node.ELEMENT_NODE||discarded.has(child.tagName))return;
  if(child.tagName==='SPAN'){
   const ref=child.dataset.wbRef;
   const kind=child.dataset.wbKind;
   if(['article','entity'].includes(kind)&&ref&&ref.length<=300){
    parent.append(mention(kind,ref,child.textContent.slice(0,160)));
    return;
   }
  }
  const target=tags.has(child.tagName)?document.createElement(child.tagName.toLowerCase()):parent;
  if(target!==parent)parent.append(target);
  for(const node of child.childNodes)append(target,node,depth+1);
 }
 for(const node of source.content.childNodes)append(result,node,0);
 return result;
}

export function cleanRich(html) {
 const container=document.createElement('div');
 container.append(richFragment(html));
 return container.innerHTML;
}

export function pasteRich(event) {
 event.preventDefault();
 const html=event.clipboardData?.getData('text/html');
 if(html)document.execCommand('insertHTML',false,cleanRich(html));
 else document.execCommand('insertText',false,event.clipboardData?.getData('text/plain')??'');
}

export function mention(kind,ref,label) {
 const element=document.createElement('span');
 element.dataset.wbKind=kind;
 element.dataset.wbRef=ref;
 element.contentEditable='false';
 element.textContent=label;
 return element;
}
