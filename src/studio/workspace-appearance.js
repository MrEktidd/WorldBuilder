// Studio appearance uses native mode and preference controls as its sources
// of truth. The only persisted value here is a browser-local accent choice.
const element=(tag,text,className)=>{
 const node=document.createElement(tag);
 if(text!==null&&text!==undefined)node.textContent=text;
 if(className)node.className=className;
 return node;
};
const button=(text,click,className)=>{
 const control=element('button',text,className);
 control.type='button';
 control.addEventListener('click',click);
 return control;
};
// Small game-owned pickers use the same action buttons as project menus.
// Preserve the select as the value and option source for existing controllers.
const bindings=new WeakMap();
function syncButtonSelect(select){bindings.get(select)?.();}

function bindButtonSelect(select,{onOpen,include=()=>true}={}){
 if(!select||bindings.has(select))return;
 const host=element('div',null,'button-select');
 const trigger=button('',()=>{if(menu.hidden)open();else close(true);},'button-select-trigger');
 const label=element('span',null,'button-select-label');
 const arrow=element('span','▾','button-select-arrow');
 arrow.setAttribute('aria-hidden','true');
 trigger.id=select.id+'-trigger';
 trigger.append(label,arrow);
 trigger.setAttribute('aria-haspopup','menu');
 trigger.setAttribute('aria-expanded','false');
 const menu=element('div',null,'button-select-menu');
 menu.id=select.id+'-menu';
 menu.dataset.dropdownReveal='';
 menu.setAttribute('role','menu');
 menu.setAttribute('aria-labelledby',trigger.id);
 trigger.setAttribute('aria-controls',menu.id);
 menu.hidden=true;
 let options=[],optionSignature='';
 let outside;
 function sync(){
  const next=Array.from(select.options).filter(option=>!option.hidden&&include(option));
  const signature=JSON.stringify(next.map(option=>[option.value,option.label,option.matches(':disabled')]));
  if(signature!==optionSignature){
   const focusedValue=menu.contains(document.activeElement)?document.activeElement.dataset.value:null;
   optionSignature=signature;
   options=next.map(option=>{
    const control=button('',()=>choose(option.value),'button-select-option');
    control.dataset.value=option.value;
    control.tabIndex=-1;
    control.disabled=option.matches(':disabled');
    control.setAttribute('role','menuitemradio');
    control.append(element('span',option.label),element('span','✓','button-select-check'));
    control.lastChild.setAttribute('aria-hidden','true');
    return control;
   });
   menu.replaceChildren(...options);
   if(focusedValue!==null)focusOption(options.find(control=>control.dataset.value===focusedValue&&!control.disabled));
  }
  const value=select.value;
  const title=select.selectedOptions[0]?.label??select.getAttribute('aria-label')??'Choose';
  label.textContent=title;
  trigger.setAttribute('aria-label',(select.getAttribute('aria-label')||'Choose')+': '+title);
  trigger.disabled=select.disabled;
  for(const control of options)control.setAttribute('aria-checked',String(control.dataset.value===value));
  if(trigger.disabled)close(false);
 }
 const enabled=()=>options.filter(control=>!control.disabled);
 function focusOption(preferred){
  const control=preferred??enabled()[0];
  control?.focus();
 }
 function open(atEnd=false){
  sync();
  if(trigger.disabled||!enabled().length)return;
  onOpen?.();
  menu.hidden=false;
  trigger.setAttribute('aria-expanded','true');
  menu.dataset.align=trigger.getBoundingClientRect().left+menu.offsetWidth>innerWidth-8?'end':'start';
  focusOption(atEnd?enabled().at(-1):enabled().find(control=>control.getAttribute('aria-checked')==='true'));
  outside=new AbortController();
  document.addEventListener('pointerdown',event=>{if(!host.contains(event.target))close(false);},{capture:true,signal:outside.signal});
  window.addEventListener('resize',()=>close(false),{signal:outside.signal});
 }
 function close(restoreFocus){
  if(menu.hidden)return;
  if(restoreFocus&&!trigger.disabled)trigger.focus({preventScroll:true});
  menu.hidden=true;
  trigger.setAttribute('aria-expanded','false');
  outside?.abort();
 }
 function choose(value){
  if(select.value!==value){
   select.value=value;
   select.dispatchEvent(new Event('input',{bubbles:true}));
   select.dispatchEvent(new Event('change',{bubbles:true}));
  }
  sync();
  close(true);
 }
 trigger.addEventListener('keydown',event=>{
  if(!['ArrowDown','ArrowUp'].includes(event.key))return;
  event.preventDefault();event.stopPropagation();
  if(menu.hidden)open(event.key==='ArrowUp');
 });
 menu.addEventListener('keydown',event=>{
  const items=enabled(),index=items.indexOf(document.activeElement);
  if(event.key==='Tab'){close(true);return;}
  if(event.key==='Escape'){
   event.preventDefault();event.stopPropagation();close(true);return;
  }
  let next;
  if(event.key==='ArrowDown')next=items[(index+1)%items.length];
  else if(event.key==='ArrowUp')next=items[(index-1+items.length)%items.length];
  else if(event.key==='Home')next=items[0];
  else if(event.key==='End')next=items.at(-1);
  else if(event.key.length===1&&event.key!==' '&&!event.altKey&&!event.ctrlKey&&!event.metaKey){
   const key=event.key.toLocaleLowerCase();
   next=[...items.slice(index+1),...items.slice(0,index+1)].find(control=>control.firstChild.textContent.toLocaleLowerCase().startsWith(key));
  }
  if(next){event.preventDefault();event.stopPropagation();focusOption(next);}
 });
 host.addEventListener('focusout',event=>{
  if(!host.contains(event.relatedTarget))close(false);
 });
 select.addEventListener('change',sync);
 new MutationObserver(sync).observe(select,{subtree:true,childList:true,characterData:true,attributes:true,
  attributeFilter:['disabled','hidden','label','selected','value']});
 bindings.set(select,sync);
 host.append(trigger,menu);
 select.after(host);
 sync();
 select.hidden=true;
}

const ACCENT_KEY='worldbuilder.studio.highlight';
const DEFAULT_ACCENT='#83d9c8';
const NS='http://www.w3.org/2000/svg';
const ICONS={
 atlas:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM2 12h20M12 2a18 18 0 0 1 0 20 18 18 0 0 1 0-20Z',
 library:'M4 4h4v16H4zM9 4h4v16H9zM15 5l4-1 4 15-4 1z',
 data:'M3 4h18v16H3zM3 9h18M3 15h18M9 4v16',
 history:'M3 11a9 9 0 1 1 2 7M2 5v6h6M12 7v5l3 2',
 settings:'M4 6h16M4 12h16M4 18h16M8 3v6M16 9v6M10 15v6',
 help:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2M12 17h.01'
};
const maskedRailIcons=new Set(['atlas','library','history','settings']);
function addRailIcons(app){
 for(const control of app.querySelectorAll('.rail button')){
  const id=control.dataset.workspace??control.id,path=ICONS[id];
  if(!path)continue;
  let mark;
  if(maskedRailIcons.has(id)){
   mark=element('span',null,'studio-rail-mask');
   const asset=new URL('../../assets/icons/studio/'+id+'.svg',import.meta.url);
   mark.style.setProperty('--rail-icon-mask','url("'+asset.href+'")');
  }else{
   mark=document.createElementNS(NS,'svg');
   mark.setAttribute('viewBox','0 0 24 24');
   mark.classList.add('studio-rail-icon');
   const trace=document.createElementNS(NS,'path');
   trace.setAttribute('d',path);
   mark.append(trace);
  }
  mark.setAttribute('aria-hidden','true');
  const oldGlyph=control.querySelector(':scope > [aria-hidden="true"]');
  if(oldGlyph)oldGlyph.replaceWith(mark);
  else{
   control.replaceChildren(mark,element('small','Help'));
   control.setAttribute('aria-label','Help');
  }
 }
}
function applyAccent(accent){
 if(!/^#[\da-f]{6}$/i.test(accent))accent=DEFAULT_ACCENT;
 const channels=accent.slice(1).match(/../g).map(hex=>Number.parseInt(hex,16));
 // Keep labels and outlines visible even if the user chooses near-black.
 const luminance=rgb=>rgb.map(value=>{
  const s=value/255;
  return s<=.04045?s/12.92:((s+.055)/1.055)**2.4;
 }).reduce((sum,value,index)=>sum+value*[.2126,.7152,.0722][index],0);
 let text=channels;
 for(let i=0;i<20&&luminance(text)<.24;i++)text=text.map(value=>Math.ceil(value+(255-value)*.08));
 const root=document.documentElement;
 root.style.setProperty('--highlight',accent);
 root.style.setProperty('--accent','#'+text.map(value=>value.toString(16).padStart(2,'0')).join(''));
 root.style.setProperty('--focus',root.style.getPropertyValue('--accent'));
}
function section(panel,title){
 const group=element('section',null,'studio-appearance-group');
 const heading=element('h2',title);
 group.append(heading);
 panel.append(group);
 return group;
}
function installSettings(app){
 const panel=app.querySelector('[data-panel="settings"]');
 if(!panel)return;
 const storage=panel.querySelector('#world-storage');
 const opacity=panel.querySelector('.studio-opacity');
 const actions=panel.querySelector('.studio-actions');
 const appearance=section(panel,'Appearance');
 const label=element('label',null,'studio-accent-row');
 label.append(element('span','Highlight colour'));
 const input=element('input');
 input.type='color';
 label.append(input);
 const reset=button('Restore default',()=>{
  applyAccent(DEFAULT_ACCENT);
  input.value=DEFAULT_ACCENT;
  try{localStorage.removeItem(ACCENT_KEY);}catch{}
 });
 appearance.append(label,reset);
 if(opacity)appearance.append(opacity);
 let saved=DEFAULT_ACCENT;
 try{saved=localStorage.getItem(ACCENT_KEY)||DEFAULT_ACCENT;}catch{}
 input.value=/^#[\da-f]{6}$/i.test(saved)?saved:DEFAULT_ACCENT;
 applyAccent(input.value);
 input.addEventListener('input',()=>applyAccent(input.value));
 input.addEventListener('change',()=>{
  applyAccent(input.value);
  try{localStorage.setItem(ACCENT_KEY,input.value);}catch{}
 });
 const data=section(panel,'World and backups');
 if(actions)data.append(actions);
 if(storage)data.append(storage);
 panel.prepend(appearance,data);
 for(const block of panel.querySelectorAll(':scope > .section'))block.classList.add('studio-appearance-group');
}
export function syncWorkspaceThemePicker(){
 syncButtonSelect(document.getElementById('atlas-thematic-mode'));
}
export function installWorkspaceAppearance({onThemeOpen}={}){
 const app=document.getElementById('atlas-app');
 if(!app||app.dataset.workspaceAppearance)return;
 // Presence, rather than the value, is used by this idempotent initializer.
 app.dataset.workspaceAppearance='ready';
 addRailIcons(app);
 installSettings(app);
 const select=document.getElementById('atlas-thematic-mode');
 if(!select)return;
 select.setAttribute('aria-label','Map theme');
 bindButtonSelect(select,{onOpen:onThemeOpen,include:option=>Boolean(option.value)});
}
