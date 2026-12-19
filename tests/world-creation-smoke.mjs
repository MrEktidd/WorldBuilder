import assert from 'node:assert/strict';
import {importFreshWorld} from './map-settings-smoke.mjs';

export async function checkWorldCreation(browser,baseUrl,fixture){
 const page=await browser.newPage({viewport:{width:1440,height:870},reducedMotion:'reduce',serviceWorkers:'block'});
 const $=id=>page.locator('#'+id);
 const payload={name:'creation.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))};
 const ready=()=>page.waitForFunction(()=>!document.getElementById('atlas-app').hidden&&
  document.getElementById('status').textContent==='Atlas ready'&&!document.getElementById('projects-back').disabled);
 const loading=page.locator('#world-creation[open]');
 const pattern='**/src/render-worker.js*';
 const faults=[];page.on('pageerror',error=>faults.push(error.message));
 try{
  await page.goto(baseUrl);
  await page.locator('#project-library[aria-busy=false]').waitFor();
  let releaseWorker;
  await page.route(pattern,route=>new Promise(resolve=>{releaseWorker=async()=>{await route.continue();resolve();};}));
  await importFreshWorld(page,payload,{ecology:true});
  await loading.waitFor();
  assert.equal(await loading.getByRole('heading',{name:'Creating your world'}).count(),1);
  await page.waitForFunction(()=>document.getElementById('world-creation-stage').textContent==='Preparing the world atlas…');
  assert.ok(await loading.locator('img').evaluate(img=>img.complete&&img.naturalWidth>0));
  assert.equal(await loading.locator('.loader').evaluate(el=>getComputedStyle(el).animationName),'none');
  assert.equal(await $('projects-back').isDisabled(),true);
  await page.keyboard.press('Escape');
  assert.equal(await loading.isVisible(),true,'Escape cannot interrupt a live save/load transaction');
  // The dialog is visible with actual preparation status while terrain work is gated.
  for(let i=0;!releaseWorker&&i<50;i++)await new Promise(resolve=>setTimeout(resolve,20));
  assert.ok(releaseWorker,'terrain worker should be requested behind the modal');
  await releaseWorker();
  await ready();
  await loading.waitFor({state:'hidden'});
  await page.waitForFunction(()=>document.activeElement===document.getElementById('globe'));

  await $('projects-back').click();
  await $('project-library').locator('.project-card').first().waitFor();
  await page.unroute(pattern);
  await page.route(pattern,route=>route.abort(),{times:1});
  await importFreshWorld(page,payload);
  await page.locator('#project-message.project-error').waitFor();
  assert.equal(await loading.count(),0,'a failed worker never traps the user behind the loader');
  assert.equal(await $('project-launcher').isVisible(),true);
  // The save completed before terrain failed, so the project can be reopened.
  const projects=$('project-library').locator('.project-card');
  await page.locator('#project-library[aria-busy=false]').waitFor();
  assert.equal(await projects.count(),2);
  await projects.first().getByRole('button',{name:'Open',exact:true}).click();
  await ready();
  assert.equal(await loading.count(),0,'opening a saved map uses the ordinary atlas loader');
  assert.deepEqual(faults,[]);
  console.log('PASS: World Sim loading artwork, real atlas progress, safe handoff and worker failure recovery.');
 }finally{await page.close();}
}
