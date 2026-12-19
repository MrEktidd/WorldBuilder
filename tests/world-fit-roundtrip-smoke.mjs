import assert from 'node:assert/strict';
import {mapPoint} from '../src/world/world-placement.js';

const name='Fit reference marker';
const coordinates=[-22,14];
const landmark={type:'FeatureCollection',features:[{type:'Feature',geometry:{type:'Point',coordinates},
 properties:{id:42,name,type:'tower',icon:'glyph-1f3f0'}}]};
const upload=(name,contents)=>({name,mimeType:'application/json',buffer:Buffer.from(JSON.stringify(contents))});
const coordLabel=([lon,lat])=>Math.abs(lat).toFixed(2)+'° '+(lat<0?'S':'N')+' · '+Math.abs(lon).toFixed(2)+'° '+(lon<0?'W':'E');

export async function checkWorldFitRoundtrip(browser,baseUrl,fixture){
 const page=await browser.newPage({viewport:{width:1440,height:920},reducedMotion:'reduce',serviceWorkers:'block'});
 page.setDefaultTimeout(30000);
 const $=id=>page.locator('#'+id), dialog=$('studio-dialog'), wizard=$('map-settings');
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 const ready=()=>page.waitForFunction(()=>!document.getElementById('atlas-app').hidden&&
  document.getElementById('status').textContent==='Atlas ready'&&
  !document.getElementById('projects-back').disabled,null,{timeout:60000});
 const saved=()=>page.evaluate(async()=>{
  const {listProjects,openProject}=await import('./src/projects/project-store.js');
  return Promise.all((await listProjects()).map(async project=>{
   const {foundation,edits}=await openProject(project.id);
   return {planet:edits.planet,places:edits.studio.places,
    source:await foundation.files[0].text(),markers:JSON.parse(await edits.layers.markers.text())};
  }));
 });
 const landmarkAt=async expected=>{
  await page.keyboard.press('Control+k');
  await dialog.getByLabel('Search world',{exact:true}).fill(name);
  await dialog.getByRole('button',{name:new RegExp(name)}).click();
  await dialog.getByText(new RegExp(expected.replaceAll('.','\\.'))).waitFor();
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'hidden'});
 };
 try{
  await page.goto(baseUrl);
  await page.locator('#project-library[aria-busy=false]').waitFor();
  await $('create-world-files').setInputFiles([upload('fit-source.json',fixture),upload('Markers.geojson',landmark)]);
  await wizard.waitFor();
  const originalRadius=await $('map-settings-planet-radius').inputValue();
  await $('map-settings-fit').click();
  const fittedRadius=await $('map-settings-planet-radius').inputValue();
  assert.notEqual(fittedRadius,originalRadius);
  await $('map-settings-next').click();
  await $('map-settings-next').click();
  await $('map-settings-enable').uncheck();
  await $('map-settings-next').click();
  await ready();
  const [initial]=await saved();
  assert.equal(initial.planet.radius,Number(fittedRadius));
  assert.ok(initial.planet.placement&&initial.planet.placement.scale!==1);
  assert.equal(initial.source,JSON.stringify(fixture));
  assert.deepEqual(initial.markers,landmark);
  const fittedLabel=coordLabel(mapPoint(coordinates,initial.planet.placement));
  assert.notEqual(fittedLabel,coordLabel(coordinates));
  await landmarkAt(fittedLabel);
  await $('studio-map-actions').click();
  await page.getByRole('menuitem',{name:'Places',exact:true}).click();
  await page.getByRole('menuitem',{name:'Add location',exact:true}).click();
  await dialog.getByRole('textbox',{name:'Name',exact:true}).fill('New point on the fitted globe');
  await dialog.getByRole('button',{name:'Save location',exact:true}).click();
  await $('project-save').click();
  await $('project-save-state').getByText('All changes saved locally',{exact:true}).waitFor();
  const [expected]=await saved();
  assert.equal(expected.places[0].name,'New point on the fitted globe');
  const [download]=await Promise.all([page.waitForEvent('download'),$('project-backup').click()]);
  const archive=await download.path();
  await $('projects-back').click();
  await $('world-list').getByRole('button',{name:'Open',exact:true}).first().click();
  await ready();
  assert.deepEqual((await saved())[0],expected);
  await landmarkAt(fittedLabel);
  await $('projects-back').click();
  await $('world-archive-file').setInputFiles(archive);
  await ready();
  await landmarkAt(fittedLabel);
  const restored=await saved();
  assert.equal(restored.length,2);
  assert.ok(restored.every(item=>JSON.stringify(item)===JSON.stringify(expected)),
   'both saved worlds keep the source, fit, companion marker and authored point without double projection');
  assert.deepEqual(errors,[]);
  console.log('PASS: fitted globe and landmark survive save/reopen and portable archive import.');
 }finally{await page.close();}
}
