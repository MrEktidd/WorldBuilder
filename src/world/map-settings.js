import {RESOURCES} from '../resource-model.js';
import {MapSettingsPreview} from './map-settings-preview.js';
import {
 RULE_SLIDERS, defaultResourceRules, enableEcosystem,
 RESOURCE_GENERATION_VERSION, validResourceGeneration
} from '../resource-rules.js';

const MAX_LAYOUT=0xffffffff;
const reroll=layout=>(layout+1)>>>0;
const create=(tag,text)=>{
 const element=document.createElement(tag);
 element.textContent=text;
 return element;
};
const stages=[
 {label:'Geology',description:'Shape the deposits and other natural resources on this map.',hint:'These settings apply only to geology. Imported deposits and painted resources stay as they are.'},
 {label:'Ecology',description:'Choose which wild species can appear and how widely they occur.',hint:'Ecology is generated habitat potential, not a population simulation. Rerolls leave geology and painted resources alone.'}
];

export class MapSettings {
 constructor(){
  this.dialog=document.createElement('dialog');
  this.dialog.id='map-settings';
  this.dialog.className='map-settings';
  this.dialog.setAttribute('aria-labelledby','map-settings-title');
  this.dialog.innerHTML=`
   <form class="map-settings-form">
    <header class="map-settings-head">
     <div><p class="map-settings-kicker">WORLD AUTHORING</p><h2 id="map-settings-title">Map Settings</h2></div>
     <button type="button" class="map-settings-close" aria-label="Cancel Map Settings">×</button>
    </header>
    <ol class="map-settings-steps" aria-label="Map Settings steps">
     <li><span aria-hidden="true">01</span> <strong>Geology</strong></li>
     <li><span aria-hidden="true">02</span> <strong>Ecology</strong></li>
    </ol>
    <div class="map-settings-body">
     <section aria-labelledby="map-settings-step-title">
      <h3 id="map-settings-step-title" tabindex="-1"></h3>
      <p id="map-settings-description" class="map-settings-note"></p>
      <label id="map-settings-enable-row" class="toggle" hidden>
       <span>Generate wild species</span><input id="map-settings-enable" type="checkbox"><span class="switch"></span>
      </label>
      <div id="map-settings-controls">
       <fieldset>
        <legend>Distribution</legend>
        <div class="map-settings-seed">
         <label for="map-settings-layout">Layout seed</label>
         <input id="map-settings-layout" type="number" min="0" max="4294967295" required>
         <button id="map-settings-reroll" type="button"></button>
        </div>
        <div id="map-settings-ranges"></div>
        <div id="map-settings-ecosystem"></div>
        <details id="map-settings-groups"><summary>Species groups</summary><div id="map-settings-group-ranges"></div></details>
       </fieldset>
       <details id="map-settings-custom">
        <summary id="map-settings-custom-label">Customize a resource</summary>
        <div class="map-settings-custom-body">
         <p id="map-settings-habitat" class="map-settings-note"></p>
         <label id="map-settings-species-row" class="toggle" hidden>
          <span>Generate this species</span><input id="map-settings-species" type="checkbox"><span class="switch"></span>
         </label>
         <label class="toggle">
          <span>Override global settings</span><input id="map-settings-override" type="checkbox"><span class="switch"></span>
         </label>
         <div id="map-settings-target-ranges"></div>
        </div>
       </details>
      </div>
     </section>
     <aside class="map-settings-summary" aria-label="Map configuration summary">
      <p class="map-settings-kicker">CONFIGURATION</p>
      <h3 id="map-settings-name"></h3>
      <div class="map-settings-preview">
       <label for="map-settings-target" id="map-settings-target-label"></label>
       <select id="map-settings-target"></select>
       <canvas id="map-settings-preview" aria-label="Map preview of generated potential"></canvas>
       <div class="map-settings-preview-legend"><span>Lower</span><i aria-hidden="true"></i><span>Higher potential</span></div>
       <p id="map-settings-preview-status" class="map-settings-note" role="status"></p>
      </div>
      <dl><div><dt>Geology seed</dt><dd id="map-settings-geology-summary"></dd></div>
      <div><dt>Ecology seed</dt><dd id="map-settings-ecology-summary"></dd></div>
      <div><dt>Wild species enabled</dt><dd id="map-settings-species-summary"></dd></div></dl>
      <p id="map-settings-hint" class="map-settings-note"></p>
     </aside>
    </div>
    <footer class="map-settings-actions">
     <button type="button" id="map-settings-back" hidden>Back</button>
     <p id="map-settings-error" class="map-settings-note" role="alert"></p>
     <button type="button" id="map-settings-cancel">Cancel</button>
     <button type="submit" id="map-settings-next" class="primary">Continue to Ecology</button>
    </footer>
   </form>`;
  document.body.append(this.dialog);
  this.$=id=>this.dialog.querySelector('#map-settings-'+id);
  this.form=this.dialog.querySelector('form');
  this.preview=new MapSettingsPreview(this.$('preview'),this.$('preview-status'));
  this.ranges=this.makeRanges('ranges',RULE_SLIDERS,()=>this.profile().world);
  this.targetRanges=this.makeRanges('target-ranges',RULE_SLIDERS,()=>this.profile().overrides[this.$('target').value]);
  this.ecosystemRanges=this.makeRanges('ecosystem',[
   {key:'abundance',label:'Abundance',min:0,max:300,hint:'Adjust the amount of wild life across the map.'},
   {key:'diversity',label:'Diversity',min:0,max:150,hint:'Broaden or narrow the mix of species.'},
   {key:'isolation',label:'Regional isolation',min:0,max:100,hint:'Give similar habitats more distinct regional species mixes.'}
  ],()=>this.ecosystem);
  this.wild=RESOURCES.filter(({kind})=>kind==='wild');
  this.geology=RESOURCES.filter(({kind})=>kind!=='wild');
  const groups=[...new Set(this.wild.map(({group})=>group))];
  this.groupRanges=this.makeRanges('group-ranges',groups.map(group=>({key:group,label:group,min:0,max:300,
   hint:'Scale the intensity of generated '+group.toLowerCase()+' habitats.'})),()=>this.ecosystem.categories);
  this.$('enable').onchange=()=>{
   this.ecologyEnabled=this.$('enable').checked;
   this.$('controls').hidden=!this.ecologyEnabled;
   this.$('layout').disabled=!this.ecologyEnabled;
   this.summary();this.requestPreview();
  };
  this.$('layout').oninput=()=>{
   const input=this.$('layout');
   if(input.validity.valid){this.profile().layout=input.valueAsNumber;this.summary();this.requestPreview();}
  };
  this.$('reroll').onclick=()=>{
   this.profile().layout=reroll(this.profile().layout);
   this.$('layout').value=this.profile().layout;
   this.summary();this.requestPreview();
  };
  this.$('target').onchange=()=>{
   this.targets[this.step]=this.$('target').value;
   this.customize();this.requestPreview();
  };
  this.$('species').onchange=()=>{
   const id=this.$('target').value;
   this.ecosystem.species??=Object.fromEntries(this.wild.map(record=>[record.id,1]));
   this.ecosystem.species[id]=this.$('species').checked?1:0;
   this.summary();this.requestPreview();
  };
  this.$('override').onchange=()=>{
   const profile=this.profile(),id=this.$('target').value;
   if(this.$('override').checked)profile.overrides[id]={...profile.world};
   else delete profile.overrides[id];
   this.customize();this.requestPreview();
  };
  this.dialog.querySelector('.map-settings-close').onclick=()=>this.finish(null);
  this.$('cancel').onclick=()=>this.finish(null);
  this.$('back').onclick=()=>this.show(0,true);
  this.dialog.addEventListener('cancel',event=>{event.preventDefault();this.finish(null);});
  this.dialog.addEventListener('keydown',event=>event.stopPropagation());
  this.form.onsubmit=event=>{
   event.preventDefault();
   if(this.step===0){this.show(1,true);return;}
   const rules=structuredClone(this.root);
   if(this.ecologyEnabled)rules.ecosystem=structuredClone(this.ecosystem);
   else delete rules.ecosystem;
   const changed=JSON.stringify(rules)!==JSON.stringify(this.original.rules??defaultResourceRules());
   const generation=changed?{...this.original,resources:RESOURCE_GENERATION_VERSION,rules}:structuredClone(this.original);
   if(!validResourceGeneration(generation)){
    this.$('error').textContent='These settings could not be applied. Check the distribution controls.';
    return;
   }
   this.finish({generation});
  };
 }
 makeRanges(container,spec,bind){
  return spec.map(({key,label,min,max,hint})=>{
   const row=create('div','');row.className='map-settings-range';
   const title=create('label',label),readout=create('output',''),input=create('input','');
   input.type='range';input.min=min;input.max=max;input.step=1;
   const id=this.$(container).id+'-'+key.toLowerCase().replaceAll(' ','-');
   input.id=id;title.htmlFor=id;readout.htmlFor=id;
   const detail=create('small',hint);detail.id=id+'-hint';
   input.setAttribute('aria-describedby',detail.id);
   const update=()=>{
    readout.value=input.value+'%';
    input.setAttribute('aria-valuetext',readout.value);
   };
   input.oninput=()=>{
    const values=bind();if(values)values[key]=input.valueAsNumber;update();
    if(container==='ranges'&&!this.$('override').checked)this.customize();
    this.requestPreview();
   };
   row.append(title,readout,input,detail);
   this.$(container).append(row);
   return {key,input,set:value=>{input.value=value;update();}};
  });
 }
 open(record,{newWorld=false,ecologySurface=record.surface}={}){
  if(this.resolve)return Promise.resolve(null);
  this.original=structuredClone(record.edits?.generation??{resources:RESOURCE_GENERATION_VERSION});
  this.root=structuredClone(this.original.rules??defaultResourceRules());
  const enabled=enableEcosystem(this.original,String(record.surface?.planet?.seed??record.project?.planet?.seed??'').slice(0,128));
  this.ecologyEnabled=newWorld||Boolean(this.root.ecosystem);
  this.ecosystem=structuredClone(enabled.rules.ecosystem);
  this.newWorld=newWorld;
  this.$('name').textContent=record.project?.name??record.surface?.name??'Untitled map';
  this.$('error').textContent='';
  this.invoker=document.activeElement;
  this.targets=['copper',this.wild[0]?.id];
  this.preview.open(record,ecologySurface);
  this.show(0);
  const result=new Promise(resolve=>{this.resolve=resolve;});
  this.dialog.showModal();
  this.$('step-title').focus();
  return result;
 }
 profile(){return this.step===0?this.root:this.ecosystem.profile;}
 show(step,focus=false){
  this.step=step;
  const ecology=step===1;
  const profile=this.profile();
  const {label,description,hint}=stages[step];
  this.$('step-title').textContent=label;
  this.$('description').textContent=description;
  this.$('hint').textContent=hint;
  this.$('enable-row').hidden=!ecology;
  this.$('enable').checked=this.ecologyEnabled;
  this.$('controls').hidden=ecology&&!this.ecologyEnabled;
  this.$('ecosystem').hidden=!ecology;
  this.$('groups').hidden=!ecology;
  this.$('groups').open=false;
  this.$('custom').open=false;
  this.$('custom-label').textContent=ecology?'Customize a species':'Customize a resource';
  this.$('target-label').textContent=ecology?'Preview species':'Preview resource';
  this.$('target').replaceChildren();
  const groups=new Map();
  for(const resource of ecology?this.wild:this.geology){
   if(!groups.has(resource.group)){
    const group=create('optgroup','');group.label=resource.group;
    groups.set(resource.group,group);this.$('target').append(group);
   }
   groups.get(resource.group).append(new Option(resource.name,resource.id));
  }
  if(this.targets[step])this.$('target').value=this.targets[step];
  this.$('layout').max=MAX_LAYOUT;
  this.$('layout').value=profile.layout;
  this.$('layout').disabled=ecology&&!this.ecologyEnabled;
  this.ranges.forEach(({key,set})=>set(profile.world[key]));
  if(ecology){
   this.ecosystemRanges.forEach(({key,set})=>set(this.ecosystem[key]));
   this.groupRanges.forEach(({key,set})=>set(this.ecosystem.categories[key]??100));
  }
  this.$('reroll').textContent=ecology?'Reroll ecology':'Reroll geology';
  this.$('back').hidden=!ecology;
  this.$('species-row').hidden=!ecology;
  this.$('next').textContent=ecology?(this.newWorld?'Open Map':'Apply Map Settings'):'Continue to Ecology';
  for(const [index,item] of [...this.dialog.querySelectorAll('.map-settings-steps li')].entries()){
   if(index===step)item.setAttribute('aria-current','step');
   else item.removeAttribute('aria-current');
   item.toggleAttribute('data-complete',index<step);
  }
  this.customize();this.summary();this.requestPreview();
  this.dialog.querySelector('.map-settings-body').scrollTop=0;
  if(focus)this.$('step-title').focus({preventScroll:true});
 }
 requestPreview(){
  const id=this.$('target').value;
  const ecology=this.step===1;
  const resource=(ecology?this.wild:this.geology).find(record=>record.id===id);
  if(!resource)return;
  this.$('preview').parentElement.style.setProperty('--preview-color',resource.color);
  const rules=structuredClone(this.root);
  if(this.ecologyEnabled)rules.ecosystem=structuredClone(this.ecosystem);
  else delete rules.ecosystem;
  this.preview.request(resource,{resources:RESOURCE_GENERATION_VERSION,rules},ecology&&(!this.ecologyEnabled||!this.speciesEnabled(id)));
 }
 speciesEnabled(id){return !this.ecosystem.species||this.ecosystem.species[id]!==0;}
 customize(){
  const id=this.$('target').value,profile=this.profile();
  const override=Object.hasOwn(profile.overrides,id);
  this.$('override').checked=override;
  this.$('species').checked=this.step===1&&this.speciesEnabled(id);
  const habitat=(this.step===1?this.wild.find(species=>species.id===id):null)?.components.habitat;
  const medium={land:'Land',fresh:'Fresh water',sea:'Ocean'};
  this.$('habitat').textContent=habitat?
   medium[habitat.medium]+' · typical habitat around '+habitat.temperature+' °C (not a hard limit).':'';
  this.targetRanges.forEach(({key,input,set})=>{
   input.disabled=!override;
   set((override?profile.overrides[id]:profile.world)[key]);
  });
 }
 summary(){
  this.$('geology-summary').textContent=this.root.layout.toLocaleString();
  this.$('ecology-summary').textContent=this.ecologyEnabled?this.ecosystem.profile.layout.toLocaleString():'Off';
  const enabled=this.ecologyEnabled?this.wild.filter(({id})=>this.speciesEnabled(id)).length:0;
  this.$('species-summary').textContent=enabled+' of '+this.wild.length;
 }
 finish(value){
  const resolve=this.resolve;
  this.resolve=null;
  this.preview.close();
  this.dialog.close();
  if(this.invoker?.isConnected)this.invoker.focus();
  this.invoker=null;
  resolve?.(value);
 }
}
