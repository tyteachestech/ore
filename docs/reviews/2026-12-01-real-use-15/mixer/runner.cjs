const {webkit}=require('playwright');
const fs=require('fs'); const readline=require('readline');
const root=process.cwd(), out=root+'/codex-out/mixer';
(async()=>{
const browser=await webkit.connect('ws://[::1]:1760/');
const context=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:2,hasTouch:true,colorScheme:'dark'});
context.setDefaultTimeout(10000); const page=await context.newPage(); let phone;
await page.addInitScript('window.__ORE_BRIDGE = 1768');
await page.addInitScript({path:root+'/apps/desktop/scripts/mock/tauri.js'});
await page.addInitScript('Math.random = () => 0.1');
await page.clock.setSystemTime(new Date('2026-12-01T08:00:00-08:00'));
let day=1;
const shot=async(n,p=page)=>p.screenshot({path:out+'/'+n+'.png'});
const state=async(p=page)=>console.log((await p.locator('body').innerText()).slice(0,13000));
const log=(s)=>fs.appendFileSync(out+'/log.md',`- Day ${day} | ${s}\n`);
const measure=async(label,action,ready)=>{let t=performance.now();await action();if(ready)await ready();let ms=Math.round(performance.now()-t);console.log(label,ms+'ms');log(label+' | '+ms+' ms');return ms};
await page.goto('http://localhost:1767/'); await page.getByRole('button',{name:'Start review',exact:true}).waitFor({timeout:30000});
console.log('READY');await state();
for await(const line of readline.createInterface({input:process.stdin,crlfDelay:Infinity})) {try {if(line==='QUIT'){await context.close();await browser.close();break;}const result=await eval('(async()=>{'+line+'})()');if(result!==undefined)console.log(result);}catch(e){console.log('ERROR',e.message)}console.log('DONE');}
})();
