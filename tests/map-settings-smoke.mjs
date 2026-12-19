import assert from 'node:assert/strict';
const numbered=(page,id)=>page.locator('#map-settings-'+id);
const wizard=page=>page.locator('dialog#map-settings[open]');
const ready=page=>page.waitForFunction(()=>document.getElementById('status').textContent==='Atlas ready'&&!document.getElementById('projects-back').disabled,null,{timeout:60000});

export async function importFreshWorld(page,files,{ecology=false}={}){
 await page.locator('#create-world-files').setInputFiles(files);
 await wizard(page).waitFor({timeout:60000});
 assert.equal(await numbered(page,'step-title').textContent(),'Planet');
 await numbered(page,'next').click();
 assert.equal(await numbered(page,'step-title').textContent(),'Geology');
 await numbered(page,'next').click();
 assert.equal(await numbered(page,'step-title').textContent(),'Ecology');
 if(!ecology)await numbered(page,'enable').uncheck();
 await numbered(page,'next').click();
 await wizard(page).waitFor({state:'hidden'});
}

export async function checkMapSettings(browser,baseUrl,fixture){
 const page=await browser.newPage({viewport:{width:1366,height:880},locale:'en-US',reducedMotion:'reduce',serviceWorkers:'block'});
 const $=id=>numbered(page,id),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 page.setDefaultTimeout(30000);
 const upload=()=>page.locator('#create-world-files').setInputFiles({name:'map-settings.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 const again=async()=>{
  if(!await $('open').isVisible())await page.locator('[data-workspace=settings]').click();
  await $('open').click();
  await wizard(page).waitFor();
 };
 try{
  await page.goto(baseUrl);
  await page.locator('#project-library[aria-busy=false]').waitFor();
  await upload();
  await wizard(page).waitFor({timeout:60000});
  assert.equal(await $('step-title').textContent(),'Planet');
  await $('cancel').click();
  await page.locator('#project-library[aria-busy=false]').waitFor();
  assert.equal(await page.locator('.project-card').count(),0,'Cancel before opening does not create a world');
  await upload();
  await wizard(page).waitFor({timeout:60000});
  await $('next').click();
  assert.equal(await $('step-title').textContent(),'Geology');
  const ecologyBefore=await $('ecology-summary').textContent();
  const geologyBefore=await $('layout').inputValue();
  await $('reroll').click();
  const geology=await $('layout').inputValue();
  assert.notEqual(geology,geologyBefore);
  assert.equal(await $('ecology-summary').textContent(),ecologyBefore);
  await $('next').click();
  assert.equal(await $('step-title').textContent(),'Ecology');
  assert.equal(await $('enable').isChecked(),true);
  const oldEcology=await $('layout').inputValue();
  await $('reroll').click();
  const ecology=await $('layout').inputValue();
  assert.notEqual(ecology,oldEcology);
  await $('back').click();
  assert.equal(await $('layout').inputValue(),geology);
  await $('next').click();
  assert.equal(await $('layout').inputValue(),ecology);
  await $('next').click();
  await ready(page);
  await page.getByRole('button',{name:'Resources',exact:true}).click();
  if(!await page.locator('#studio-resource-panel').isVisible())await page.locator('#studio-resource-toggle').click();
  await page.locator('#resource-filters').getByRole('checkbox',{name:'Oak',exact:true}).check();
  await page.locator('#resource-progress').waitFor({state:'hidden'});
  await page.getByRole('button',{name:'Satellite',exact:true}).click();

  await again();
  assert.equal(await $('layout').inputValue(),geology);
  await $('reroll').click();
  await $('cancel').click();
  await again();
  assert.equal(await $('layout').inputValue(),geology);
  await $('next').click();
  assert.equal(await $('layout').inputValue(),ecology);
  await $('cancel').click();

  await page.locator('#projects-back').click();
  const project=page.locator('.project-card',{has:page.getByRole('heading',{name:fixture.info.mapName,exact:true})});
  await project.getByRole('button',{name:'Open',exact:true}).click();
  await ready(page);
  assert.equal(await wizard(page).count(),0,'Existing maps do not demand a new wizard pass');
  await again();
  assert.equal(await $('layout').inputValue(),geology);
  await $('next').click();
  assert.equal(await $('layout').inputValue(),ecology);
  await $('cancel').click();
  assert.deepEqual(errors,[]);
  console.log('PASS: Map Settings separates geology and ecology and preserves settings on reopening.');
 }finally{await page.close();}
}
