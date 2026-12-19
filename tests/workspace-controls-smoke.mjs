import assert from 'node:assert/strict';
import {importFreshWorld} from './map-settings-smoke.mjs';

export async function checkWorkspaceControls(browser,baseUrl,fixture){
 const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 try{
  const load=()=>page.waitForFunction(()=>document.getElementById('status').textContent==='Atlas ready'&&
   !document.getElementById('projects-back').disabled);
  await page.goto(baseUrl);
  await page.locator('#project-library[aria-busy=false]').waitFor();
  await importFreshWorld(page,{name:'workspace.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
  await load();
  assert.equal(await page.locator('#world-name').textContent(),fixture.info.mapName);
  assert.ok((await page.locator('#world-name').boundingBox()).y<57,'world title remains in the top bar');
  const bar=page.locator('#studio-mapbar');
  const initial=await bar.boundingBox();
  const edge=page.getByRole('separator',{name:'Resize workspace panel'});
  await edge.press('ArrowRight');
  assert.ok(Math.abs((await bar.boundingBox()).x-initial.x)<1,'toolbar does not shift on resizing');
  await edge.press('End');
  await page.waitForFunction(()=>document.getElementById('atlas-app').dataset.paneFocus==='left');
  const rail=await page.locator('nav.rail').boundingBox();
  const full=await page.locator('#sidebar').boundingBox();
  assert.ok(Math.abs(full.x-rail.x-rail.width)<1&&Math.abs(full.x+full.width-1440)<1);
  await page.getByRole('button',{name:'Restore split (navigation)'}).click();
  await page.locator('#atlas-thematic-mode-trigger').press('ArrowDown');
  const menu=page.locator('#atlas-thematic-mode-menu');
  assert.equal(await menu.isVisible(),true);
  await menu.getByRole('menuitemradio',{name:'Political'}).click();
  assert.equal(await page.locator('#atlas-thematic-mode').inputValue(),'4');
  await page.locator('#atlas-thematic-mode-trigger').press('ArrowDown');
  await page.keyboard.press('Escape');
  assert.equal(await menu.isVisible(),false);
  assert.equal(await page.locator('#atlas-thematic-mode-trigger').evaluate(e=>e===document.activeElement),true);
  await page.locator('[data-workspace=settings]').click();
  const highlight=page.getByLabel('Highlight colour');
  await highlight.fill('#d97852');
  await highlight.dispatchEvent('change');
  await page.reload();
  assert.equal(await page.evaluate(()=>document.documentElement.style.getPropertyValue('--highlight')),'#d97852');
  assert.deepEqual(errors,[]);
  console.log('PASS: fixed world title and toolbar, full-width workspace, keyboard Themes menu, and persistent highlight.');
 }finally{await page.close();}
}
