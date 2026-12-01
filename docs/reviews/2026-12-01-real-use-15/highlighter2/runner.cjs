const { webkit } = require('playwright');
const fs = require('fs');
const readline = require('readline');
const path = require('path');
global.out = path.resolve('codex-out/highlighter2');
global.fs = fs;
global.day = 1;
global.log = s => fs.appendFileSync(out + '/log.md', s + '\n');
global.shot = async name => page.screenshot({path:out+'/'+name+'.png'});
global.snap = async () => console.log((await page.locator('body').innerText()).slice(0,11000));
global.measure = async (label, action, ready) => { const t=await page.evaluate(()=>performance.now()); await action(); if(ready) await ready(); const ms=Math.round(await page.evaluate(()=>performance.now())-t); log(`- Day ${day} · step 6 Read · ${label}: ${ms} ms.`); console.log(label,ms); return ms; };
(async()=>{
 global.browser=await webkit.connect('ws://[::1]:1760/');
 global.context=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:2,colorScheme:'dark',timezoneId:'America/Los_Angeles'});
 global.page=await context.newPage();
 await page.addInitScript('window.__ORE_BRIDGE = 1762');
 await page.addInitScript({path:path.resolve('apps/desktop/scripts/mock/tauri.js')});
 await page.addInitScript('Math.random = () => 0.1');
 await page.clock.setSystemTime(new Date('2026-12-01T08:00:00-08:00'));
 page.setDefaultTimeout(12000);
 await page.goto('http://localhost:1761/');
 console.log('READY');
 const rl=readline.createInterface({input:process.stdin,terminal:false});
 for await(const line of rl){try{await eval('(async()=>{'+line+'})()');}catch(e){console.log('ERROR',e.stack)} console.log('DONE');}
 await context.close(); await browser.close();
})();
