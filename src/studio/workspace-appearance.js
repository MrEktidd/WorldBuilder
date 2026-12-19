import {bindButtonSelect,syncButtonSelect} from './button-select.js';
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
 if(select){
  select.setAttribute('aria-label','Map theme');
  bindButtonSelect(select,{onOpen:onThemeOpen,include:option=>Boolean(option.value)});
 }
 for(const [id,label] of [
  ['studio-data-kind','Entity type'],['quality','Graphics quality'],['forest-quality','Forest quality']
 ]){
  const control=document.getElementById(id);
  control?.setAttribute('aria-label',label);
  bindButtonSelect(control);
 }
}
