const {webkit}=require('playwright');
const fs=require('fs');
const readline=require('readline');
const root=process.cwd(), out=root+'/codex-out/regress6';
(async()=>{
 global.fs=fs;global.out=out;global.root=root;
 global.browser=await webkit.connect('ws://[::1]:1760/');
 global.ctx=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:2,colorScheme:'dark',timezoneId:'America/Los_Angeles'});
 global.p=await ctx.newPage();p.setDefaultTimeout(6000);
 await p.addInitScript('window.__ORE_BRIDGE=1762');
 await p.addInitScript({path:root+'/apps/desktop/scripts/mock/tauri.js'});
 await p.addInitScript('Math.random=()=>0.1');
 await p.clock.setSystemTime(new Date('2026-12-01T08:00:00-08:00'));
 await p.goto('http://localhost:1761');
 global.log=(s)=>{fs.appendFileSync(out+'/log.md',s+'\n');console.log(s)};
 global.shot=async(name,page=p)=>page.screenshot({path:out+'/'+name+'.png'});
 global.body=async(page=p)=>(await page.locator('body').innerText()).slice(0,7000);
 global.step=async(name,fn)=>{let t=performance.now();let r=await fn();log(name+' — '+Math.round(performance.now()-t)+' ms');return r};
 fs.writeFileSync(out+'/log.md','# regress6 — friction and action log\n\nDates move forward; timings use performance.now around actions. Controlled failures are labeled.\n');
 console.log('READY\n'+await body());
 const rl=readline.createInterface({input:process.stdin});
 for await(const line of rl){try {let f=require(root+'/'+line.trim());await f();delete require.cache[require.resolve(root+'/'+line.trim())];console.log('STEP DONE')}catch(e){console.log('STEP ERROR '+e.stack)}}
 await ctx.close();await browser.close();
})();
