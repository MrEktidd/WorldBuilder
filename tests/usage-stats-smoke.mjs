import assert from 'node:assert/strict';
import {importFreshWorld} from './map-settings-smoke.mjs';

export async function checkUsageStats(browser,baseUrl,fixture){
 const page=await browser.newPage({viewport:{width:1280,height:850},reducedMotion:'reduce',serviceWorkers:'block'});
 const live='https://mrektidd.github.io/WorldBuilder/';
 const events=[];
 await page.route(live+'**',async route=>{
  const req=new URL(route.request().url());
  const local=new URL(req.pathname.slice('/WorldBuilder'.length)+req.search,baseUrl);
  await route.fulfill({response:await route.fetch({url:local.href})});
 });
 // No real analytics are sent: the official hostname and collector are both intercepted.
 await page.route('https://gateway.umami.is/api/send',async route=>{
  if(route.request().method()==='POST')events.push(route.request().postDataJSON());
  await route.fulfill({status:200,json:{},headers:{'Access-Control-Allow-Origin':'*',
   'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'content-type'}});
 });
 const $=id=>page.locator('#'+id);
 const ready=()=>page.waitForFunction(()=>document.getElementById('status').textContent==='Atlas ready'&&
  !document.getElementById('projects-back').disabled&&!document.getElementById('world-creation').open);
 try{
  await page.goto(live+'?test-secret=not-transmitted');
  await page.locator('#project-library[aria-busy=false]').waitFor();
  const consent=$('share-usage-stats');
  assert.equal(await consent.isChecked(),false);
  assert.deepEqual(events,[]);
  const event=page.waitForRequest('https://gateway.umami.is/api/send');
  await consent.check();
  await event;
  const payload={name:'usage-fixture.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))};
  const worldEvent=page.waitForResponse('https://gateway.umami.is/api/send');
  await importFreshWorld(page,payload);
  await ready();
  await worldEvent;
  await $('projects-back').click();
  await $('world-list').getByRole('button',{name:'Open',exact:true}).first().click();
  await ready();
  await $('projects-back').click();
  await $('demo-world').click();
  await ready();
  await $('projects-back').click();
  await consent.uncheck();
  assert.deepEqual(events.map(e=>e.payload.name),[undefined,'world-created']);
  for(const {payload} of events){
   assert.equal(payload.url,'/WorldBuilder/');
   assert.equal(payload.tag,'WorldBuilder');
   assert.ok(!JSON.stringify(payload).includes('test-secret'));
  }
  console.log('PASS: opted-in WorldBuilder launcher and new-world counts; reopen does not count.');
 }finally{await page.close();}
}
