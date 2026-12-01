const fs=require('fs'); const {webkit}=require('playwright'); const readline=require('readline');
const OUT=process.cwd()+'/codex-out/finder';
let browser,context,p,phone; let day=1;
const log=(msg)=>{fs.appendFileSync(OUT+'/log.md',`- Day ${day}: ${msg}\n`);console.log('LOG',msg)};
const shot=async(name,page=p)=>{await page.screenshot({path:OUT+'/'+name+'.png'});console.log('SHOT',name)};
const snap=async(page=p)=>console.log((await page.locator('body').innerText()).slice(0,15000));
const time=async(name,action,ready,page=p)=>{let t=performance.now();await action();if(ready)await ready();let ms=Math.round(performance.now()-t);fs.appendFileSync(OUT+'/timings.jsonl',JSON.stringify({day,name,ms})+'\n');console.log('TIME',name,ms);return ms};
(async()=>{browser=await webkit.connect('ws://[::1]:1760/');context=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:2,colorScheme:'dark',timezoneId:'America/Los_Angeles'});p=await context.newPage();p.setDefaultTimeout(10000);await p.addInitScript('window.__ORE_BRIDGE = 1768');await p.addInitScript({path:process.cwd()+'/apps/desktop/scripts/mock/tauri.js'});await p.clock.setSystemTime(new Date('2026-12-01T08:00:00-08:00'));await p.goto('http://localhost:1767/');await snap();console.log('READY');const rl=readline.createInterface({input:process.stdin});for await(const line of rl){try{console.log(await eval('(async()=>{'+line+'})()'))}catch(e){console.log('ERR',e.message)}console.log('READY')}})();
