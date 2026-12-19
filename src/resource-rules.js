export const LEGACY_RESOURCE_GENERATION = 2;
export const RESOURCE_GENERATION_VERSION = 3;

export const RULE_SLIDERS = [
 {key:'frequency', label:'Frequency', min:25, max:300,
  hint:'More deposits, or more common rich habitats.'},
 {key:'size', label:'Size', min:25, max:250,
  hint:'Wider deposits and broader habitat patterns.'},
 {key:'richness', label:'Richness', min:0, max:300,
  hint:'Higher resource intensity. At 0%, this resource is not generated.'}
];
const neutral = Object.freeze({frequency:100,size:100,richness:100});

export function defaultResourceRules(){
 return {layout:0,world:{...neutral},overrides:{}};
}

const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
function validSliders(value) {
 return object(value) && RULE_SLIDERS.every(({key,min,max}) =>
  Number.isInteger(value[key]) && value[key] >= min && value[key] <= max);
}
const bounded=(value,max)=>Number.isInteger(value)&&value>=0&&value<=max;
const resourceId=id=>/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(id);
const validMap=(map,max,key=resourceId)=>object(map)&&Object.keys(map).length<=128&&
 Object.entries(map).every(([id,value])=>key(id)&&bounded(value,max));

function validProfile(profile) {
 return object(profile)&&bounded(profile.layout,0xffffffff)&&validSliders(profile.world)&&
  object(profile.overrides)&&Object.keys(profile.overrides).length<=128&&
  Object.entries(profile.overrides).every(([id,values])=>resourceId(id)&&validSliders(values));
}

export function ecosystemDefaults(seed='') {
 return {version:2,seed,profile:defaultResourceRules(),abundance:100,
  diversity:100,isolation:50,guarantee:false,categories:{},offsets:{},species:{}};
}

function validEcosystem(eco) {
 return object(eco)&&eco.version===2&&typeof eco.seed==='string'&&eco.seed.length<=128&&
  validProfile(eco.profile)&&bounded(eco.abundance,300)&&bounded(eco.diversity,150)&&
  bounded(eco.isolation,100)&&typeof eco.guarantee==='boolean'&&
  validMap(eco.categories,300,id=>/^[A-Za-z][A-Za-z ]{0,31}$/.test(id))&&
  validMap(eco.offsets,0xffffffff)&&validMap(eco.species,1);
}

// Generating ecosystems is opt-in for existing archives. Copy the configuration
// before editing a draft so no change leaks into the currently rendered world.
export function enableEcosystem(generation,seed='') {
 const rules=structuredClone(generation?.rules??defaultResourceRules());
 rules.ecosystem??=ecosystemDefaults(seed);
 return {resources:RESOURCE_GENERATION_VERSION,rules};
}

export function validResourceGeneration(generation) {
 if (!object(generation)) return false;
 if (generation.resources===LEGACY_RESOURCE_GENERATION) return generation.rules===undefined;
 if (generation.resources!==RESOURCE_GENERATION_VERSION) return false;
 const rules=generation.rules;
 return rules===undefined||(validProfile(rules)&&
  (rules.ecosystem===undefined||validEcosystem(rules.ecosystem)));
}

export function rulesFor(generation,id,biological=false,group) {
 const ecosystem=generation?.rules?.ecosystem;
 const rules=biological?ecosystem?.profile:generation?.rules;
 const {frequency,size,richness}=rules&&Object.hasOwn(rules.overrides,id)?rules.overrides[id]:rules?.world??neutral;
 const profile={layout:rules?.layout??0,frequency,size,richness};
 return biological?{...profile,abundance:ecosystem?.abundance??100,
  category:ecosystem?.categories?.[group]??100,offset:ecosystem?.offsets?.[id]??0}:profile;
}

export function ruleKey(generation,id,kind,group) {
 const biological=kind==='wild';
 const eco=generation?.rules?.ecosystem;
 if(biological&&!eco)return 'disabled';
 const profile=rulesFor(generation,id,biological,group);
 return JSON.stringify(biological?[profile,eco.seed,eco.diversity,eco.isolation,eco.guarantee,eco.species[id]??1]:profile);
}

export function changedResourceFields(resources,current,next) {
 return resources.filter(({id,kind,group})=>ruleKey(current,id,kind,group)!==ruleKey(next,id,kind,group));
}

function canonical(value) {
 if(!object(value))return value;
 return Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])]));
}

export function sameResourceRules(a,b) {
 return JSON.stringify(canonical(a?.rules??defaultResourceRules()))===
  JSON.stringify(canonical(b?.rules??defaultResourceRules()));
}
