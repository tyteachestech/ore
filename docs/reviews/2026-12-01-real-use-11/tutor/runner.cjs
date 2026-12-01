const {webkit}=require('playwright');
const fs=require('fs'); const readline=require('readline');
const out=__dirname; const log=(s)=>fs.appendFileSync(out+'/log.md',s+'\n');
let browser,context,page,phone; let day=1;
const snap=async(p=page)=>console.log((await p.locator('body').innerText()).slice(0,16000));
const shot=async(name,p=page)=>p.screenshot({path:out+'/screenshots/'+name+'.png'});
const timed=async(name,fn)=>{let s=performance.now(); let r=await fn();let ms=Math.round(performance.now()-s);log(`- Day ${day} | ${name} | ${ms} ms.`);console.log(name,ms);return r;};
(async()=>{
 browser=await webkit.connect('ws://[::1]:1760/');
 context=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:2,timezoneId:'America/Los_Angeles'});
 page=await context.newPage(); await page.addInitScript('window.__ORE_BRIDGE=1765'); await page.addInitScript({path:process.cwd()+'/apps/desktop/scripts/mock/tauri.js'});
 page.on('pageerror',e=>log(`- Day ${day} | page error | ${e.message}`));
 await page.clock.setSystemTime(new Date('2026-12-01T08:00:00-08:00'));
 await timed('Open | launch to Home',async()=>{await page.goto('http://localhost:1764/');await page.getByRole('button',{name:'Start review',exact:true}).waitFor({timeout:30000});});
 await snap(); console.log('READY');
 for await(const line of readline.createInterface({input:process.stdin,terminal:false})) {try {await eval('(async()=>{'+line+'})()');}catch(e){console.log('ERROR',e.stack)}console.log('READY');}
})();
