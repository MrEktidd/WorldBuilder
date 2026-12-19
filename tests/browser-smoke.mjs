import {checkMapLayers} from './map-layers-smoke.mjs';
import {chromium} from 'playwright';
import {checkMobilePinch} from './mobile-pinch-smoke.mjs';
import {checkProjectLibrary} from './project-library-smoke.mjs';
import {checkMapSettings} from './map-settings-smoke.mjs';
import {checkWorldInspector,inspectorFixture} from './world-inspector-smoke.mjs';
import {checkAtlasZoom,checkCellsGeoJSON,checkOfflineWorldData,checkWorldData} from './world-data-smoke.mjs';
import {checkStudio} from './studio-smoke.mjs';
import {checkCivilization} from './civilization-smoke.mjs';
import {checkSourceImport} from './source-import-smoke.mjs';
const baseUrl=process.env.WORLDBUILDER_TEST_URL??'http://localhost:8080';
const executablePath=process.env.WORLDBUILDER_CHROMIUM;
const browser=await chromium.launch({...(executablePath?{executablePath}:{channel:'chrome'}),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:780,height:493}});
 page.on('console',msg=>console.log('[browser]',msg.type(),msg.text()));
 page.on('pageerror',err=>console.error('[pageerror]',err));
 // Preview hosts require the same session on every material request.
 await page.context().addCookies([{name:'terrainTest',value:'active',url:baseUrl}]);
 await page.route('**/assets/materials/**',async route=>{
  const cookie=await route.request().headerValue('cookie');
  if(cookie?.includes('terrainTest=active'))await route.continue();
  else await route.fulfill({status:401});
 });
 await page.goto(baseUrl+'/tests/terrain-webgl.html',{waitUntil:'load',timeout:60000});
 // Real wall-clock timeout: image decoding and GPU commands must finish.
 await page.waitForFunction(()=>['pass','fail'].includes(document.documentElement.dataset.result),{},{timeout:240000,polling:250});
 const {state,message}=await page.evaluate(()=>({state:document.documentElement.dataset.result,message:document.getElementById('result').textContent}));
 console.log(message);
 const preview=await page.evaluate(()=>window.forestPreview||null);
 if(preview){const {writeFile,mkdir}=await import('node:fs/promises');await mkdir('test-results',{recursive:true});await writeFile('test-results/local-forest.jpg',Buffer.from(preview.split(',')[1],'base64'));console.log('Forest preview saved');}
 if(state!=='pass')throw Error(message);
 await checkMobilePinch(browser,baseUrl);
 await checkProjectLibrary(browser,baseUrl);
 await checkMapSettings(browser,baseUrl,inspectorFixture);
 await checkWorldInspector(browser,baseUrl);
 await checkStudio(browser,baseUrl);
 await checkAtlasZoom(browser,baseUrl);
 await checkWorldData(browser,baseUrl);
 await checkCellsGeoJSON(browser,baseUrl);
 await checkSourceImport(browser,baseUrl);
 await checkMapLayers(browser,baseUrl);
 await checkCivilization(browser,baseUrl);
 await checkOfflineWorldData(browser,process.env.WORLDBUILDER_OFFLINE_TEST_URL??baseUrl);
}finally{await browser.close();}
