const { webkit } = require('playwright');
const fs = require('fs');
const readline = require('readline');
(async()=>{
global.browser=await webkit.connect('ws://[::1]:1760/');
global.context=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:2,colorScheme:'dark'});
global.page=await context.newPage();page.setDefaultTimeout(7000);
await page.addInitScript('window.__ORE_BRIDGE = 1768');
await page.addInitScript({path:process.cwd()+'/apps/desktop/scripts/mock/tauri.js'});
await page.addInitScript('Math.random = () => 0.1');
global.out=process.cwd()+'/codex-out/pdfreader';
global.day=1;
global.log=(s)=>fs.appendFileSync(out+'/log.md',`- Day ${day} | ${s}\n`);
global.snap=async(name)=>page.screenshot({path:out+'/'+name+'.png'});
global.show=async()=>console.log((await page.locator('body').innerText()).slice(0,12500));
global.timed=async(label,action,ready)=>{const t=performance.now();await action();if(ready)await ready();const ms=Math.round(performance.now()-t);log(label+' | '+ms+' ms');console.log(label,ms+' ms');return ms};
await page.clock.setSystemTime(new Date('2026-12-01T08:00:00-08:00'));
await page.goto('http://localhost:1767/');await page.waitForTimeout(1200);await show();
const rl=readline.createInterface({input:process.stdin,output:process.stdout,terminal:false});
let count=0;for await(const line of rl){if(++count>300||line==='EXIT'){await context.close();await browser.close();break;}try{await eval('(async()=>{'+line+'})()')}catch(e){console.log('ERROR',e.message)}console.log('READY')}
})();
