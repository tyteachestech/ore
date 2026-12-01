const {webkit}=require('playwright');
const fs=require('node:fs');
const readline=require('node:readline');
const path=require('node:path');
(async()=>{
 const browser=await webkit.connect('ws://[::1]:1760/');
 const context=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:2,timezoneId:'America/Los_Angeles'});
 let page=await context.newPage(), second, phone;
 await page.addInitScript('window.__ORE_BRIDGE = 1765');
 await page.addInitScript({path:path.resolve('apps/desktop/scripts/mock/tauri.js')});
 await page.clock.setSystemTime(new Date('2026-12-01T08:00:00-08:00'));
 await page.goto('http://localhost:1764/');
 const out='codex-out/maker/';
 let day=1;
 const waits=[];
 const log=(step,msg)=>fs.appendFileSync(out+'log.md',`- Day ${day} | ${step} | ${msg}\n`);
 const snap=async(p=page)=>console.log((await p.locator('body').innerText()).slice(0,12000));
 const shot=async(name,p=page)=>p.screenshot({path:out+name+'.png'});
 const timed=async(name,action,ready)=>{const t=performance.now();await action();if(ready)await ready();const ms=Math.round(performance.now()-t);waits.push({day,name,ms});fs.writeFileSync(out+'timings.json',JSON.stringify(waits,null,2)); console.log(name,ms+'ms');return ms};
 fs.writeFileSync(out+'log.md','# Maker friction log\n\nFour forward-only visits: December 1–4, 2026. Actual browser actions; artificial delays are labeled.\n');
 console.log('READY');await snap();
 const rl=readline.createInterface({input:process.stdin,terminal:false});
 for await (const line of rl){try {const v=await eval('(async()=>{'+line+'})()');if(v!==undefined)console.log(v)}catch(e){console.log('ERROR',e.stack)}console.log('READY');}
 await context.close();await browser.close();
})();
