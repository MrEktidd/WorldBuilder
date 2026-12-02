import {MAX_GEOLOGY_ZONES} from './environment.js';
import {rotate} from './geo.js';

export const GEOLOGY_PROFILES=['Granite','Sandstone','Basalt','Limestone'];

function storageKey(surface){
 return 'worldbuilder.geology.'+JSON.stringify([surface.name,surface.source,surface.width,surface.height]);
}

export function loadGeology(surface){
 try{
  const zones=JSON.parse(localStorage.getItem(storageKey(surface)))??[];
  return zones.filter(zone=>Number.isInteger(zone.profile)&&zone.profile>0&&zone.profile<=GEOLOGY_PROFILES.length
   &&Array.isArray(zone.position)&&zone.position.length===4&&zone.position.every(Number.isFinite)
   &&zone.position[3]>=Math.cos(Math.PI/30)&&zone.position[3]<1).slice(0,MAX_GEOLOGY_ZONES);
 }catch{return [];}
}

export function saveGeology(surface,zones){
 try{localStorage.setItem(storageKey(surface),JSON.stringify(zones));return true;}
 catch{return false;}
}

export function geologyAtCenter(view,radius,profile){
 const center=rotate([0,0,1],view.yaw,view.pitch);
 return {profile,position:[...center,Math.cos(radius*Math.PI/180)]};
}
