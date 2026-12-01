const {webkit}=require('playwright');
const fs=require('fs'); const readline=require('readline');
const root=process.cwd(), out=root+'/codex-out/linker';
(async()=>{
 global.browser=await webkit.connect('ws://[::1]:1760/');
 global.context=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:2,colorScheme:'dark'});
 global.page=await context.newPage(); page.setDefaultTimeout(7000);
 await page.addInitScript('window.__ORE_BRIDGE = 1774');
 await page.addInitScript({path:root+'/apps/desktop/scripts/mock/tauri.js'});
 await page.addInitScript('Math.random = () => 0.1');
 await page.clock.setSystemTime(new Date('2026-12-01T08:00:00-08:00'));
 global.day=1; global.times=[];
 global.log=(s)=>fs.appendFileSync(out+'/log.md',`- Day ${day} · ${s}\n`);
 global.snap=async()=>console.log((await page.locator('body').innerText()).slice(0,14000));
 global.shot=async(n)=>page.screenshot({path:out+'/'+n+'.png'});
 global.timed=async(label,fn)=>{let t=await page.evaluate(()=>performance.now());await fn();let ms=Math.round(await page.evaluate(()=>performance.now())-t);times.push({day,label,ms});fs.writeFileSync(out+'/timings.json',JSON.stringify(times,null,2));console.log(label+': '+ms+' ms');return ms};
 global.paste=async(text,p=page)=>p.evaluate(text=>{const dt=new DataTransfer();dt.setData('text/plain',text);let a=getSelection().anchorNode;(a.nodeType===1?a:a.parentElement).dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}))},text);
 fs.writeFileSync(out+'/log.md','# Linker friction log\n\nDates: December 1–3, 2026. Timings use page performance.now(); polling/automation overhead included.\n\n');
 await timed('Open Mac home',async()=>{await page.goto('http://localhost:1773/');await page.getByRole('button',{name:'Start review',exact:true}).waitFor()});
 console.log('READY');await snap();
 for await(const line of readline.createInterface({input:process.stdin,terminal:false})){try{await eval('(async()=>{'+line+'})()')}catch(e){console.log('ERROR '+e.stack)}console.log('DONE')}
})().catch(e=>{console.error(e);process.exit(1)});
