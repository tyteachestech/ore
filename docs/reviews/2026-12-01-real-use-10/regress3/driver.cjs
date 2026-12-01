const { webkit } = require('playwright');
const fs=require('node:fs'); const readline=require('node:readline');
const out=process.cwd()+'/codex-out/regress3';
(async()=>{
 global.browser=await webkit.connect('ws://[::1]:1760/');
 global.context=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:2,colorScheme:'dark'});
 context.setDefaultTimeout(5000); global.mac=await context.newPage(); global.phone=null; global.p=mac; global.day=1;
 await mac.addInitScript('window.__ORE_BRIDGE=1765');
 await mac.addInitScript({path:process.cwd()+'/apps/desktop/scripts/mock/tauri.js'});
 await mac.addInitScript('Math.random=()=>0.1');
 await mac.clock.setSystemTime(new Date('2026-12-01T08:00:00-08:00'));
 global.snap=async(q=p)=>console.log((await q.locator('body').innerText()).slice(0,12000));
 global.shot=async(name,q=p)=>q.screenshot({path:out+'/'+name+'.png'});
 global.log=(step,msg)=>fs.appendFileSync(out+'/log.md',`- Day ${day} · ${p===mac?'Mac':'iPhone'} · ${step} · ${msg}\n`);
 global.timed=async(name,fn)=>{const t=performance.now(); const r=await fn();const ms=Math.round(performance.now()-t); fs.appendFileSync(out+'/timings.jsonl',JSON.stringify({day,device:p===mac?'Mac':'iPhone',name,ms})+'\n'); console.log(name,ms+'ms'); return r;};
 global.run=async(file)=>eval('(async()=>{'+fs.readFileSync(out+'/'+file,'utf8')+'\n})()');
 await timed('Initial Mac Home',async()=>{await mac.goto('http://localhost:1764/');await mac.getByRole('button',{name:'Start review',exact:true}).waitFor();});
 await snap();console.log('READY');
 let count=0;for await (const line of readline.createInterface({input:process.stdin})){if(++count>180)break;try{await eval('(async()=>{'+line+'})()');}catch(e){console.log('ERROR',e.message)}console.log('READY');}
 await context.close();await browser.close();
})();
