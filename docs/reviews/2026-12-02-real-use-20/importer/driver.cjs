const { webkit } = require('playwright');
const fs = require('fs');
(async()=>{
 const browser=await webkit.connect('ws://[::1]:1760/');
 const context=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:2});
 context.setDefaultTimeout(7000); const page=await context.newPage();
 await page.addInitScript('window.__ORE_BRIDGE=1765');
 await page.addInitScript({path:process.cwd()+'/apps/desktop/scripts/mock/tauri.js'});
 await page.clock.setSystemTime(new Date('2026-12-03T08:00:00-08:00'));
 await page.goto('http://localhost:1764/');
 const out='codex-out/importer/'; let day=1; let count=0;
 const log=s=>fs.appendFileSync(out+'log.md',`- Day ${day}: ${s}\n`);
 const shot=async n=>page.screenshot({path:out+n+'.png'});
 const snap=async()=>console.log((await page.locator('body').innerText()).slice(0,15000));
 const timed=async(label,action,ready)=>{const t=await page.evaluate(()=>performance.now());await action();if(ready)await ready();const ms=Math.round(await page.evaluate(()=>performance.now())-t);log(`${label}: ${ms} ms.`);console.log(label,ms);};
 console.log('READY');await snap();
 const rl=require('readline').createInterface({input:process.stdin,terminal:false});
 for await(const line of rl){ if(line==='CLOSE'||++count>180)break;try{await eval('(async()=>{'+line+'})()')}catch(e){console.log('ERROR',e.message)}console.log('READY'); }
 await context.close(); await browser.close();
})();
