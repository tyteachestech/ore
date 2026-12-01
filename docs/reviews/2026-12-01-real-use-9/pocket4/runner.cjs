const { webkit } = require('playwright');
const fs = require('fs');
const readline = require('readline');
(async()=>{
 global.browser = await webkit.connect('ws://[::1]:1760/');
 global.context = await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true,colorScheme:'dark'});
 global.page = await context.newPage();
 await page.addInitScript(`window.__TAURI_INTERNALS__ ??= { convertFileSrc: (p) => '/library-file'+p, transformCallback: () => 0, invoke: () => Promise.reject(new Error('no Tauri here')) }`);
 global.day=1; global.out='codex-out/pocket4/';
 global.log=(s)=>fs.appendFileSync(out+'log.md',`- Day ${day} | ${s}\n`);
 global.snap=async()=>console.log(await page.locator('body').innerText());
 global.shot=async(name)=>await page.screenshot({path:out+name+'.png'});
 global.tap=async(loc,wait)=>{let t=performance.now();await loc.tap();if(wait)await wait();let ms=Math.round(performance.now()-t);console.log('ACTION_MS',ms);fs.appendFileSync(out+'timings.jsonl',JSON.stringify({day,action:String(loc),ms})+'\n');return ms;};
 global.pause=async()=>{let p=await context.newPage();await p.goto('about:blank');await p.bringToFront();await page.waitForTimeout(350);await page.bringToFront();await p.close();};
 await page.clock.setSystemTime(new Date('2026-12-01T08:00:00-08:00'));
 await page.goto('http://localhost:1778/');await page.waitForTimeout(1000);await snap();
 const rl=readline.createInterface({input:process.stdin,terminal:false});
 for await(const line of rl){try{await eval('(async()=>{'+line+'})()');}catch(e){console.log('ERROR',e.message);}console.log('READY');}
})();
