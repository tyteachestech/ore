const {webkit}=require('playwright');
const fs=require('fs'); const path=require('path'); const readline=require('readline');
const OUT=path.resolve('codex-out/importer2'); const LIB=path.resolve('codex-out/libs/importer2');
let browser,ctx,p,phone,day=1;
const note=(s)=>{fs.appendFileSync(OUT+'/log.md',`- Day ${day}: ${s}\n`);console.log(s)};
const snap=async(page=p)=>console.log((await page.locator('body').innerText()).slice(0,11000));
const shot=async(name,page=p)=>{await page.screenshot({path:OUT+'/'+name+'.png'});};
const timed=async(name,fn)=>{let start=performance.now();let result=await fn();let ms=Math.round(performance.now()-start);fs.appendFileSync(OUT+'/timings.jsonl',JSON.stringify({day,name,ms})+'\n');console.log(name,ms+' ms');return result};
const nextday=async(d)=>{day=d;await p.clock.setSystemTime(new Date(`2026-12-${String(d).padStart(2,'0')}T08:00:00-08:00`));await p.reload();await p.getByRole('button',{name:'Home',exact:true}).waitFor();note('Open: advanced to December '+d+' 08:00 Pacific and reloaded.');};
(async()=>{browser=await webkit.connect('ws://[::1]:1760/');ctx=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:2,colorScheme:'dark'});p=await ctx.newPage();p.setDefaultTimeout(12000);await p.addInitScript('window.__ORE_BRIDGE=1762');await p.addInitScript({path:path.resolve('apps/desktop/scripts/mock/tauri.js')});await p.clock.setSystemTime(new Date('2026-12-01T08:00:00-08:00'));await p.goto('http://localhost:1761/');fs.writeFileSync(OUT+'/log.md','# Importer2 friction log\n\nSeven consecutive simulated days, December 1–7, 2026. Durations are wall-clock action measurements, including browser automation overhead.\n\n');await snap();console.log('READY');
for await(const line of readline.createInterface({input:process.stdin,terminal:false})){try {await eval('(async()=>{'+line+'})()')}catch(e){console.log('ERROR',e.message)}console.log('READY')}
await ctx.close();await browser.close();})();
