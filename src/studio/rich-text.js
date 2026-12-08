const tags=new Set(['B','STRONG','I','EM','U','S','BR','DIV','P','UL','OL','LI','BLOCKQUOTE','TABLE','THEAD','TBODY','TR','TH','TD','CODE']);
const discarded=new Set(['SCRIPT','STYLE','NOSCRIPT','IFRAME','OBJECT','EMBED','TEMPLATE','SVG','MATH']);

export function richFragment(html) {
 const source=document.createElement('template');
 source.innerHTML=html;
 const result=document.createDocumentFragment();
 function append(parent,child,depth) {
  if(depth>64)return;
  if(child.nodeType===Node.TEXT_NODE){parent.append(child.textContent);return;}
  if(child.nodeType!==Node.ELEMENT_NODE||discarded.has(child.tagName))return;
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
