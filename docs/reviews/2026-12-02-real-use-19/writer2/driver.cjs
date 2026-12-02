const {webkit}=require('playwright');
const fs=require('fs');
const path=require('path');
const readline=require('readline');
const out=path.resolve('codex-out/writer2');
const lib=path.resolve('codex-out/libs/writer2');
(async()=>{
 const browser=await webkit.connect('ws://[::1]:1760/');
 const context=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:2,colorScheme:'dark',timezoneId:'America/Los_Angeles'});
 const page=await context.newPage();
 await page.addInitScript('window.__ORE_BRIDGE=1762');
 await page.addInitScript({path:path.resolve('apps/desktop/scripts/mock/tauri.js')});
 await page.addInitScript('Math.random=()=>0.1');
 await page.clock.setSystemTime(new Date('2026-12-02T08:00:00-08:00'));
 let day=1, phone;
 const log=(s)=>fs.appendFileSync(path.join(out,'log.md'),`- Day ${day} · ${s}\n`);
 const snap=async(p=page)=>console.log((await p.locator('body').ariaSnapshot()).slice(0,18000));
 const shot=async(name,p=page)=>p.screenshot({path:path.join(out,name+'.png')});
 const measure=async(label,fn)=>{const start=performance.now();const val=await fn();const ms=Math.round(performance.now()-start);fs.appendFileSync(path.join(out,'timings.jsonl'),JSON.stringify({day,label,ms})+'\n');console.log(label,ms+'ms');return val;};
 const paste=async(text,html,p=page)=>p.locator('.ProseMirror:visible').evaluate((el,v)=>{const d=new DataTransfer();d.setData('text/plain',v.text);if(v.html)d.setData('text/html',v.html);el.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:d}));},{text,html});
 fs.writeFileSync(path.join(out,'log.md'),'# Writer2 friction log\n\nFive compressed note-writing days, December 2–6, 2026. Real timers; forward-only system dates. Clipboard events simulate app paste, not the OS clipboard.\n\n');
 await measure('Mac launch to Home',async()=>{await page.goto('http://localhost:1761/');await page.getByRole('button',{name:'Start review',exact:true}).waitFor();});
 await snap();
 console.log('READY');
 const rl=readline.createInterface({input:process.stdin,terminal:false});
 for await(const line of rl){try{if(line==='EXIT'){await context.close();await browser.close();break;} const code=fs.readFileSync(path.join(out,line.trim()),'utf8');await eval('(async()=>{'+code+'\n})()');console.log('DONE '+line);}catch(e){console.log('ERROR '+e.stack);}}
 if(rl.closed){await context.close().catch(()=>{});await browser.close().catch(()=>{});}
})();
