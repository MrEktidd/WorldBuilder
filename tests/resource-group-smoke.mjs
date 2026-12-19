import assert from 'node:assert/strict';
import {importFreshWorld} from './map-settings-smoke.mjs';
import {inspectorFixture} from './world-inspector-smoke.mjs';

export async function checkResourceGroups(browser,baseUrl){
 const page=await browser.newPage({viewport:{width:1280,height:850},reducedMotion:'reduce',serviceWorkers:'block'});
 page.setDefaultTimeout(30000);
 const $=id=>page.locator('#'+id);
 const group=name=>$('resource-filters').locator('[data-resource-group="'+name+'"]');
 const bulk=name=>group(name).getByRole('checkbox',{name:'Show all '+name+' resources',exact:true});
 const states=name=>group(name).getByRole('checkbox').evaluateAll(inputs=>
  inputs.filter(input=>!input.getAttribute('aria-label')?.startsWith('Show all ')).map(input=>input.checked));
 const idle=()=>$('resource-progress').waitFor({state:'hidden',timeout:60000});
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.addInitScript(()=>{
  window.resourcePosts=[];
  const send=Worker.prototype.postMessage;
  Worker.prototype.postMessage=function(message,...transfer){
   if(message?.generation&&typeof message.id==='string'&&message.sequence===undefined)
    window.resourcePosts.push(message.id);
   return send.call(this,message,...transfer);
  };
 });
 try{
  await page.goto(baseUrl);
  await page.locator('#project-library[aria-busy=false]').waitFor();
  await importFreshWorld(page,{name:'resource-groups.json',mimeType:'application/json',
   buffer:Buffer.from(JSON.stringify(inspectorFixture))},{ecology:true});
  await page.waitForFunction(()=>!document.getElementById('projects-back').disabled&&
   document.getElementById('status').textContent==='Atlas ready');
  await page.getByRole('button',{name:'Resources',exact:true}).click();
  if(!await $('studio-resource-panel').isVisible())await $('studio-resource-toggle').click();
  const metals=group('Metals'), gems=group('Gemstones'), fuels=group('Fuels');
  const imported=$('resource-imported-filters').getByRole('checkbox',{name:'Moonstone'});
  await $("resource-imported").locator("summary").click();
  await imported.check();
  await idle();

  // All, individual toggle, All again, None: only the target group changes.
  await bulk('Fuels').check();
  assert.ok((await states('Fuels')).every(Boolean));
  assert.equal(await metals.getByRole('checkbox',{name:'Copper',exact:true}).isChecked(),true);
  await fuels.getByRole('checkbox',{name:'Natural gas',exact:true}).uncheck();
  assert.equal((await states('Fuels')).filter(Boolean).length,2);
  assert.equal(await bulk('Fuels').evaluate(input=>input.indeterminate),true);
  await bulk('Fuels').focus();
  await page.keyboard.press('Space');
  assert.ok((await states('Fuels')).every(Boolean));
  await bulk('Fuels').uncheck();
  assert.ok((await states('Fuels')).every(checked=>!checked));
  assert.equal(await imported.isChecked(),true);
  await idle();

  const collapse=fuels.getByRole('button',{name:'Fuels',exact:true});
  await collapse.click();
  assert.equal(await collapse.getAttribute('aria-expanded'),'false');
  assert.equal(await fuels.getByRole('checkbox',{name:'Natural gas',exact:true}).count(),0);
  await collapse.click();
  assert.equal(await collapse.getAttribute('aria-expanded'),'true');
  assert.ok((await states('Fuels')).every(checked=>!checked));

  // One user cycle can cancel a large group before any worker reply: don't
  // enqueue the category blindly. A later selection must still get serviced.
  const switchMetals=await bulk('Metals').elementHandle();
  const diamonds=await gems.getByRole('checkbox',{name:'Diamonds',exact:true}).elementHandle();
  assert.ok(switchMetals&&diamonds);
  await page.evaluate(([toggle,next])=>{
   window.resourcePosts.length=0;
   toggle.click();
   toggle.click();
   next.click();
  },[switchMetals,diamonds]);
  await idle();
  assert.ok((await states('Metals')).every(checked=>!checked));
  assert.equal(await gems.getByRole('checkbox',{name:'Diamonds',exact:true}).isChecked(),true);
  const posted=await page.evaluate(()=>window.resourcePosts);
  assert.ok(posted.includes('diamonds'), 'the follow-up request was not stranded');
  assert.ok(posted.filter(id=>id!=='diamonds').length<=1, 'cancelled selections left a full group in the worker queue');
  assert.equal(await imported.isChecked(),true);

  for(const [section,name] of [[gems,'Diamonds'],[fuels,'Natural gas']]){
   const geometry=await section.getByRole('checkbox',{name,exact:true}).evaluate(control=>{
    const label=control.closest('label');
    const text=label.querySelector('span:last-child');
    const range=document.createRange();range.selectNodeContents(text);
    return {lineRects:range.getClientRects().length,width:text.clientWidth,rowWidth:label.parentElement.clientWidth,
     contentWidth:label.parentElement.scrollWidth};
   });
   assert.equal(geometry.lineRects,1,name+' should fit on one line');
   assert.ok(geometry.width>0&&geometry.contentWidth<=geometry.rowWidth+1,name+' row should not overflow');
  }

  // Clearing a different group must not interrupt a selected brush.
  const paint=gems.getByRole('button',{name:'Paint Diamonds',exact:true});
  await paint.click();
  if(!await $('studio-resource-panel').isVisible())await $('studio-resource-toggle').click();
  assert.equal(await paint.getAttribute('aria-pressed'),'true');
  await bulk('Fuels').check();
  await bulk('Fuels').uncheck();
  assert.equal(await paint.getAttribute('aria-pressed'),'true');
  await bulk('Gemstones').check();
  await bulk('Gemstones').uncheck();
  assert.equal(await paint.getAttribute('aria-pressed'),'false');
  await $('resource-clear').click();
  const trees=group('Trees');
  await bulk('Trees').check();
  assert.equal((await states('Trees')).filter(Boolean).length,10);
  const colors=await trees.locator('.resource-dot').evaluateAll(dots=>dots.map(dot=>dot.style.backgroundColor));
  assert.equal(new Set(colors).size,10,'the visible key has one unique color per tree');
  const strongest=page.getByRole('button',{name:'Strongest layer',exact:true});
  const blend=page.getByRole('button',{name:'Blend layers',exact:true});
  assert.equal(await strongest.getAttribute('aria-pressed'),'true');
  await blend.click();
  assert.equal(await blend.getAttribute('aria-pressed'),'true');
  await strongest.click();
  assert.equal(await strongest.getAttribute('aria-pressed'),'true');
  assert.equal((await states('Trees')).filter(Boolean).length,10,'changing display mode does not alter layer selections');
  await idle();
  assert.deepEqual(errors,[]);
  console.log('PASS: resource group controls, layout, queue cancellation and brush scope.');
 }finally{await page.close();}
}
