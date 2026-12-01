const {webkit}=require('playwright');
const fs=require('fs'); const path=require('path'); const {performance}=require('perf_hooks');
const out=path.resolve('codex-out/dayrunner');
(async()=>{
const browser=await webkit.connect('ws://[::1]:1760/');
const context=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:2,timezoneId:'America/Los_Angeles',colorScheme:'dark'});
const page=await context.newPage();
await page.addInitScript('window.__ORE_BRIDGE=1762');
await page.addInitScript({path:path.resolve('apps/desktop/scripts/mock/tauri.js')});
await page.addInitScript('Math.random=()=>0.1');
let day=1; let phone=null; const times=[]; const commands=[];
const log=(step,text)=>fs.appendFileSync(out+'/log.md',`- Day ${day} · ${step}: ${text}\n`);
const shot=async(name,p=page)=>p.screenshot({path:out+'/'+name+'.png'});
const snap=async(p=page)=>console.log((await p.locator('body').innerText()).slice(0,11000));
const timed=async(name,fn)=>{let t=performance.now();let r=await fn();let ms=Math.round(performance.now()-t); times.push({day,name,ms}); fs.writeFileSync(out+'/timings.json',JSON.stringify(times)); console.log(name,ms+'ms'); return r;};
page.on('response',async r=>{if(r.url()==='http://localhost:1762/ore'){try {let q=JSON.parse(r.request().postData());let a=await r.json();if(['review','today','session','due','grade','goal','settings','models'].includes(q.args[0])){commands.push({day,args:q.args,now:q.now,a});}}catch{}}});
page.on('pageerror',e=>log('error',e.message));
fs.writeFileSync(out+'/log.md','# Dayrunner friction log\n\n');
await page.clock.setSystemTime(new Date('2026-12-01T08:00:00-08:00'));
await timed('Day open',async()=>{await page.goto('http://localhost:1761/');await page.getByRole('button',{name:'Start review',exact:true}).waitFor({timeout:60000});});
await snap();
const readline=require('readline').createInterface({input:process.stdin,output:process.stdout,terminal:false});
for await(const line of readline){try{let result=await eval('(async()=>{'+line+'})()');if(result!==undefined) console.log(result);}catch(e){console.log('ERROR',e.stack)} console.log('READY');}
await context.close();await browser.close();
})();
