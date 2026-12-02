const {webkit}=require('playwright');
const fs=require('fs');
const readline=require('readline');
const path=require('path');
const out=path.resolve('codex-out/importer3');
const fixtures=path.resolve('packages/core/test/fixtures/intake/files');
let browser,context,page,phone,day=1;
const log=(s)=>fs.appendFileSync(out+'/log.md',`- Day ${day}: ${s}\n`);
const snap=async(p=page)=>console.log((await p.locator('body').innerText()).slice(0,14000));
const shot=async(name,p=page)=>await p.screenshot({path:out+'/'+name+'.png',fullPage:false});
const timed=async(label,action,ready)=>{let t=performance.now();await action();if(ready)await ready();let ms=Math.round(performance.now()-t);log(`${label}: ${ms} ms.`);console.log(label,ms);return ms;};
(async()=>{
 browser=await webkit.connect('ws://[::1]:1760/');
 context=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:2,colorScheme:'dark',timezoneId:'America/Los_Angeles'});
 page=await context.newPage();page.setDefaultTimeout(12000);
 await page.addInitScript('window.__ORE_BRIDGE=1762');
 await page.addInitScript({path:path.resolve('apps/desktop/scripts/mock/tauri.js')});
 await page.clock.setSystemTime(new Date('2026-12-01T08:00:00-08:00'));
 await page.goto('http://localhost:1761/');
 await snap();
 const rl=readline.createInterface({input:process.stdin,terminal:false});
 for await(const line of rl){try{await eval('(async()=>{'+line+'})()');console.log('READY');}catch(e){console.log('ERROR',e.message)}}
 await context.close();await browser.close();
})();
