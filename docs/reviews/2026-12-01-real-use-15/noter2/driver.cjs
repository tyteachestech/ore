const {webkit}=require('playwright');
const fs=require('fs'); const readline=require('readline'); const {performance}=require('perf_hooks');
(async()=>{
const browser=await webkit.connect('ws://[::1]:1760/');
const ctx=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:2,colorScheme:'dark'});
const page=await ctx.newPage(); page.setDefaultTimeout(7000);
await page.addInitScript('window.__ORE_BRIDGE=1765');
await page.addInitScript({path:process.cwd()+'/apps/desktop/scripts/mock/tauri.js'});
await page.clock.setSystemTime(new Date('2026-12-01T08:00:00-08:00'));
let phone; let day=1;let command=0;
const out=process.cwd()+'/codex-out/noter2';
const log=(s)=>{fs.appendFileSync(out+'/log.md',`- Day ${day}: ${s}\n`);console.log(s)};
const snap=async(p=page)=>console.log((await p.locator('body').innerText()).slice(0,11000));
const shot=async(n,p=page)=>await p.screenshot({path:out+'/'+n+'.png'});
const timed=async(label,fn)=>{let t=performance.now(); await fn();let ms=Math.round(performance.now()-t); fs.appendFileSync(out+'/timings.jsonl',JSON.stringify({day,label,ms})+'\n');console.log(label,ms+'ms');return ms};
const paste=async(text,p=page)=>p.evaluate(text=>{const dt=new DataTransfer();dt.setData('text/plain',text);document.activeElement.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:dt}));},text);
await timed('Mac first open',async()=>{await page.goto('http://localhost:1764/');await page.getByRole('button',{name:'Start review',exact:true}).waitFor()});await snap();
const rl=readline.createInterface({input:process.stdin,terminal:false});
for await (const line of rl){if(line==='EXIT'||++command>100)break;try{console.log(await eval('(async()=>{'+line+'})()'));}catch(e){console.log('ERROR',e.message)}console.log('READY '+command)}
await ctx.close();await browser.close();process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
