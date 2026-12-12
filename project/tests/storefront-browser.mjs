import assert from 'node:assert/strict';
import { chromium, firefox, webkit } from 'playwright';
import { AxeBuilder } from '@axe-core/playwright';
import { spawn } from 'node:child_process';
import { readFile, mkdir, writeFile } from 'node:fs/promises';

const origin='http://127.0.0.1:4173';
const catalog=JSON.parse(await readFile('src/content/catalog.generated.json','utf8'));
const sold=JSON.parse(await readFile('src/content/sold.generated.json','utf8'));
const services=JSON.parse(await readFile('src/content/services.json','utf8'));
const server=spawn(process.execPath,['scripts/preview.mjs','--host','127.0.0.1','--port','4173'],{stdio:['ignore','inherit','inherit']});
const results=[];
await mkdir('qa-results',{recursive:true});
let passed=0,failed=0;
async function check(name,fn){
 try {await fn();passed++;results.push({name,status:'PASS'});console.log('PASS '+name);}
 catch(e){failed++;results.push({name,status:'FAIL',error:String(e)});console.error('FAIL '+name+': '+String(e));}
}
const wait=async(fn,label,ms=7000)=>{
 const deadline=Date.now()+ms;while(Date.now()<deadline){if(await fn())return;await new Promise(r=>setTimeout(r,100));}throw Error('Timed out: '+label);
};
const allPaths=['/','/products','/services','/about','/contact','/visit','/policies','/experience',...services.pages.map(s=>'/services/'+s.slug),...catalog.map(p=>'/products/'+p.id)];
const basicPaths=['/','/products','/services/repairs','/about','/visit','/experience',...(catalog[0]?['/products/'+catalog[0].id]:[])];
async function contextFor(browser,options={}){
 const ctx=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'no-preference',...options});
 // This QA never contacts real payment, identity, maps or social-media services.
 await ctx.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
 await ctx.addInitScript(()=>{
  window.__qaMetrics={lcp:0,cls:0};
  try{
   new PerformanceObserver(list=>{for(const e of list.getEntries())window.__qaMetrics.lcp=e.startTime;}).observe({type:'largest-contentful-paint',buffered:true});
   new PerformanceObserver(list=>{for(const e of list.getEntries())if(!e.hadRecentInput)window.__qaMetrics.cls+=e.value;}).observe({type:'layout-shift',buffered:true});
  }catch{}
 });
 return ctx;
}
async function load(page,path,hydrate=true,expected=200){
 const response=await page.goto(new URL(path,origin).href,{waitUntil:'domcontentloaded'});
 await page.locator('#brand-intro:not([hidden])').waitFor({state:'hidden',timeout:3000});
 assert.equal(response.status(),expected);
 await page.locator('main h1').first().waitFor({state:'visible'});
 if(hydrate&&await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches)===false){
  // Explicitly wait for client boot rather than clicking prerendered but inert markup.
  await page.locator('[data-agency-motion="on"]').waitFor({state:'attached'});
 }
}
async function noOverflow(page){
 const size=await page.evaluate(()=>({viewport:innerWidth,html:document.documentElement.scrollWidth,body:document.body.scrollWidth}));
 assert.ok(Math.max(size.html,size.body)<=size.viewport+1,JSON.stringify(size));
}
async function activeImages(page){
 // Check currently visible loaded images; lazy images are checked on their feature paths.
 const missing=await page.locator('img').evaluateAll(imgs=>imgs.filter(i=>i.complete&&i.naturalWidth===0&&i.getClientRects().length&&i.currentSrc.startsWith(location.origin)).map(i=>i.currentSrc));
 assert.deepEqual(missing,[]);
}
async function countSelected(page,n){
 await wait(async()=>await page.locator('#compare-pcs [role=status]').textContent().then(t=>t.includes(n+' of 3 selected')),'comparison count '+n);
}
let chromiumBrowser;
try{
 await wait(async()=>{try{return (await fetch(origin)).ok}catch{return false}},'static preview startup',15000);
 chromiumBrowser=await chromium.launch({headless:true});
 const ctx=await contextFor(chromiumBrowser);
 const page=await ctx.newPage();page.setDefaultTimeout(8000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/hydration|Minified React error|uncaught/i.test(m.text()))errors.push(m.text())});
 for(const path of allPaths) await check('HTTP and main heading '+path,async()=>{await load(page,path);assert.equal(await page.locator('main h1').count(),1);await activeImages(page);});
 await check('unknown route returns HTTP 404',async()=>{await load(page,'/qa-no-such-page',true,404);});
 for(const width of [320,375,390,430,768,1024,1440,1920]){
  await page.setViewportSize({width,height:900});
  for(const path of basicPaths)await check('Responsive '+width+'px '+path,async()=>{await load(page,path);await noOverflow(page);});
  if([320,390,1440].includes(width)){await load(page,'/');await page.screenshot({path:'qa-results/home-'+width+'.png',fullPage:true,animations:'disabled'});}
 }
 await check('Fullscreen startup logo reveal, reload and immediate dismissal',async()=>{
  const cx=await contextFor(chromiumBrowser,{viewport:{width:1440,height:900}});
  try{
   const p=await cx.newPage();
   await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
   const intro=p.locator('#brand-intro:not([hidden])');
   await intro.waitFor({state:'visible'});
   await wait(()=>intro.locator('.brand-logo').evaluate(i=>i.complete&&i.naturalWidth>0),'startup logo');
   const bounds=await intro.evaluate(el=>{const r=el.getBoundingClientRect(),logo=el.querySelector('.brand-logo').getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,vw:innerWidth,vh:innerHeight,logoVisible:logo.left>=0&&logo.right<=innerWidth&&logo.top>=0&&logo.bottom<=innerHeight};});
   assert.ok(bounds.x===0&&bounds.y===0&&bounds.w===bounds.vw&&bounds.h===bounds.vh&&bounds.logoVisible,JSON.stringify(bounds));
   assert.equal((await intro.innerText()).trim(),'');
   await p.waitForTimeout(230);await p.screenshot({path:'qa-results/brand-startup-desktop.png',animations:'allow'});
   await intro.waitFor({state:'hidden',timeout:2200});await p.locator('.machine-primary').waitFor();
   await p.screenshot({path:'qa-results/brand-home-desktop.png',animations:'disabled'});
   await p.reload({waitUntil:'domcontentloaded'});await intro.waitFor({state:'visible'});
   await p.keyboard.press('Escape');await intro.waitFor({state:'hidden',timeout:1000});
   await p.setViewportSize({width:390,height:844});
   await p.reload({waitUntil:'domcontentloaded'});await intro.waitFor({state:'visible'});
   await wait(()=>intro.locator('.brand-logo').evaluate(i=>i.complete&&i.naturalWidth>0),'mobile startup logo');
   assert.ok(await intro.locator('.brand-logo').evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight;}));
   await p.waitForTimeout(230);await p.screenshot({path:'qa-results/brand-startup-mobile.png',animations:'allow'});
   await intro.waitFor({state:'hidden',timeout:2200});await noOverflow(p);
   await p.screenshot({path:'qa-results/brand-home-mobile.png',animations:'disabled'});
   await p.reload({waitUntil:'domcontentloaded'});await intro.waitFor({state:'visible'});
   await p.mouse.click(30,100);await intro.waitFor({state:'hidden',timeout:1000});
   await p.reload({waitUntil:'domcontentloaded'});await intro.waitFor({state:'visible'});
   await p.mouse.wheel(0,140);await intro.waitFor({state:'hidden',timeout:1000});
  }finally{await cx.close();}
 });
 await check('Homepage normal scroll and instant navigation do not replay intro',async()=>{
  await page.setViewportSize({width:390,height:844});await load(page,'/');
  assert.equal(await page.locator('.home-machine-stage').evaluate(el=>getComputedStyle(el).position),'relative');
  assert.equal(await page.locator('.machine-status,[data-machine-progress]').count(),0);
  assert.equal(await page.locator('main h1').innerText(),'Play before you pay.');
  await page.locator('.machine-showroom-photo img').scrollIntoViewIfNeeded();
  await wait(()=>page.locator('.machine-showroom-photo img').evaluate(i=>i.complete&&i.naturalWidth>0),'showroom photo loaded');
  await noOverflow(page);await page.evaluate(()=>scrollTo(0,0));
  await page.locator('.machine-primary').click();await page.waitForURL('**/products');
  assert.equal(await page.locator('#brand-intro,.route-brand-art').count(),0);
  await page.goBack();await page.locator('.machine-primary').waitFor();
  assert.equal(await page.locator('#brand-intro,.route-brand-art').count(),0);
 });
 await check('Delayed route uses branded fallback only while genuinely pending',async()=>{
  const cx=await contextFor(chromiumBrowser,{viewport:{width:390,height:844}});
  try {
   const p=await cx.newPage();await load(p,'/');
   await p.route(/\/assets\/ExperiencePage-[^/]+\.js$/,async route=>{await new Promise(resolve=>setTimeout(resolve,1000));await route.continue();});
   await p.locator('.machine-quick-links a[href="/experience"]').click();
   await p.locator('.route-brand-art').waitFor({state:'visible',timeout:3000});
   await p.screenshot({path:'qa-results/brand-real-route-loading.png',animations:'allow'});
   await p.locator('.route-brand-loading').waitFor({state:'hidden',timeout:4000});
   await p.locator('#exploded-view').waitFor();
   assert.equal(await p.locator('#brand-intro,.route-brand-art').count(),0);
   await p.goBack();await p.locator('.machine-primary').waitFor();
   await p.locator('.machine-quick-links a[href="/experience"]').click();
   await p.locator('#exploded-view').waitFor();
   assert.equal(await p.locator('.route-brand-art').count(),0);
  }finally{await cx.close();}
 });
 await check('Failed lazy route offers a recovery path instead of an endless loader',async()=>{
  const cx=await contextFor(chromiumBrowser);
  try{
   const p=await cx.newPage();await load(p,'/');
   await p.route(/\/assets\/ExperiencePage-[^/]+\.js$/,route=>route.abort('failed'));
   await p.locator('.machine-quick-links a[href="/experience"]').click();
   await p.getByRole('heading',{name:'This page couldn’t open.'}).waitFor({timeout:6000});
   await p.getByRole('button',{name:'Reload page'}).waitFor();
   assert.equal(await p.locator('.route-brand-loading').count(),0);
   await p.locator('.route-load-error').getByRole('link',{name:'Shop PCs'}).click();await p.waitForURL('**/products');
  }finally{await cx.close();}
 });
 await check('Homepage keyboard shopping and repair navigation',async()=>{
  await page.setViewportSize({width:390,height:844});await load(page,'/');
  await page.locator('#main-content').focus();await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute('href')),'/products');
  await page.keyboard.press('Enter');await page.waitForURL('**/products');
  await load(page,'/');await page.locator('.machine-secondary').focus();await page.keyboard.press('Enter');await page.waitForURL('**/services');
 });
 await check('Mobile simulated slow network and CPU: actual logo and functional links',async()=>{
  const slow=await contextFor(chromiumBrowser,{viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
  try{
   const sp=await slow.newPage();sp.setDefaultTimeout(20000);
   const cdp=await slow.newCDPSession(sp);
   await cdp.send('Network.enable');
   await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:120,downloadThroughput:312500,uploadThroughput:93750,connectionType:'cellular4g'});
   await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
   await load(sp,'/');
   await wait(()=>sp.locator('.home-logo-image').evaluate(i=>i.complete&&i.naturalWidth>0),'throttled logo',20000);
   await sp.locator('.machine-primary').waitFor({state:'visible'});await noOverflow(sp);
   await sp.waitForLoadState('load');
   await sp.waitForTimeout(500);
   console.log('MACHINE THROTTLED LAB '+JSON.stringify(await sp.evaluate(()=>({...window.__qaMetrics,navigationMs:Math.round(performance.getEntriesByType('navigation')[0].duration)}))));
   await sp.evaluate(()=>scrollTo(0,55));
   assert.equal(await sp.locator('#brand-intro').count(),0);await noOverflow(sp);
   await sp.screenshot({path:'qa-results/machine-throttled-mobile.png',animations:'disabled'});
  }finally{await slow.close();}
 });
 await check('Visit photographs use upright assets at both widths',async()=>{
  for(const width of [390,1440]){
   await page.setViewportSize({width,height:900});await load(page,'/visit');
   const mainPhoto=page.locator('.discovery-visit-photo');
   await wait(()=>mainPhoto.evaluate(i=>i.complete&&i.naturalWidth>0),'upright visit photo loaded');
   assert.match(await mainPhoto.evaluate(i=>i.currentSrc),/hero-storefront-dusk-/);
   assert.ok(await mainPhoto.evaluate(i=>i.naturalHeight>i.naturalWidth));
   await page.getByRole('button',{name:'At the storefront'}).click();
   const scene=page.locator('#infinite-zoom img');await scene.scrollIntoViewIfNeeded();
   await wait(()=>scene.evaluate(i=>i.complete&&i.naturalWidth>0),'upright scene loaded');
   assert.match(await scene.evaluate(i=>i.currentSrc),/hero-storefront-dusk-/);
   assert.ok(await scene.evaluate(i=>i.naturalHeight>i.naturalWidth));
   await scene.screenshot({path:'qa-results/visit-upright-'+width+'.png'});
   await noOverflow(page);
  }
 });
 await page.setViewportSize({width:390,height:844});
 await check('Touch-size menu and keyboard dismiss',async()=>{await load(page,'/');const menu=page.getByRole('button',{name:'Open navigation'});await menu.click();await page.locator('#mobile-navigation').waitFor({state:'visible'});await page.keyboard.press('Escape');await page.locator('#mobile-navigation').waitFor({state:'hidden'});await menu.click();await page.locator('#mobile-navigation').getByRole('link',{name:'Shop PCs'}).click();await page.waitForURL('**/products');await noOverflow(page);});
 if(catalog.length)await check('Search, filter, comparison, quick view and Back',async()=>{
  await load(page,'/products');
  const toggles=page.locator('.compare-toggle');
  const n=Math.min(2,catalog.length);
  for(let i=0;i<n;i++)await toggles.nth(i).click();
  await countSelected(page,n);await noOverflow(page);
  const selectedUrl=page.url();assert.ok(new URL(selectedUrl).searchParams.getAll('compare').length===n);
  await page.screenshot({path:'qa-results/compare-mobile.png',fullPage:true,animations:'disabled'});
  await page.locator('.inventory-toolbar input[type=search]').fill('qa-never-a-real-product-5731');
  await page.getByText('No PCs match these filters.').waitFor();
  await countSelected(page,n);
  await page.getByRole('button',{name:'Show all current PCs'}).click();
  await countSelected(page,n);
  await page.getByRole('button',{name:/Quick view:/}).first().click();await page.getByRole('dialog').waitFor({state:'visible'});
  await page.keyboard.press('Escape');await page.getByRole('dialog').waitFor({state:'hidden'});
  await page.locator('.pc-card').first().getByRole('link',{name:'Explore this PC'}).click();
  await page.waitForURL('**/products/*');await page.goBack();await countSelected(page,n);
  await page.getByRole('button',{name:'Clear comparison'}).click();await countSelected(page,0);
  await load(page,'/products?budget=500');assert.equal(await page.locator('.inventory-sort select').first().inputValue(),'500');
  await load(page,selectedUrl);await countSelected(page,n);
 });
 if(sold.length)await check('Lazy archive and legacy modal link',async()=>{await load(page,'/products');await page.locator('#sold-pcs summary').click();await page.getByRole('searchbox',{name:'Search sold PCs'}).waitFor();assert.ok(await page.locator('.sold-card').count()>0);await page.getByRole('searchbox',{name:'Search sold PCs'}).fill('qa-never-a-real-archive-product');await page.getByText('No sold PCs match these filters.').waitFor();await page.getByRole('button',{name:'Show all sold PCs'}).click();await page.locator('.sold-card').first().waitFor();await noOverflow(page);await page.getByRole('button',{name:'Next',exact:true}).click();await page.getByText(/Page 2 of/).waitFor();await page.getByRole('button',{name:'Previous',exact:true}).click();await page.getByText(/Page 1 of/).waitFor();await page.screenshot({path:'qa-results/archive-mobile.png',fullPage:true,animations:'disabled'});await load(page,'/products?pc='+encodeURIComponent(sold[0].id));await page.getByRole('dialog').waitFor({state:'visible'});await page.getByRole('button',{name:'Close PC details'}).click();await page.getByRole('dialog').waitFor({state:'hidden'});});
 await check('Repair inquiry safely encodes text without sending',async()=>{await load(page,'/services/repairs');await page.locator('#repair-topic').selectOption({label:'No display'});await page.locator('#repair-model').fill('Test PC');await page.locator('#repair-details').fill('Screen black & #1? <test>');const href=await page.getByRole('link',{name:'Open email draft ↗'}).getAttribute('href');const u=new URL(href);assert.equal(u.protocol,'mailto:');assert.ok(u.searchParams.get('body').includes('Screen black & #1? <test>'));await page.locator('#repair-inquiry summary').click();assert.ok((await page.locator('#repair-inquiry pre').textContent()).includes('Test PC'));await noOverflow(page);});
 await check('Photo slider, particle opt-in and pause persistence',async()=>{await load(page,'/about');const range=page.getByRole('slider');await range.focus();await range.press('ArrowRight');assert.equal(await range.inputValue(),'51');await page.getByRole('button',{name:'Explore this photo in motion'}).click();await page.locator('#particle-portrait canvas').waitFor();await page.getByRole('button',{name:'Play point motion'}).waitFor();await page.getByRole('button',{name:'Pause decorative motion'}).click();await page.locator('[data-agency-motion="off"]').waitFor();await page.reload({waitUntil:'domcontentloaded'});await page.getByRole('button',{name:'Enable decorative motion'}).waitFor();await page.getByRole('button',{name:'Enable decorative motion'}).click();await page.locator('[data-agency-motion="on"]').waitFor();});
 await check('Showroom views and parts diagram',async()=>{await load(page,'/visit');await page.getByRole('button',{name:'A closer look at a build'}).click();assert.equal(await page.getByRole('button',{name:'A closer look at a build'}).getAttribute('aria-pressed'),'true');await page.getByRole('button',{name:'At the storefront'}).click();await page.locator('#infinite-zoom img').scrollIntoViewIfNeeded();await wait(()=>page.locator('#infinite-zoom img').evaluate(i=>i.complete&&i.naturalWidth>0),'showroom photo loaded');await load(page,'/experience');await page.getByRole('button',{name:'Separate the parts'}).click();await page.locator('.agency-parts-visual.is-expanded').waitFor();await noOverflow(page);});
 if(catalog[0]?.image)await check('Product photo inspect and restore',async()=>{await load(page,'/products/'+catalog[0].id);await page.getByRole('button',{name:'Inspect photo detail'}).click();await page.locator('.agency-inspect.is-inspecting').waitFor();await page.getByRole('button',{name:'Show whole photo'}).click();assert.equal(await page.locator('.agency-inspect.is-inspecting').count(),0);if(await page.getByRole('button',{name:'Discover pixel effect'}).count()){await page.getByRole('button',{name:'Discover pixel effect'}).click();await page.locator('.agency-inspect canvas').waitFor();await page.getByRole('button',{name:'Return to original photo'}).click();}await noOverflow(page);});
 for(const path of ['/','/products','/services/repairs','/about','/visit','/experience']){
  await check('Axe scan '+path,async()=>{await load(page,path);const report=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();const violations=report.violations.map(v=>({id:v.id,impact:v.impact,targets:v.nodes.map(n=>n.target)}));console.log('AXE '+path+' '+JSON.stringify(violations));await writeFile('qa-results/axe-'+(path==='/'?'home':path.slice(1).replaceAll('/','-'))+'.json',JSON.stringify(report,null,2));assert.equal(violations.length,0,JSON.stringify(violations));});
 }
 await page.setViewportSize({width:1440,height:900});
 for(const path of ['/','/products','/experience'])await check('Local lab timing '+path,async()=>{await load(page,path);await page.waitForLoadState('load');await page.waitForTimeout(500);const metrics=await page.evaluate(()=>({...(window.__qaMetrics||{}),navigationMs:Math.round(performance.getEntriesByType('navigation')[0].duration)}));console.log('LOCAL LAB '+path+' '+JSON.stringify(metrics));});
 await check('No uncaught JS/hydration errors',async()=>assert.deepEqual(errors,[]));
 await ctx.close();
 const reduced=await contextFor(chromiumBrowser,{reducedMotion:'reduce',viewport:{width:320,height:740},hasTouch:true,isMobile:true});
 const rp=await reduced.newPage();
 await check('Reduced motion and touch alternatives',async()=>{await load(rp,'/',false);await rp.getByText('Motion reduced by device').waitFor();assert.equal(await rp.locator('#brand-intro').count(),0);assert.equal(await rp.locator('.home-logo-sign').evaluate(el=>getComputedStyle(el).animationName),'none');await rp.evaluate(()=>scrollTo(0,180));assert.equal(await rp.locator('[data-machine-progress]').count(),0);await load(rp,'/about',false);await rp.getByText('Motion reduced by device').waitFor();assert.equal(await rp.getByRole('button',{name:'Explore this photo in motion'}).count(),0);await load(rp,'/experience',false);await rp.getByRole('button',{name:'Separate the parts'}).click();await rp.locator('.agency-parts-visual.is-expanded').waitFor();await noOverflow(rp);});
 await reduced.close();
 const nojs=await contextFor(chromiumBrowser,{javaScriptEnabled:false});const np=await nojs.newPage();
 for(const path of ['/','/products','/experience','/services/repairs'])await check('Readable without JS '+path,async()=>{await load(np,path,false);assert.ok((await np.locator('main').innerText()).length>100);assert.equal(await np.locator('#brand-intro:not([hidden])').count(),0);});
 await nojs.close();
 for(const [name,engine] of [['Firefox',firefox],['WebKit',webkit]]){
  let b;await check(name+' smoke',async()=>{b=await engine.launch({headless:true});const cx=await contextFor(b,{viewport:{width:390,height:844}});const p=await cx.newPage();await load(p,'/products');await noOverflow(p);if(catalog.length){await p.locator('.compare-toggle').first().click();await countSelected(p,1);}await load(p,'/experience');await p.getByRole('button',{name:'Separate the parts'}).click();await p.locator('.agency-parts-visual.is-expanded').waitFor();await cx.close();});await b?.close();
 }
}finally{await chromiumBrowser?.close();server.kill();await writeFile('qa-results/results.json',JSON.stringify({passed,failed,results},null,2));console.log('BROWSER SUMMARY '+JSON.stringify({passed,failed}));}
if(failed)process.exitCode=1;
