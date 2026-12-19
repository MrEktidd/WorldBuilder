import assert from 'node:assert/strict';
import {importFreshWorld} from './map-settings-smoke.mjs';
import {inspectorFixture} from './world-inspector-smoke.mjs';

export async function checkArticlePanes(browser,baseUrl='http://localhost:8080'){
 const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 const locate=id=>page.locator('#'+id);
 const dialog=locate('studio-dialog');
 const primary=locate('studio-article');
 const secondary=locate('secondary-studio-article');
 const title=pane=>pane.getByRole('textbox',{name:'Article title'});
 const body=pane=>pane.getByRole('textbox',{name:'Text',exact:true});
 const ready=()=>page.waitForFunction(()=>!document.getElementById('atlas-app').hidden&&
  document.getElementById('status').textContent==='Atlas ready'&&
  !document.getElementById('projects-back').disabled);
 async function create(name){
  const canvas=await locate('globe').boundingBox();
  await page.mouse.click(canvas.x+canvas.width*.48,canvas.y+canvas.height*.54,{button:'right'});
  await page.getByRole('menuitem',{name:'Articles',exact:true}).click();
  await page.getByRole('menuitem',{name:'New linked article',exact:true}).click();
  await dialog.getByRole('textbox',{name:'Title',exact:true}).fill(name);
  await dialog.getByRole('button',{name:'Create article',exact:true}).click();
 }
 try{
  await page.goto(baseUrl);
  await page.locator('#project-library[aria-busy=false]').waitFor();
  await importFreshWorld(page,{name:'article-panes.json',mimeType:'application/json',
   buffer:Buffer.from(JSON.stringify(inspectorFixture))});
  await ready();
  await create('Harbour notes');
  await body(primary).fill('Early harbour text.');
  await create('Inland notes');
  await body(primary).fill('Old inland text.');
  await primary.getByRole('button',{name:'Open beside…',exact:true}).click();
  await dialog.getByRole('button',{name:'Harbour notes Article',exact:true}).click();
  await secondary.waitFor();
  assert.equal(await title(primary).inputValue(),'Inland notes');
  assert.equal(await title(secondary).inputValue(),'Harbour notes');
  // Both panes must really lay out in different screen space.
  const [a,b]=await Promise.all([primary.boundingBox(),secondary.boundingBox()]);
  assert.ok(a&&b&&(a.x+a.width<=b.x+1||b.x+b.width<=a.x+1),'article panes must not overlap on desktop');
  const bar=page.locator('#studio-mapbar');
  const barX=(await bar.boundingBox()).x;
  await page.getByRole('button',{name:'Fill workspace (left article)',exact:true}).click();
  await page.waitForFunction(()=>document.getElementById('atlas-app').dataset.paneFocus==='left');
  const expanded=await secondary.boundingBox();
  assert.ok(expanded.width>b.width&&Math.abs(expanded.x+expanded.width-1440)<=1);
  assert.ok(Math.abs((await bar.boundingBox()).x-barX)<1,'map toolbar stays put even at full width');
  await page.getByRole('button',{name:'Restore split (left article)',exact:true}).click();
  assert.ok(Math.abs((await secondary.boundingBox()).width-b.width)<=1,'restore the existing split');
  await body(primary).fill('Edited inland report.');
  await body(secondary).fill('Edited harbour report.');
  await primary.getByRole('button',{name:'Undo article edit'}).click();
  assert.equal(await body(primary).textContent(),'Old inland text.');
  assert.equal(await body(secondary).textContent(),'Edited harbour report.');
  await primary.getByRole('button',{name:'Redo article edit'}).click();
  assert.equal(await body(primary).textContent(),'Edited inland report.');
  assert.equal(await body(secondary).textContent(),'Edited harbour report.');
  await primary.getByRole('button',{name:'Harbour notes',exact:true}).click();
  assert.equal(await title(primary).inputValue(),'Inland notes');
  assert.equal(await title(secondary).evaluate(element=>element===document.activeElement),true);
  await locate('project-save').click();
  await locate('project-save-state').getByText('All changes saved locally',{exact:true}).waitFor();
  await locate('projects-back').click();
  await locate('world-list').getByRole('button',{name:'Open',exact:true}).first().click();
  await ready();
  await secondary.waitFor();
  assert.equal(await title(primary).inputValue(),'Inland notes');
  assert.equal(await title(secondary).inputValue(),'Harbour notes');
  assert.equal(await body(primary).textContent(),'Edited inland report.');
  assert.equal(await body(secondary).textContent(),'Edited harbour report.');
  await page.locator('[data-workspace=settings]').click();
  assert.equal(await secondary.isVisible(),false);
  assert.equal(await page.getByLabel('Highlight colour').isVisible(),true);
  await page.getByRole('button',{name:'Resume Harbour notes',exact:true}).click();
  assert.equal(await body(secondary).textContent(),'Edited harbour report.');
  assert.deepEqual(errors,[]);
  if(process.env.WORLDBUILDER_PANES_SCREENSHOT)
   await page.screenshot({path:process.env.WORLDBUILDER_PANES_SCREENSHOT});
  console.log('PASS: two editable article panes, independent undo/redo, duplicate focus, and reopening both.');
 }finally{await page.close();}
}
