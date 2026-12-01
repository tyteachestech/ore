const {webkit}=require('playwright');
const fs=require('node:fs');
const readline=require('node:readline');
Object.assign(globalThis,{fs,root:process.cwd(),out:process.cwd()+'/codex-out/diagrammer',day:1});
globalThis.log=(s)=>fs.appendFileSync(out+'/log.md',`- Day ${day} | ${s}\n`);
globalThis.snap=async(q=p)=>console.log((await q.locator('body').innerText()).slice(0,14000));
globalThis.shot=async(name,q=p)=>q.screenshot({path:out+'/'+name+'.png'});
globalThis.measure=async(name,action,ready,q=p)=>{const t=await q.evaluate(()=>performance.now());await action();if(ready)await ready();const ms=Math.round(await q.evaluate(()=>performance.now())-t);fs.appendFileSync(out+'/timings.jsonl',JSON.stringify({day,name,ms})+'\n'); console.log(name,ms);return ms;};
(async()=>{
 globalThis.browser=await webkit.connect('ws://[::1]:1760/');
 globalThis.context=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:2});
 globalThis.p=await context.newPage();
 await p.addInitScript('window.__ORE_BRIDGE = 1774');
 await p.addInitScript({path:root+'/apps/desktop/scripts/mock/tauri.js'});
 await p.clock.setSystemTime(new Date('2026-12-01T08:00:00-08:00'));
 await p.goto('http://localhost:1773/');
 p.setDefaultTimeout(6000);
 console.log('READY');
 const rl=readline.createInterface({input:process.stdin});
 for await(const line of rl){try{await (new Function('return (async()=>{'+line+'})()'))();}catch(e){console.log('ERROR',e.stack)} console.log('STEP DONE');}
 await context.close(); await browser.close();
})();
