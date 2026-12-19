import assert from 'node:assert/strict';

// Deliberately use the public launcher, not constructed wizard state.
export async function checkMapSettingsPreview(browser,baseUrl,fixture){
 const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
 const $=id=>page.locator('#map-settings-'+id);
 const map=$('preview');
 const result=id=>page.locator('#map-settings-preview[data-preview-resource="'+id+'"]').waitFor({timeout:30000});
 const image=()=>map.evaluate(canvas=>canvas.toDataURL());
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 try{
  await page.goto(baseUrl);
  await page.locator('#project-library[aria-busy=false]').waitFor();
  const upload=()=>page.locator('#create-world-files').setInputFiles({
   name:'live-preview.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))
  });
  await upload();
  await page.locator('#map-settings[open]').waitFor();
  assert.equal(await $('step-title').innerText(),'Planet');
  await page.locator('#map-settings-preview[data-preview-planet]').waitFor();
  const originalPlanet=await map.getAttribute('data-preview-planet');
  const originalFootprint=await image();
  const originalRadius=await $('planet-radius').inputValue();
  await $('fit').click();
  await page.waitForFunction(key=>{
   const planet=document.querySelector('#map-settings-preview').dataset.previewPlanet;
   return planet&&planet!==key;
  },originalPlanet);
  const fittedPlanet=await map.getAttribute('data-preview-planet');
  assert.notEqual(await $('planet-radius').inputValue(),originalRadius);
  assert.notEqual(await image(),originalFootprint,'Fit changes the actual map raster, not only its label');
  assert.match(await $('coverage-summary').innerText(),/%/,'worker returns the placed land coverage');
  await $('next').click();
  assert.equal(await $('step-title').innerText(),'Geology');
  await result('copper');
  assert.equal(await map.getAttribute('data-preview-planet'),fittedPlanet,'geology uses the same proposed placement');const copper=await image();
  await $('next').click();
  assert.equal(await $('step-title').innerText(),'Ecology');
  await result('oak');
  assert.equal(await map.getAttribute('data-preview-planet'),fittedPlanet,'ecology uses the same proposed placement');
  assert.ok(await $('target').isVisible(),'the species picker is available without opening the advanced panel');
  await $('reroll').click();
  const target=$('target');
  await target.selectOption('pine');
  await target.selectOption('salmon');
  await target.selectOption('trout');
  await result('trout');
  assert.equal(await map.getAttribute('data-preview-resource'),'trout');
  // A disabled species should not leave its old map visible.
  await $('custom').locator('summary').click();
  await $('species').uncheck();
  assert.match(await $('preview-status').textContent(),/Generation is off/);
  assert.equal(await map.getAttribute('data-preview-resource'),null);
  await $('back').click();
  await result('copper');
  assert.equal(await image(),copper,'ecology rerolls do not change the geology preview');
  await $('cancel').click();
  await page.locator('#project-library[aria-busy=false]').waitFor();
  assert.equal(await page.locator('.project-card').count(),0,'previewing settings never persists a project');

  // Losing the preview worker must not block setup or leave a permanent spinner.
  await page.route('**/map-settings-preview-worker.js',route=>route.abort());
  await upload();
  await page.locator('#map-settings[open]').waitFor();
  await page.waitForFunction(()=>/could not be built/.test(document.querySelector('#map-settings-preview-status').textContent));
  assert.equal(await $('coverage-summary').innerText(),'Unavailable');
  assert.equal(await $('area-summary').innerText(),'Unavailable');
  assert.ok(await $('next').isEnabled());
  await $('cancel').click();
  assert.deepEqual(errors,[]);
  console.log('PASS: live Map Settings preview uses the latest selection and cancels cleanly.');
 }finally{await page.close();}
}
