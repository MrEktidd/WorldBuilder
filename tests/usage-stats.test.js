import test from 'node:test';
import assert from 'node:assert/strict';
import {createUsageStats} from '../src/projects/usage-stats.js';

function fixture(url='https://mrektidd.github.io/WorldBuilder/?project=private-sample',navigator={onLine:true},initial=null){
 const calls=[],stored=new Map([['worldbuilder.shareUsageStats',initial]]);
 const stats=createUsageStats({location:new URL(url),navigator,storage:()=>({getItem:key=>stored.get(key),setItem:(key,value)=>stored.set(key,value)}),
  fetch:(url,args)=>{calls.push({url,args,body:JSON.parse(args.body)});return Promise.reject(Error('offline'));}});
 return {stats,calls,stored};
}
test('usage stats count a visit once and count new worlds by default',()=>{
 const {stats,calls,stored}=fixture();
 assert.equal(stats.enabled,true);
 stats.launcherReady();stats.launcherReady();stats.worldCreated();
 assert.deepEqual(calls.map(call=>call.body.payload.name),[undefined,'world-created']);
 for(const {body,args} of calls){
  assert.deepEqual(Object.keys(body.payload).filter(k=>k!=='name').sort(),['hostname','tag','url','website']);
  assert.equal(body.payload.url,'/WorldBuilder/');
  assert.equal(body.payload.tag,'WorldBuilder');
  assert.equal(args.credentials,'omit');
  assert.equal(args.referrerPolicy,'no-referrer');
  assert.ok(!args.body.includes('private-sample'));
 }
 stats.setEnabled(false);stats.worldCreated();
 assert.equal(stored.get('worldbuilder.shareUsageStats'),'off');
 const next=fixture(undefined,undefined,stored.get('worldbuilder.shareUsageStats'));
 assert.equal(next.stats.enabled,false);
 next.stats.launcherReady();next.stats.worldCreated();
 assert.equal(next.calls.length,0);
 next.stats.setEnabled(true);
 assert.equal(next.stored.get('worldbuilder.shareUsageStats'),'on');
 assert.equal(next.calls.length,1);
 stats.setEnabled(true);
 assert.equal(calls.length,2);
});
test('other projects, localhost, offline and privacy-signal browsers do not send stats',()=>{
 for(const [url,navigator] of [
  ['https://mrektidd.github.io/world-sim/',{}],
  ['https://mrektidd.github.io/WorldBuilder/tests/',{}],
  ['http://localhost:8080/WorldBuilder/',{}],
  ['https://mrektidd.github.io/WorldBuilder/',{onLine:false}],
  ['https://mrektidd.github.io/WorldBuilder/',{globalPrivacyControl:true}]
 ]){
  const {stats,calls}=fixture(url,navigator,'on');
  stats.launcherReady();stats.worldCreated();
  assert.equal(calls.length,0,url);
 }
});

function engagementFixture(initial=null,navigator={onLine:true}){
 let time=0,timer=null;
 function target(){
  const listeners=new Map();
  return {addEventListener:(type,listener)=>listeners.set(type,listener),
   removeEventListener:(type,listener)=>{if(listeners.get(type)===listener)listeners.delete(type);},
   fire:(type,isTrusted=true)=>listeners.get(type)?.({isTrusted}),listeners};
 }
 const document=Object.assign(target(),{visibilityState:'visible',focused:true,hasFocus(){return this.focused;}});
 const window=target(),calls=[];
 const stats=createUsageStats({location:new URL('https://mrektidd.github.io/WorldBuilder/?world=secret'),navigator,
  storage:()=>({getItem:()=>initial,setItem:()=>{}}),fetch:(_url,args)=>{calls.push(JSON.parse(args.body).payload);},
  document,window,now:()=>time,setInterval:callback=>{timer=callback;return 1;},clearInterval:()=>{timer=null;}});
 const advance=(ms,interact=false)=>{
  for(let i=0;i<ms;i+=5000){
   time+=Math.min(5000,ms-i);
   timer?.();
   if(interact)document.fire('pointermove');
  }
 };
 return {stats,calls,document,window,navigator,advance,stall:ms=>{time+=ms;timer?.();},names:()=>calls.map(e=>e.name).filter(Boolean)};
}
test('foreground use emits bounded milestones once per load, with no extra payload data',()=>{
 const f=engagementFixture();
 f.stats.launcherReady();f.stats.launcherReady();
 f.document.fire('pointerdown');
 f.advance(60000,true);
 assert.deepEqual(f.names(),['active-use-1m']);
 f.advance(240000,true);
 assert.deepEqual(f.names(),['active-use-1m','active-use-5m']);
 f.advance(600000,true);
 f.advance(900000,true);
 assert.deepEqual(f.names(),['active-use-1m','active-use-5m','active-use-15m','active-use-30m']);
 f.advance(1800000,true);
 assert.equal(f.names().length,4);
 assert.equal(f.document.listeners.size,0);
 assert.equal(f.window.listeners.size,0);
 for(const p of f.calls){
  assert.deepEqual(Object.keys(p).filter(k=>k!=='name').sort(),['hostname','tag','url','website']);
  assert.ok(!JSON.stringify(p).includes('secret'));
 }
});
test('untrusted input, idle, hidden, unfocused, offline and suspended time do not count',()=>{
 const f=engagementFixture();
 f.stats.launcherReady();
 f.document.fire('pointermove',false);
 f.advance(120000);
 assert.deepEqual(f.names(),[]);
 f.document.fire('pointerdown');
 f.advance(20000,true);
 f.document.visibilityState='hidden';f.document.fire('visibilitychange');
 f.advance(300000,true);
 f.document.visibilityState='visible';f.document.fire('visibilitychange');
 f.advance(60000);
 f.document.focused=false;f.window.fire('blur');
 f.advance(300000,true);
 f.document.focused=true;f.window.fire('focus');
 f.navigator.onLine=false;f.window.fire('offline');
 f.advance(300000,true);
 f.navigator.onLine=true;f.window.fire('online');
 f.advance(60000);
 f.document.fire('keydown');
 f.stall(300000);
 assert.deepEqual(f.names(),[]);
 f.document.fire('pointerdown');f.advance(40000,true);
 assert.deepEqual(f.names(),['active-use-1m']);
 f.advance(300000);
 assert.deepEqual(f.names(),['active-use-1m']);
});
test('opt-out clears partial active time and detaches monitor; opt-in requires new activity',()=>{
 const f=engagementFixture();
 f.stats.launcherReady();
 f.document.fire('pointerdown');f.advance(50000,true);
 f.stats.setEnabled(false);f.advance(1800000,true);
 assert.equal(f.document.listeners.size,0);
 assert.deepEqual(f.names(),[]);
 f.stats.setEnabled(true);f.advance(60000);
 f.document.fire('pointerdown');f.advance(10000,true);
 assert.deepEqual(f.names(),[]);
 f.advance(50000,true);
 assert.deepEqual(f.names(),['active-use-1m']);
 f.stats.setEnabled(false);f.stats.setEnabled(true);
 f.document.fire('pointerdown');f.advance(60000,true);
 assert.deepEqual(f.names(),['active-use-1m']);
 const off=engagementFixture('off');off.stats.launcherReady();off.advance(1800000,true);
 assert.equal(off.calls.length,0);
 const gpc=engagementFixture('on',{globalPrivacyControl:true});gpc.stats.launcherReady();gpc.advance(1800000,true);
 assert.equal(gpc.calls.length,0);
});
