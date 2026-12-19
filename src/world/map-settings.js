import {RESOURCES} from '../resource-model.js';
import {MapSettingsPreview} from './map-settings-preview.js';
import {validRadius} from '../planet-model.js';
import {identityPlacement, mappedBounds, mapPoint, minimumRadius, placementFor} from './world-placement.js';
import {
 RULE_SLIDERS, defaultResourceRules, enableEcosystem,
 RESOURCE_GENERATION_VERSION, validResourceGeneration
} from '../resource-rules.js';

const MAX_LAYOUT=0xffffffff;
const PLANET=-1;
const EARTH_RADIUS=6371;
const fmt=(value,digits=1)=>value.toLocaleString(undefined,{maximumFractionDigits:digits});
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
     <li id="map-settings-planet-step" hidden><span aria-hidden="true">01</span> <strong>Planet</strong></li>
     <li><span id="map-settings-geology-step-number" aria-hidden="true">01</span> <strong>Geology</strong></li>
     <li><span id="map-settings-ecology-step-number" aria-hidden="true">02</span> <strong>Ecology</strong></li>
    </ol>
    <div class="map-settings-body">
     <section aria-labelledby="map-settings-step-title">
      <h3 id="map-settings-step-title" tabindex="-1"></h3>
      <p id="map-settings-description" class="map-settings-note"></p>
      <div id="map-settings-planet-controls" hidden>
       <fieldset>
        <legend>Planet size</legend>
        <label for="map-settings-planet-radius">Planet radius (km)</label>
        <input id="map-settings-planet-radius" type="number" min="10" max="10000000" step="any" aria-describedby="map-settings-planet-scale-note map-settings-planet-error">
        <p id="map-settings-planet-scale-note" class="map-settings-note"></p>
        <p id="map-settings-planet-error" class="map-settings-note" role="status"></p>
       </fieldset>
       <fieldset id="map-settings-sizing">
        <legend>How the map changes</legend>
        <label class="map-settings-sizing-option">
         <input id="map-settings-size-coverage" type="radio" name="map-sizing" checked>
         <span><strong>Keep map coverage</strong><small>Keep the same share of the globe. The map’s distances change with the radius.</small></span>
        </label>
        <label class="map-settings-sizing-option">
         <input id="map-settings-size-distance" type="radio" name="map-sizing">
         <span><strong>Keep map distances</strong><small>Keep approximate land distances. On a smaller planet, the same map covers more of the globe.</small></span>
        </label>
        <div class="map-settings-planet-actions">
         <button id="map-settings-fit" type="button">Fit planet to map</button>
         <button id="map-settings-reset-planet" type="button">Imported scale</button>
         <button id="map-settings-earth" type="button">Earth-sized</button>
        </div>
        <p id="map-settings-fit-note" class="map-settings-note"></p>
       </fieldset>
      </div>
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
       <div id="map-settings-preview-legend" class="map-settings-preview-legend"><span>Lower</span><i aria-hidden="true"></i><span>Higher potential</span></div>
       <p id="map-settings-preview-status" class="map-settings-note" role="status"></p>
      </div>
      <dl id="map-settings-planet-stats" hidden>
       <div><dt>Planet radius</dt><dd id="map-settings-radius-summary"></dd></div>
       <div><dt>Mapped footprint</dt><dd id="map-settings-footprint-summary"></dd></div>
       <div><dt>Land coverage</dt><dd id="map-settings-coverage-summary"></dd></div>
       <div><dt>Mapped land area</dt><dd id="map-settings-area-summary"></dd></div>
      </dl>
      <dl id="map-settings-resource-stats"><div><dt>Geology seed</dt><dd id="map-settings-geology-summary"></dd></div>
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
  this.$('back').onclick=()=>this.show(this.step-1,true);
  this.$('planet-radius').oninput=()=>this.updatePlanet();
  for(const id of ['size-coverage','size-distance'])this.$(id).onchange=()=>this.updatePlanet();
  this.$('fit').onclick=()=>{
   if(!this.planetBounds)return;
   this.$('size-distance').checked=true;
   const fit=minimumRadius(this.planetBounds,this.importedRadius);
   this.$('planet-radius').value=Math.ceil(fit*100)/100;
   this.updatePlanet();
  };
  this.$('earth').onclick=()=>{
   this.$('planet-radius').value=EARTH_RADIUS;
   this.updatePlanet();
  };
  this.$('reset-planet').onclick=()=>{
   this.$('size-coverage').checked=true;
   this.$('planet-radius').value=this.importedRadius;
   this.updatePlanet();
  };
  this.dialog.addEventListener('cancel',event=>{event.preventDefault();this.finish(null);});
  this.dialog.addEventListener('keydown',event=>event.stopPropagation());
  this.form.onsubmit=event=>{
   event.preventDefault();
   if(this.step===PLANET&&!this.updatePlanet(false))return;
   if(this.step<=0){this.show(this.step+1,true);return;}
   const rules=structuredClone(this.root);
   if(this.ecologyEnabled)rules.ecosystem=structuredClone(this.ecosystem);
   else delete rules.ecosystem;
   const changed=JSON.stringify(rules)!==JSON.stringify(this.original.rules??defaultResourceRules());
   const generation=changed?{...this.original,resources:RESOURCE_GENERATION_VERSION,rules}:structuredClone(this.original);
   if(!validResourceGeneration(generation)){
    this.$('error').textContent='These settings could not be applied. Check the distribution controls.';
    return;
   }
   this.finish(this.newWorld?{generation,planet:this.planet}:{generation});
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
  this.planetSource=record.sourceSurface??record.surface;
  const importedRadius=this.planetSource?.planet?.radiusKm;
  this.importedRadius=validRadius(importedRadius)?importedRadius:EARTH_RADIUS;
  this.$('reset-planet').textContent=validRadius(importedRadius)?'Imported scale':'Reset radius';
  this.$('planet-scale-note').textContent=validRadius(importedRadius)?'Imported radius: '+fmt(importedRadius,2)+' km.':'No source scale was supplied. Using a 6,371 km reference radius; distance estimates are approximate.';
  this.planetBounds=null;
  this.planet=null;
  if(newWorld&&this.planetSource?.cellData){
   try{this.planetBounds=mappedBounds(this.planetSource.cellData);}catch{}
  }
  this.$('planet-step').hidden=!newWorld;
  this.dialog.classList.toggle('map-settings-new-world',newWorld);
  this.$('geology-step-number').textContent=newWorld?'02':'01';
  this.$('ecology-step-number').textContent=newWorld?'03':'02';
  this.$('planet-radius').value=this.importedRadius;
  this.$('size-coverage').checked=true;
  this.$('size-distance').disabled=!this.planetBounds;
  this.$('fit').disabled=!this.planetBounds;
  this.$('fit-note').textContent=this.planetBounds?'Fit finds the smallest radius that keeps the imported land clear of the poles.':'Fit needs an import with geographic cell boundaries.';
  this.$('name').textContent=record.project?.name??record.surface?.name??'Untitled map';
  this.$('error').textContent='';
  this.invoker=document.activeElement;
  this.targets=['copper',this.wild[0]?.id];
  this.preview.open(record,ecologySurface);
  this.show(newWorld?PLANET:0);
  const result=new Promise(resolve=>{this.resolve=resolve;});
  this.dialog.showModal();
  this.$('step-title').focus();
  return result;
 }
 profile(){return this.step===0?this.root:this.ecosystem.profile;}
 show(step,focus=false){
  this.step=step;
  const ecology=step===1,planet=step===PLANET;
  const preview=this.$('preview');
  this.$('planet-controls').hidden=!planet;
  this.$('target').hidden=planet;
  this.$('target-label').hidden=planet;
  this.$('preview-legend').hidden=planet;
  this.$('planet-stats').hidden=!planet;
  this.$('resource-stats').hidden=planet;
  preview.setAttribute('aria-label',planet?'Map preview of planetary coverage':'Map preview of generated potential');
  const {label,description,hint}=planet?{
   label:'Planet',description:'Set the planet’s physical size and how much of it this map covers.',
   hint:'Changing the radius here does not zoom the camera or change the original map file.'
  }:stages[step];
  this.$('step-title').textContent=label;
  this.$('description').textContent=description;
  this.$('hint').textContent=hint;
  this.$('enable-row').hidden=!ecology;
  this.$('enable').checked=this.ecologyEnabled;
  this.$('controls').hidden=planet||ecology&&!this.ecologyEnabled;
  this.$('layout').disabled=planet||ecology&&!this.ecologyEnabled;
  this.$('planet-radius').disabled=!planet;
  this.$('back').hidden=planet||step===0&&!this.newWorld;
  this.$('next').textContent=planet?'Continue to Geology':ecology?(this.newWorld?'Open Map':'Apply Map Settings'):'Continue to Ecology';
  this.$('next').disabled=false;
  const first=this.newWorld?PLANET:0;
  for(const [index,item] of [...this.dialog.querySelectorAll('.map-settings-steps li:not([hidden])')].entries()){
   if(index+first===step)item.setAttribute('aria-current','step');
   else item.removeAttribute('aria-current');
   item.toggleAttribute('data-complete',index+first<step);
  }
  this.dialog.querySelector('.map-settings-body').scrollTop=0;
  if(focus)this.$('step-title').focus({preventScroll:true});
  if(planet){this.updatePlanet();return;}
  const profile=this.profile();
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
  this.$('species-row').hidden=!ecology;
  this.customize();this.summary();this.requestPreview();
 }
 updatePlanet(render=true){
  const radius=this.$('planet-radius').valueAsNumber;
  let placement=null,error='';
  if(!validRadius(radius))error='Enter a radius from 10 to 10,000,000 km.';
  if(!error&&this.$('size-distance').checked&&this.planetBounds){
   try{
    const next=placementFor(this.planetBounds,this.importedRadius,radius);
    if(!identityPlacement(next))placement=next;
   }catch(problem){error=problem.message.replace('Fit landmass','Fit planet to map');}
  }
  this.$('planet-error').textContent=error;
  this.$('planet-radius').setAttribute('aria-invalid',String(Boolean(error)));
  this.$('next').disabled=Boolean(error);
  if(error)return false;
  this.planet={radius,placement};
  this.$('radius-summary').textContent=fmt(radius,2)+' km';
  const bounds=this.planetBounds;
  if(bounds){
   const [west,south]=mapPoint([bounds.west,bounds.south],placement);
   const [east,north]=mapPoint([bounds.east,bounds.north],placement);
   this.$('footprint-summary').textContent=fmt(east-west)+'° × '+fmt(north-south)+'°';
  }else this.$('footprint-summary').textContent='Unavailable';
  if(render){
   this.$('coverage-summary').textContent=bounds?'Calculating…':'Unavailable';
   this.$('area-summary').textContent=bounds?'Calculating…':'Unavailable';
   this.preview.planet(radius,placement);
   this.preview.request(null,null,false,angle=>this.showLandStats(angle));
  }
  return true;
 }
 showLandStats(angle){
  if(this.step!==PLANET)return;
  const known=Number.isFinite(angle);
  this.$('coverage-summary').textContent=known?fmt(angle*25/Math.PI,2)+'%':'Unavailable';
  this.$('area-summary').textContent=known?fmt(Math.round(angle*this.planet.radius**2),0)+' km²':'Unavailable';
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
