const {webkit}=require('playwright');
const fs=require('fs'); const readline=require('readline');
const out=__dirname; const root=process.cwd();
(async()=>{
 global.browser=await webkit.connect('ws://[::1]:1760/');
 global.ctx=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:2,colorScheme:'dark'});
 global.mac=await ctx.newPage();
 await mac.addInitScript('window.__ORE_BRIDGE = 1768');
 await mac.addInitScript({path:root+'/apps/desktop/scripts/mock/tauri.js'});
 await mac.addInitScript('Math.random=()=>0.1');
 global.day=1;
 global.log=(s)=>fs.appendFileSync(out+'/log.md',`- Day ${day} · ${s}\n`);
 global.snap=async(p=mac)=>console.log((await p.locator('body').innerText()).slice(0,13000));
 global.shot=async(n,p=mac)=>await p.screenshot({path:out+'/'+n+'.png'});
 global.time=async(label,fn)=>{const t=performance.now();const r=await fn();const ms=Math.round(performance.now()-t);console.log(label+': '+ms+' ms');fs.appendFileSync(out+'/timings.jsonl',JSON.stringify({day,label,ms})+'\n');return r};
 global.later=async(p,date)=>{await p.clock.setSystemTime(new Date(date));await time('reload '+date,()=>p.reload());await p.waitForTimeout(650)};
 await mac.clock.setSystemTime(new Date('2026-12-01T08:00:00-08:00'));
 await mac.goto('http://localhost:1767/');
 await mac.waitForTimeout(800);await snap();
 const rl=readline.createInterface({input:process.stdin,terminal:false});
 for await(const line of rl){try{console.log(await eval('(async()=>{'+line+'})()'))}catch(e){console.log('ERROR '+e.stack)}console.log('READY')}
 await ctx.close(); process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
