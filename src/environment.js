import {rotate} from './geo.js';

export const MAX_GEOLOGY_ZONES=8;
export const TEMPERATURE_UNIT=13;
export const EFFECTS=['shadows','occlusion','vegetation','waterMotion','landforms','fog','celestial'];

const daylight=[-.74,.44,.39];

export function worldSun(view,options){
 if(!options.celestial)return rotate(daylight,view.yaw,view.pitch);
 const longitude=(options.sunLongitude??0)*Math.PI/180;
 const latitude=(options.sunLatitude??15)*Math.PI/180;
 return [Math.sin(longitude)*Math.cos(latitude),Math.sin(latitude),Math.cos(longitude)*Math.cos(latitude)];
}

export function bindEnvironment(gl,u,options,sun){
 gl.uniform3fv(u.sunWorld,sun);
 for(const key of EFFECTS)gl.uniform1i(u[key],Number(options[key]??(key!=='celestial')));
 const zones=options.geology??[];
 gl.uniform1i(u.geologyCount,zones.length);
 if(!zones.length)return;
 gl.uniform4fv(u.geologyZones,zones.flatMap(zone=>zone.position));
 gl.uniform1iv(u.geologyProfiles,zones.map(zone=>zone.profile));
}

export const environmentUniforms=['sunWorld',...EFFECTS,'geologyCount','geologyZones','geologyProfiles'];
