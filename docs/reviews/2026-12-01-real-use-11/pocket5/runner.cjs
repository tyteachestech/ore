const {webkit}=require('playwright');
const fs=require('fs'); const {performance}=require('node:perf_hooks');
const OUT=__dirname;
(async()=>{
 global.browser=await webkit.connect('ws://[::1]:1760/');
 global.context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true,colorScheme:'dark',timezoneId:'America/Los_Angeles'});
 global.page=await context.newPage(); page.setDefaultTimeout(7000);
 await page.addInitScript('window.__TAURI_INTERNALS__ ??= { convertFileSrc: (p) => "/library-file" + p, transformCallback: () => 0, invoke: () => Promise.reject(new Error("no Tauri here")) }');
 global.day=1;global.timings=[];
 global.snap=async()=>console.log(await page.locator('body').innerText());
 global.shot=async(name)=>{await page.screenshot({path:OUT+'/'+name+'.png'});};
 global.log=(s)=>fs.appendFileSync(OUT+'/log.md',`- Day ${day} · ${s}\n`);
 global.act=async(name,fn)=>{let t=performance.now();let r=await fn();let ms=Math.round(performance.now()-t);timings.push({day,name,ms});fs.appendFileSync(OUT+'/timings.jsonl',JSON.stringify({day,name,ms})+'\n');console.log(name,ms+'ms');return r;};
 global.tap=async(name)=>act(name,()=>page.getByRole('button',{name,exact:true}).tap());
 await page.clock.setSystemTime(new Date('2026-12-01T08:00:00-08:00')); await page.goto('http://localhost:1775/');
 await page.waitForTimeout(1500);await snap();
 const rl=require('readline').createInterface({input:process.stdin});for await(const line of rl){try{console.log(await eval('(async()=>{'+line+'})()'));}catch(e){console.log('ERROR',e.message)}}
})();
