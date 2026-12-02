const {webkit}=require('playwright');
const fs=require('fs'); const readline=require('readline');
const ROOT=process.cwd(), OUT=ROOT+'/codex-out/reviewer2';
(async()=>{
const browser=await webkit.connect('ws://[::1]:1760/');
const context=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:2,hasTouch:true,timezoneId:'America/Los_Angeles'});
let p=await context.newPage(), phone=null, quick=null, day=1;
p.setDefaultTimeout(6000);
await p.addInitScript('window.__ORE_BRIDGE=1765');
await p.addInitScript({path:ROOT+'/apps/desktop/scripts/mock/tauri.js'});
await p.addInitScript('Math.random=()=>0.1');
await p.clock.setSystemTime(new Date('2026-12-01T08:00:00-08:00'));
const times=[]; const notes=[]; const errors=[];
context.on('page',q=>q.on('pageerror',e=>errors.push(String(e))));
async function snap(q=p){ console.log((await q.locator('body').innerText()).slice(0,5500)); console.log('FOCUS',await q.evaluate(()=>({tag:document.activeElement?.tagName,label:document.activeElement?.getAttribute('aria-label'),text:document.activeElement?.textContent?.slice(0,90)}))); }
async function shot(name,q=p){await q.screenshot({path:OUT+'/'+name+'.png',fullPage:false});}
async function timed(name,action,ready,q=p){ const t=await q.evaluate(()=>performance.now()); await action(); if(ready) await ready(); const ms=Math.round(await q.evaluate(()=>performance.now())-t); times.push({day,name,ms});fs.writeFileSync(OUT+'/timings.json',JSON.stringify(times)); console.log('TIME',name,ms); return ms; }
function log(step,text){fs.appendFileSync(OUT+'/log.md',`- Day ${day} · ${step} · ${text}\n`);}
await timed('Open Mac',()=>p.goto('http://localhost:1764/'),()=>p.getByRole('button',{name:'Start review',exact:true}).waitFor());
await snap();
const rl=readline.createInterface({input:process.stdin,terminal:false});let count=0;
for await(const line of rl){if(line==='QUIT'||++count>200)break;try{await eval('(async()=>{'+line+'})()')}catch(e){console.log('ERROR',e.message)}console.log('READY');}
await context.close();await browser.close();console.log('CLOSED');
})().catch(e=>{console.error(e);process.exitCode=1});
