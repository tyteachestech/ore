const {webkit}=require('playwright');
const fs=require('fs');const readline=require('readline');
(async()=>{
 global.browser=await webkit.connect('ws://[::1]:1760/');
 global.ctx=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:2,colorScheme:'dark',timezoneId:'America/Los_Angeles'});
 global.mac=await ctx.newPage();await mac.addInitScript('window.__ORE_BRIDGE=1768');await mac.addInitScript({path:process.cwd()+'/apps/desktop/scripts/mock/tauri.js'});
 global.out=process.cwd()+'/codex-out/organizer2';global.day=1;
 global.log=s=>fs.appendFileSync(out+'/log.md',`- Day ${day} | ${s}\n`);
 global.shot=async(p,n)=>p.screenshot({path:out+'/'+n+'.png'});
 global.snap=async(p=mac)=>console.log((await p.locator('body').innerText()).slice(0,13500));
 global.measure=async(name,fn)=>{const t=performance.now();const r=await fn();const ms=Math.round(performance.now()-t);fs.appendFileSync(out+'/timings.jsonl',JSON.stringify({day,name,ms})+'\n');console.log(name,ms+'ms');return r};
 await mac.clock.setSystemTime(new Date('2026-12-01T08:00:00-08:00'));await measure('Mac initial Home',async()=>{await mac.goto('http://localhost:1767/');await mac.getByRole('button',{name:'Start review',exact:true}).waitFor()});await snap();
 const rl=readline.createInterface({input:process.stdin});for await(const line of rl){if(line==='EXIT'){await ctx.close();await browser.close();break;}try{await eval('(async()=>{'+line+'})()')}catch(e){console.log('ERROR',e.stack.split('\n').slice(0,5).join('\n'))} console.log('READY')}
})();
