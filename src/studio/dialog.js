import {findEntries} from './model.js';

export const $ = id => document.getElementById(id);
export function node(tag, className, text) {
 const element=document.createElement(tag);
 if(className)element.className=className;
 if(text!==undefined)element.textContent=text;
 return element;
}

export function button(label, run, className='') {
 const control=node('button',className,label);
 control.type='button';
 control.onclick=run;
 return control;
}

export function entryButton(entry, run) {
 const item=button('',run,'studio-entry');
 const title=node('span','studio-entry-name',entry.name);
 const kind=node('small','',entry.kind);
 item.append(title,kind);
 return item;
}

export class StudioDialog {
 constructor() {
  this.dialog=$('studio-dialog');
  this.body=$('studio-dialog-body');
 }

 show(title, element) {
  $('studio-dialog-title').textContent=title;
  this.body.replaceChildren(element);
  if(!this.dialog.open)this.dialog.showModal();
  element.querySelector('input, select, textarea, .studio-entry')?.focus();
 }

 form(title, fields, submit, action='Save', extra) {
  const form=node('form','studio-form');
  const inputs=Object.fromEntries(fields.map(field=>{
   const label=node('label','',field.label);
   const control=node(field.choices?'select':field.type==='textarea'?'textarea':'input');
   control.name=field.name;
   control.setAttribute('aria-label',field.label);
   if(field.choices)control.replaceChildren(...field.choices.map(([value,label])=>new Option(label,value)));
   if(control.tagName==='INPUT')control.type=field.type??'text';
   if(field.accept)control.accept=field.accept;
   if(field.multiple)control.multiple=true;
   if(field.max)control.maxLength=field.max;
   if(field.required)control.required=true;
   if(field.type==='number'){control.min=field.min??0;control.max=field.maxValue??1e15;control.step='any';}
   if(field.type!=='file')control.value=field.value??'';
   label.append(control);
   form.append(label);
   if(field.suggestions){
    const list=node('datalist');
    list.id='studio-options-'+field.name;
    list.replaceChildren(...field.suggestions.map(value=>new Option(value,value)));
    control.setAttribute('list',list.id);
    form.append(list);
   }
   return [field.name,control];
  }));
  const error=node('p','studio-form-error');
  error.setAttribute('role','status');
  const status=node('p','quality-note');
  status.setAttribute('aria-live','polite');
  const actions=node('div','studio-actions');
  const save=node('button','primary',action);
  save.type='submit';
  actions.append(save,button('Cancel',()=>this.dialog.close()));
  if(extra)actions.append(button(extra.label,()=>{try{if(extra.run()!==false)this.dialog.close();}catch(problem){error.textContent=problem.message;}},'studio-danger'));
  form.append(status,error,actions);
  const values=()=>Object.fromEntries(Object.entries(inputs).map(([name,input])=>
   [name,input.type==='file'?input.files:input.value.trim()]));
  form.onsubmit=async event=>{
   event.preventDefault();
   save.disabled=true;
   try{
    const next=await submit(values());
    if(next!==false&&this.body.contains(form))this.dialog.close();
   }catch(problem){error.textContent=problem.message;}
   finally{save.disabled=false;}
  };
  this.show(title,form);
  return {inputs,actions,status,values};
 }

 pick(title, entries, choose, placeholder='Search…') {
  const wrapper=node('div','studio-picker');
  const input=node('input');
  input.type='search';
  input.placeholder=placeholder;
  input.setAttribute('aria-label',title);
  const results=node('div','studio-picker-results');
  const take=entry=>{
   this.dialog.close();
   choose(entry);
  };
  const render=()=>{
   const matches=findEntries(entries,input.value);
   results.replaceChildren(...matches.map(entry=>entryButton(entry,()=>take(entry))));
   if(!matches.length)results.append(node('p','studio-empty','No matches.'));
   return matches;
  };
  input.oninput=render;
  wrapper.onkeydown=event=>{
   if(event.key==='Enter'&&event.target===input){
    const [first]=render();
    if(first){event.preventDefault();take(first);}
   }
   if(event.key==='ArrowDown'||event.key==='ArrowUp'){
    event.preventDefault();
    const list=[input,...results.querySelectorAll('button')];
    const offset=event.key==='ArrowDown'?1:-1;
    list[(list.indexOf(document.activeElement)+offset+list.length)%list.length]?.focus();
   }
  };
  wrapper.append(input,results);
  render();
  this.show(title,wrapper);
 }
}
