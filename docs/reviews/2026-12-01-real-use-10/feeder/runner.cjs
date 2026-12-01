const { webkit }=require('playwright');
const fs=require('fs'); const path=require('path'); const readline=require('readline');
const out=path.resolve('codex-out/feeder');
(async()=>{
 const browser=await webkit.connect('ws://[::1]:1760/');
 let context=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:2,hasTouch:false,isMobile:false,colorScheme:'dark'});
 let mac=await context.newPage();
 await mac.addInitScript('window.__ORE_BRIDGE = 1768');
 await mac.addInitScript({path:path.resolve('apps/desktop/scripts/mock/tauri.js')});
 await mac.clock.setSystemTime(new Date('2026-12-01T08:30:00-08:00'));
 await mac.goto('http://localhost:1767/'); mac.setDefaultTimeout(5000);
 let phone; let day=1;
 const log=(s)=>{fs.appendFileSync(out+'/log.md',`- Day ${day}: ${s}\n`);console.log(s)};
 const snap=async(p,n)=>{await p.screenshot({path:out+'/'+n+'.png'});};
 const body=async(p=mac)=>console.log((await p.locator('body').innerText()).slice(0,14000));
 const time=async(label,act,ready)=>{const t=performance.now();await act();if(ready)await ready();const ms=Math.round(performance.now()-t);fs.appendFileSync(out+'/timings.jsonl',JSON.stringify({day,label,ms})+'\n');console.log(label,ms);return ms};
 const audit=async(label)=>{const lib=path.resolve('codex-out/libs/feeder');const files=['feeds.yaml',...fs.readdirSync(lib+'/reviews').map(f=>'reviews/'+f),...fs.readdirSync(lib+'/sessions').map(f=>'sessions/'+f)];let data={day,label};for(const f of files){const s=fs.existsSync(lib+'/'+f)?fs.readFileSync(lib+'/'+f,'utf8'):'';data[f]=f==='feeds.yaml'?s:s.trim().split('\n').slice(-3);}data.sources=fs.readdirSync(lib+'/items/2026').filter(x=>fs.existsSync(lib+'/items/2026/'+x+'/doc.md')).length; fs.appendFileSync(out+'/audit.jsonl',JSON.stringify(data)+'\n'); console.log(data)};
 console.log('READY');
 for await(const line of readline.createInterface({input:process.stdin,terminal:false})){try{console.log(await eval('(async()=>{'+line+'})()'));}catch(e){console.log('ERR',e.message)}console.log('DONE')}
 await context.close(); await browser.close();
})();
