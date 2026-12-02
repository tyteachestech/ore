const {webkit}=require('playwright'); const fs=require('fs'); const readline=require('readline'); const {performance}=require('perf_hooks');
(async()=>{const browser=await webkit.connect('ws://[::1]:1760/'); const ctx=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:2,colorScheme:'dark',timezoneId:'America/Los_Angeles'}); const p=await ctx.newPage(); await p.addInitScript('window.__ORE_BRIDGE = 1768'); await p.addInitScript({path:process.cwd()+'/apps/desktop/scripts/mock/tauri.js'}); await p.addInitScript('Math.random = () => 0.1'); let day=1; const out='codex-out/keys2/';
const log=(s)=>fs.appendFileSync(out+'log.md',`- Day ${day}: ${s}\n`);
const snap=async()=>console.log((await p.locator('body').innerText()).slice(0,17000), '\nFOCUS',await p.evaluate(()=>({tag:document.activeElement?.tagName,text:document.activeElement?.textContent?.slice(0,90),label:document.activeElement?.getAttribute('aria-label'),ph:document.activeElement?.getAttribute('placeholder')})));
const shot=async(name)=>p.screenshot({path:out+name+'.png'});
const press=async(key)=>p.keyboard.press(key);
const type=async(s)=>p.keyboard.type(s);
const measure=async(label,fn)=>{const t=performance.now();let r=await fn();const ms=+(performance.now()-t).toFixed(1);fs.appendFileSync(out+'timings.jsonl',JSON.stringify({day,label,ms})+'\n');console.log('TIMING',label,ms);return r};
const tabTo=async(label,max=90)=>{for(let i=0;i<max;i++){let v=await p.evaluate(()=>{let e=document.activeElement;return [e?.getAttribute('aria-label'),e?.textContent,e?.getAttribute('placeholder')].filter(Boolean).join(' | ')});if(v===label||v.startsWith(label+' | ')||v===label+' '){console.log('TABS',i,label);return i}await press('Tab')}throw Error('Tab target not reached: '+label)};
const palette=async(q)=>{await press('Meta+k');await type(q);await p.waitForTimeout(500)};
await p.clock.setSystemTime(new Date('2026-12-01T08:00:00-08:00')); await p.goto('http://localhost:1767/'); await p.waitForTimeout(1500); await snap();console.log('READY');
let count=0;const rl=readline.createInterface({input:process.stdin});for await(const line of rl){if(line==='EXIT'||++count>200){await ctx.close();process.exit(0)}try{await eval('(async()=>{'+fs.readFileSync(out+'action.cjs','utf8')+'})()')}catch(e){console.log('ERROR',e.stack)}console.log('READY')}
})();
