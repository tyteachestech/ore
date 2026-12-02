const { webkit } = require('playwright');
const fs = require('node:fs');
const readline = require('node:readline');
const { performance } = require('node:perf_hooks');
const out = __dirname;
(async () => {
 const browser = await webkit.connect('ws://[::1]:1760/');
 const context = await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,colorScheme:'dark',deviceScaleFactor:2,timezoneId:'America/Los_Angeles'});
 const page = await context.newPage();
 page.setDefaultTimeout(5000);
 await page.addInitScript(() => { window.__TAURI_INTERNALS__ ??= {convertFileSrc:p=>'/library-file'+p,transformCallback:()=>0,invoke:()=>Promise.reject(new Error('no Tauri here'))}; Math.random=()=>0.1; });
 await page.clock.setSystemTime(new Date('2026-12-01T08:00:00-08:00'));
 let day=1;
 const log = (step, intent, result) => fs.appendFileSync(out+'/log.md',`- Day ${day} | ${step} | ${intent} | ${result}\n`);
 const timing = async(label,action,ready) => {const t=performance.now(); await action();if(ready)await ready();const ms=+(performance.now()-t).toFixed(1);fs.appendFileSync(out+'/timings.jsonl',JSON.stringify({day,label,ms})+'\n');return ms;};
 const shot = async(name) => page.screenshot({path:out+'/'+name+'.png'});
 const snap = async() => console.log(await page.locator('body').ariaSnapshot());
 const tap = async(name,exact=true) => timing('tap '+name,()=>page.getByRole('button',{name,exact}).tap());
 const touchHold = async(locator) => {const box=await locator.boundingBox(); await locator.dispatchEvent('touchstart',{touches:[{identifier:1,clientX:box.x+box.width/2,clientY:box.y+box.height/2}]});await new Promise(r=>setTimeout(r,650));await locator.dispatchEvent('touchend',{touches:[],changedTouches:[{identifier:1,clientX:box.x+box.width/2,clientY:box.y+box.height/2}]});};
 await page.goto('http://localhost:1766/');
 await page.getByRole('button',{name:'Start review',exact:true}).waitFor();
 await snap(); console.log('READY');
 const input=readline.createInterface({input:process.stdin,crlfDelay:Infinity}); let n=0;
 for await(const line of input){if(line==='EXIT'||++n>180)break;try{await eval('(async()=>{'+line+'})()');}catch(e){console.log('ERROR',e.message);}console.log('READY');}
 await context.close();await browser.close();
})().catch(e=>{console.error(e);process.exitCode=1;});
