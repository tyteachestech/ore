const {webkit}=require('playwright');
const fs=require('fs');
const readline=require('readline');
(async()=>{
 global.browser=await webkit.connect('ws://[::1]:1760/');
 global.context=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:2,colorScheme:'dark'});
 global.page=null; global.day=1;
 global.open=async(d=day)=>{day=d;page=await context.newPage();page.setDefaultTimeout(8000);await page.addInitScript('window.__ORE_BRIDGE=1765');await page.addInitScript({path:process.cwd()+'/apps/desktop/scripts/mock/tauri.js'});await page.addInitScript('Math.random=()=>0.1');await page.clock.setSystemTime(new Date(2026,11,d,8,0));const t=performance.now();await page.goto('http://localhost:1764/');await page.getByRole('button',{name:'Home',exact:true}).waitFor();console.log('OPEN',Math.round(performance.now()-t));};
 global.snap=async()=>console.log((await page.locator('body').innerText()).slice(0,10000));
 global.shot=async(name)=>await page.screenshot({path:`codex-out/tinkerer/${name}.png`});
 global.log=(s)=>fs.appendFileSync('codex-out/tinkerer/log.md',`- Day ${day}: ${s}\n`);
 global.timed=async(label,fn)=>{const t=performance.now();await fn();const ms=Math.round(performance.now()-t);console.log(label,ms);fs.appendFileSync('codex-out/tinkerer/waits.jsonl',JSON.stringify({day,label,ms})+'\n');return ms;};
 fs.writeFileSync('codex-out/tinkerer/log.md','# Tinkerer friction log\n\n');
 await open();await snap();
 const rl=readline.createInterface({input:process.stdin,output:process.stdout,terminal:false});
 for await(const line of rl){try{await eval(`(async()=>{${line}})()`);console.log('READY')}catch(e){console.log('ERROR',e.stack)}}
})().catch(console.error);
