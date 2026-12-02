const {webkit}=require('playwright');
const fs=require('fs'); const readline=require('readline');
(async()=>{
 global.browser=await webkit.connect('ws://[::1]:1760/');
 global.context=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:2,colorScheme:'dark',timezoneId:'America/Los_Angeles'});
 global.page=await context.newPage(); page.setDefaultTimeout(8000); page.setDefaultNavigationTimeout(15000); process.on('SIGINT',async()=>{await context.close();await browser.close();process.exit(0)});
 await page.addInitScript('window.__ORE_BRIDGE = 1762');
 await page.addInitScript({path:process.cwd()+'/apps/desktop/scripts/mock/tauri.js'});
 await page.addInitScript('Math.random=()=>0.1');
 await page.clock.setSystemTime(new Date('2026-12-01T08:00:00-08:00'));
 global.day=1;global.out='codex-out/reader3/';
 global.log=(msg)=>{fs.appendFileSync(out+'log.md',`- Day ${day}: ${msg}\n`);console.log(msg)};
 global.snap=async()=>console.log((await page.locator('body').innerText()).slice(0,10000));
 global.shot=async(name)=>page.screenshot({path:out+name+'.png'});
 global.measure=async(name,action,ready)=>{let t=await page.evaluate(()=>performance.now());await action(); if(ready)await ready();let ms=Math.round(await page.evaluate(()=>performance.now())-t);fs.appendFileSync(out+'timings.jsonl',JSON.stringify({day,name,ms})+'\n');console.log(name,ms+'ms');return ms};
 await page.goto('http://localhost:1761/'); await page.getByRole('button',{name:'Start review',exact:true}).waitFor({timeout:20000}).catch(()=>{});await snap();
 for await (const line of readline.createInterface({input:process.stdin,terminal:false})){try {await new (Object.getPrototypeOf(async function(){}).constructor)(line)();console.log('READY')}catch(e){console.log('ERROR',e.message)}}
})().catch(e=>console.error(e));
