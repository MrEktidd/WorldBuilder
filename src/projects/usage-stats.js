// The website ID is public configuration; no API credential is shipped.
// Use the collector directly instead of running a third-party script with
// access to this origin's local worlds.
const endpoint='https://gateway.umami.is/api/send';
const website='f61f0bb3-ce90-49cb-bf8c-0924fc78507f';
const host='mrektidd.github.io';
const path='/WorldBuilder/';
const preference='worldbuilder.shareUsageStats';

export function createUsageStats({
 location=globalThis.location,
 navigator=globalThis.navigator,
 storage=()=>globalThis.localStorage,
 fetch=(...args)=>globalThis.fetch(...args)
}={}){
 const available=location?.origin==='https://'+host&&
  [path,path.slice(0,-1),path+'index.html'].includes(location.pathname)&&
  navigator?.globalPrivacyControl!==true;
 let enabled=false,ready=false,visitSent=false;
 if(available){
  try{enabled=storage().getItem(preference)!=='off';}catch{}
 }
 function send(name){
  if(!available||!enabled||navigator?.onLine===false)return false;
  const payload={website,hostname:host,url:path,tag:'WorldBuilder'};
  if(name)payload.name=name;
  try{
   // No query/history, cookies, referrer, project data or distinct IDs.
   Promise.resolve(fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},
    credentials:'omit',referrerPolicy:'no-referrer',keepalive:true,
    body:JSON.stringify({type:'event',payload})
   })).catch(()=>{});
   return true;
  }catch{return false;}
 }
 function visit(){
  if(ready&&!visitSent)visitSent=send();
 }
 return {
  available,
  get enabled(){return enabled;},
  setEnabled(value){
   if(!available)return;
   enabled=value===true;
   try{storage().setItem(preference,enabled?'on':'off');}catch{}
   visit();
  },
  launcherReady(){ready=true;visit();},
  worldCreated(){send('world-created');}
 };
}
