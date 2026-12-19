import {worldSeed} from './terrain-lod.js';
import {DAMIA_PLANET,validRadius,dimensions,elevationM,terrainProfile} from './planet-model.js';
const $=id=>document.getElementById(id);
function planetMeta(surface){
 return surface.planet??(surface.source==='Built-in overview'?DAMIA_PLANET:{radiusKm:null,heightExponent:null,source:'Earth-sized fallback; reimport Full JSON for scale'});
}
export function legacyPlanetKey(s){
 const meta=planetMeta(s);
 let hash=2166136261;
 for(let i=0;i<s.data.length;i+=Math.max(4,Math.floor(s.data.length/4096/4)*4)){
  hash=Math.imul(hash^s.data[i],16777619);hash=Math.imul(hash^s.data[i+2],16777619);
 }
 return 'worldbuilder.planet.v1.'+JSON.stringify([s.name,meta.id||hash>>>0]);
}
export function readLegacyPlanetSettings(surface){
 try {return JSON.parse(localStorage.getItem(legacyPlanetKey(surface)))??{};}
 catch {return {};}
}
function storedPlanet(s,saved){
 const meta=planetMeta(s);
 const override=validRadius(saved.radius);
 return {meta,placement:saved.placement??null,key:meta.seed||meta.id||legacyPlanetKey(s),override,radius:override?saved.radius:meta.radiusKm??6371,units:saved.units==='mi'?'mi':'km',
  mode:saved.mode==='physical'&&meta.heightExponent?'physical':'cinematic',exaggeration:Math.max(1,Math.min(20,Number(saved.exaggeration)||1))};
}
function settingsProfile({meta,radius,mode,exaggeration,key}){
 return {...terrainProfile(meta,radius,mode,exaggeration),radiusM:radius*1000,seed:worldSeed(meta?.seed||meta?.id||key)};
}
export class PlanetSettings {
 constructor(change,notify,saveWorld=()=>{}){this.change=change;this.notify=notify;this.saveWorld=saveWorld;this.radius=6371;this.units='km';this.mode='cinematic';this.exaggeration=1;
 $('planet-open').onclick=()=>{$('planet-panel').hidden=!$('planet-panel').hidden;$('planet-open').setAttribute('aria-expanded',String(!$('planet-panel').hidden));};
 $('planet-close').onclick=()=>{$('planet-panel').hidden=true;$('planet-open').setAttribute('aria-expanded','false');};
 $('planet-apply').onclick=()=>{if(this.placement)return;const r=Number($('planet-radius').value);if(!validRadius(r))return notify('Enter a radius from 10 to 10,000,000 km.');this.radius=r;this.override=true;this.save();};
 $('planet-restore').onclick=()=>{if(this.placement)return;this.radius=this.meta.radiusKm??6371;this.override=false;this.save();};
 $('planet-units').onchange=e=>{this.units=e.target.value;this.save();};
 $('planet-relief').onchange=e=>{this.mode=e.target.value;this.save();};
 $('planet-exaggeration').onchange=e=>{this.exaggeration=Math.max(1,Math.min(20,Number(e.target.value)||1));this.save();};
 }
 setSurface(s,saved={}){Object.assign(this,storedPlanet(s,saved));this.refresh();}
 profileFor(s,saved={}){return settingsProfile(storedPlanet(s,saved));}
 save(){this.saveWorld({radius:this.override?this.radius:null,units:this.units,mode:this.mode,exaggeration:this.exaggeration});this.refresh();}
 refresh(){const d=dimensions(this.radius);$('planet-radius').value=this.radius.toFixed(2);$('planet-units').value=this.units;$('planet-relief').value=this.mode;$('planet-relief').options[1].disabled=!this.meta.heightExponent;$('planet-exaggeration').value=this.exaggeration;$('planet-exaggeration').disabled=this.mode!=='physical';
 for(const id of ['planet-radius','planet-apply','planet-restore'])$(id).disabled=Boolean(this.placement);
 $('planet-source').textContent=this.placement?'Saved landmass fit · radius fixed':this.override?'User-defined radius':this.meta.source;
 $('planet-diameter').textContent=this.length(d.diameter);$('planet-circumference').textContent=this.length(d.circumference);$('planet-area').textContent=this.area(d.area);$('planet-sample').textContent=this.length(d.circumference/4096)+' at equator (4K cache)';
 const a=this.meta.latRadiusKm,b=this.meta.lonRadiusKm;$('planet-warning').textContent=a&&b&&Math.abs(a-b)/a>.02?'Latitude and longitude scales disagree; using north–south span. Override if needed.':!this.meta.radiusKm&&!this.override?'Radius is assumed, not imported. Reimport Full JSON or set it here.':'';
 this.change(this.profile());}
 length(km){const n=km*(this.units==='mi'?1/1.609344:1);if(Math.abs(n)<1)return this.units==='mi'?Math.round(km*3280.84).toLocaleString()+' ft':Math.round(km*1000).toLocaleString()+' m';return n.toLocaleString(undefined,{maximumFractionDigits:2})+' '+this.units;}
 area(km2){return (km2*(this.units==='mi'?1/1.609344**2:1)).toLocaleString(undefined,{maximumFractionDigits:2})+' '+this.units+'²';}
 elevation(cell){const m=elevationM(cell.height,this.meta);return cell.type===1&&m!==null?this.length(m/1000):null;}
 profile(){return settingsProfile(this);}
}
