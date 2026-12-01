const {webkit}=require('playwright');
const fs=require('fs');
const readline=require('readline');
const {performance}=require('perf_hooks');
(async()=>{
 global.browser=await webkit.connect('ws://[::1]:1760/');
 global.oldContext=browser.contexts().find(c=>c.pages().some(p=>p.url().startsWith('http://localhost:1770/'))); if(oldContext) await oldContext.close();
 global.context=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:2,colorScheme:'dark'});
 context.setDefaultTimeout(5000); global.page=await context.newPage();
 await page.addInitScript('window.__ORE_BRIDGE=1771');
 await page.addInitScript({path:process.cwd()+'/apps/desktop/scripts/mock/tauri.js'});
 await page.clock.setSystemTime(new Date('2026-12-01T08:00:00-08:00'));
 global.out='codex-out/notetaker/'; global.day=1;
 global.snap=async(p=page)=>console.log((await p.locator('body').innerText()).slice(0,10000));
 global.shot=async(name,p=page)=>await p.screenshot({path:out+name+'.png'});
 global.log=(s)=>fs.appendFileSync(out+'log.md',`- Day ${day} | ${s}\n`);
 global.time=async(label,fn)=>{const start=performance.now();await fn();const ms=Math.round(performance.now()-start);fs.appendFileSync(out+'timings.jsonl',JSON.stringify({day,label,ms})+'\n');console.log(label,ms+' ms');return ms};
 await time('Open Mac',async()=>{await page.goto('http://localhost:1770/');await page.getByRole('button',{name:'Start review',exact:true}).waitFor()});
 await snap();
 const rl=readline.createInterface({input:process.stdin});
 for await(const line of rl){try{if(line==='EXIT'){await context.close();await browser.close();break;}await eval('(async()=>{'+line+'})()');}catch(e){console.log('ERROR',e.message)}console.log('READY');}
})();
