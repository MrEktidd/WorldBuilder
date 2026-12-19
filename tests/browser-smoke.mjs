import {checkUsageStats} from './usage-stats-smoke.mjs';
import {checkWorldCreation} from './world-creation-smoke.mjs';
import {checkMapLayers} from './map-layers-smoke.mjs';
import {checkMobilePinch} from './mobile-pinch-smoke.mjs';
import {checkProjectLibrary} from './project-library-smoke.mjs';
import {checkMapSettings} from './map-settings-smoke.mjs';
import {checkWorldFitRoundtrip} from './world-fit-roundtrip-smoke.mjs';
import {checkMapSettingsPreview} from './map-settings-preview-smoke.mjs';
import {checkArticlePanes} from './article-panes-smoke.mjs';
import {checkResourceGroups} from './resource-group-smoke.mjs';
import {checkWorkspaceControls} from './workspace-controls-smoke.mjs';
import {checkWorldInspector,inspectorFixture} from './world-inspector-smoke.mjs';
import {checkAtlasZoom,checkCellsGeoJSON,checkOfflineWorldData,checkWorldData} from './world-data-smoke.mjs';
import {checkStudio} from './studio-smoke.mjs';
import {checkCivilization} from './civilization-smoke.mjs';
import {checkSourceImport} from './source-import-smoke.mjs';
const baseUrl=process.env.WORLDBUILDER_TEST_URL??'http://localhost:8080';
const executablePath=process.env.WORLDBUILDER_CHROMIUM;
async function checkRendering(browser){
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
 await page.close();
}

const groups=new Map([
 ['rendering',async browser=>{
  await checkRendering(browser);
  await checkMobilePinch(browser,baseUrl);
 }],
 ['projects',async browser=>{
  await checkProjectLibrary(browser,baseUrl);
  await checkMapSettings(browser,baseUrl,inspectorFixture);
  await checkWorldCreation(browser,baseUrl,inspectorFixture);
  await checkUsageStats(browser,baseUrl,inspectorFixture);
 }],
 ['inspector',browser=>checkWorldInspector(browser,baseUrl)],
 ['studio',browser=>checkStudio(browser,baseUrl)],
 ['workspace',async browser=>{
  await checkMapSettingsPreview(browser,baseUrl,inspectorFixture);
  await checkWorldFitRoundtrip(browser,baseUrl,inspectorFixture);
  await checkWorkspaceControls(browser,baseUrl,inspectorFixture);
  await checkResourceGroups(browser,baseUrl);
  await checkArticlePanes(browser,baseUrl);
 }],
 ['world-data',browser=>checkWorldData(browser,baseUrl)],
 ['imports',async browser=>{
  await checkAtlasZoom(browser,baseUrl);
  await checkCellsGeoJSON(browser,baseUrl);
  await checkSourceImport(browser,baseUrl);
  await checkMapLayers(browser,baseUrl);
 }],
 ['civilization',async browser=>{
  await checkCivilization(browser,baseUrl);
  await checkOfflineWorldData(browser,process.env.WORLDBUILDER_OFFLINE_TEST_URL??baseUrl);
 }]
]);

const requested=process.argv.slice(2);
if(requested.length===1&&requested[0]==='--list'){
 console.log([...groups.keys()].join('\n'));
}else{
 const names=requested.length?requested:[...groups.keys()];
 const unknown=names.find(name=>!groups.has(name));
 if(unknown)throw Error('Unknown browser group "'+unknown+'". Use --list to see available groups.');
 const {chromium}=await import('playwright');
 // Start a clean browser per group, the same way CI runs each group.
 for(const name of names){
  const start=performance.now();
  console.log('[browser group] '+name+' started');
  const browser=await chromium.launch({...(executablePath?{executablePath}:{channel:'chrome'}),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
   await groups.get(name)(browser);
   console.log('[browser group] '+name+' passed in '+((performance.now()-start)/1000).toFixed(1)+'s');
  }finally{await browser.close();}
 }
}
