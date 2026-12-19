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
