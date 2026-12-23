// The website ID is public configuration; no API credential is shipped.
// Use the collector directly instead of running a third-party script with
// access to this origin's local worlds.
const endpoint='https://gateway.umami.is/api/send';
const website='f61f0bb3-ce90-49cb-bf8c-0924fc78507f';
const host='mrektidd.github.io';
const path='/WorldBuilder/';
const preference='worldbuilder.shareUsageStats';
const milestones=[1,5,15,30];
const intervalMs=5000;
const idleMs=60000;
const inputEvents=['pointerdown','pointermove','wheel','keydown','touchstart'];

export function createUsageStats({
 location=globalThis.location,
 navigator=globalThis.navigator,
 storage=()=>globalThis.localStorage,
 fetch=(...args)=>globalThis.fetch(...args),
 document=globalThis.document,
 window=globalThis.window,
 now=()=>globalThis.performance.now(),
 setInterval=(...args)=>globalThis.setInterval(...args),
 clearInterval=(...args)=>globalThis.clearInterval(...args)
}={}){
 const available=location?.origin==='https://'+host&&
  [path,path.slice(0,-1),path+'index.html'].includes(location.pathname)&&
  navigator?.globalPrivacyControl!==true;
 let enabled=false,ready=false,visitSent=false;
 let timer=null,lastSample=0,lastInput=null,activeMs=0;
 const emitted=new Set();
 if(available){
  try{enabled=storage().getItem(preference)!=='off';}catch{}
 }
 function send(name){
  if(!available||!enabled||navigator?.globalPrivacyControl===true||navigator?.onLine===false)return false;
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
 // Coarse foreground engagement, not an interaction log. Never store input
 // details or active seconds, and never reconstruct time after a stalled tab.
 function foreground(){
  return enabled&&navigator?.globalPrivacyControl!==true&&navigator?.onLine!==false&&
   document?.visibilityState==='visible'&&document?.hasFocus();
 }
 function resetWindow(){lastSample=now();lastInput=null;}
 function sample(){
  const t=now(),elapsed=t-lastSample;
  if(foreground()&&lastInput!==null&&elapsed>=0&&elapsed<=intervalMs*2){
   activeMs+=Math.max(0,Math.min(t,lastInput+idleMs)-lastSample);
  }
  lastSample=t;
  if(!foreground())lastInput=null;
  for(const minutes of milestones){
   if(activeMs>=minutes*60000&&!emitted.has(minutes)){
    emitted.add(minutes);
    send('active-use-'+minutes+'m');
   }
  }
  if(emitted.size===milestones.length)stopMonitoring();
 }
 function input(event){
  if(!event.isTrusted||!foreground())return;
  const t=now();
  // Settle the previous interval before a new active period begins.
  if(lastInput===null||t-lastInput>=idleMs)sample();
  lastInput=t;
 }
 function startMonitoring(){
  if(!ready||!enabled||!document||!window||timer!==null||emitted.size===milestones.length)return;
  resetWindow();
  for(const type of inputEvents)document.addEventListener(type,input,{capture:true,passive:true});
  document.addEventListener('visibilitychange',resetWindow);
  for(const type of ['focus','blur','online','offline','pagehide','pageshow'])window.addEventListener(type,resetWindow);
  timer=setInterval(sample,intervalMs);
 }
 function stopMonitoring(){
  if(timer===null)return;
  clearInterval(timer);timer=null;
  for(const type of inputEvents)document.removeEventListener(type,input,true);
  document.removeEventListener('visibilitychange',resetWindow);
  for(const type of ['focus','blur','online','offline','pagehide','pageshow'])window.removeEventListener(type,resetWindow);
  resetWindow();
 }
 return {
  available,
  get enabled(){return enabled;},
  setEnabled(value){
   if(!available)return;
   enabled=value===true;
   try{storage().setItem(preference,enabled?'on':'off');}catch{}
   visit();
   if(enabled)startMonitoring();
   else {stopMonitoring();activeMs=0;}
  },
  launcherReady(){ready=true;visit();startMonitoring();},
  worldCreated(){send('world-created');}
 };
}
