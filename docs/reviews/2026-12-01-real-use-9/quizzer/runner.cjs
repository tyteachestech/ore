const {webkit}=require('playwright');
const fs=require('fs');
const readline=require('readline');
const root=process.cwd(), out=root+'/codex-out/quizzer';
(async()=>{
 global.browser=await webkit.connect('ws://[::1]:1760/');
 global.ctx=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:2,colorScheme:'dark'});
 global.page=await ctx.newPage();
 await page.addInitScript('window.__ORE_BRIDGE = 1771');
 await page.addInitScript({path:root+'/apps/desktop/scripts/mock/tauri.js'});
 await page.addInitScript('Math.random = () => 0.1');
 await page.clock.setSystemTime(new Date('2026-12-01T08:00:00-08:00'));
 global.day=1;
 global.note=(msg)=>fs.appendFileSync(out+'/log.md',`- Day ${day} — ${msg}\n`);
 global.snap=async(name)=>{await page.screenshot({path:out+'/'+name+'.png'});return (await page.locator('body').innerText()).slice(-14000)};
 global.timed=async(label,act,ready)=>{let t=performance.now();await act();if(ready)await ready();let ms=Math.round(performance.now()-t);note(`${label}: ${ms} ms.`);return ms};
 global.check=async()=>({text:(await page.locator('body').innerText()).slice(-12000),focus:await page.evaluate(()=>document.activeElement?.outerHTML.slice(0,400)),pending:await page.evaluate(()=>window.__ORE_INFLIGHT)});
 page.on('pageerror',e=>note('Page error: '+e.message));
 await page.goto('http://localhost:1770/');
 console.log('READY',JSON.stringify(await check()));
 const rl=readline.createInterface({input:process.stdin});
 for await(const line of rl){try{let r=await eval('(async()=>{'+JSON.parse(line).code+'})()');console.log('RESULT',JSON.stringify(r??null));}catch(e){console.log('ERROR',String(e));}}
 await ctx.close();await browser.close();
})();
