import {chromium} from 'playwright';
import {checkMobilePinch} from './mobile-pinch-smoke.mjs';
import {checkProjectLibrary} from './project-library-smoke.mjs';
import {checkWorldInspector} from './world-inspector-smoke.mjs';
import {checkStudio} from './studio-smoke.mjs';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:780,height:493}});
 page.on('console',msg=>console.log('[browser]',msg.type(),msg.text()));
 page.on('pageerror',err=>console.error('[pageerror]',err));
 await page.goto('http://localhost:8080/tests/terrain-webgl.html',{waitUntil:'load',timeout:60000});
 // Real wall-clock timeout: image decoding and GPU commands must finish.
 await page.waitForFunction(()=>['pass','fail'].includes(document.documentElement.dataset.result),{},{timeout:240000,polling:250});
 const {state,message}=await page.evaluate(()=>({state:document.documentElement.dataset.result,message:document.getElementById('result').textContent}));
 console.log(message);
 const preview=await page.evaluate(()=>window.forestPreview||null);
 if(preview){const {writeFile,mkdir}=await import('node:fs/promises');await mkdir('test-results',{recursive:true});await writeFile('test-results/local-forest.jpg',Buffer.from(preview.split(',')[1],'base64'));console.log('FOREST_PREVIEW '+preview);}
 if(state!=='pass')throw Error(message);
 await checkMobilePinch(browser);
 await checkProjectLibrary(browser);
 await checkWorldInspector(browser);
 await checkStudio(browser);
}finally{await browser.close();}
