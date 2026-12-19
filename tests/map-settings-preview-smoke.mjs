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
  await page.locator('#create-world-files').setInputFiles({
   name:'live-preview.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))
  });
  await page.locator('#map-settings[open]').waitFor();
  assert.equal(await $('step-title').innerText(),'Geology');
  await result('copper');const copper=await image();
  await $('next').click();
  assert.equal(await $('step-title').innerText(),'Ecology');
  await result('oak');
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
  assert.deepEqual(errors,[]);
  console.log('PASS: live Map Settings preview uses the latest selection and cancels cleanly.');
 }finally{await page.close();}
}
