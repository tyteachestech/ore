const {webkit}=require('playwright');
const fs=require('fs');const path=require('path');const readline=require('readline');
const root=process.cwd(),out=path.join(root,'codex-out/historian'),lib=path.join(root,'codex-out/libs/historian');
let browser,context,page,phone;let day=1;let times=[];
function log(s){fs.appendFileSync(out+'/log.md',`- Day ${day} | ${s}\n`)}
async function snap(){console.log((await page.locator('body').innerText()).slice(0,14000));console.log('CONTROLS',await page.locator('button,input,textarea,[contenteditable=true]').evaluateAll(es=>es.map(e=>({tag:e.tagName,name:e.getAttribute('aria-label')||e.textContent?.trim().slice(0,80),ph:e.getAttribute('placeholder')}))));}
async function shot(name){await page.screenshot({path:out+'/'+name+'.png'});}
async function timed(label,fn){let t=performance.now();await fn();let ms=Math.round(performance.now()-t);times.push({day,label,ms});fs.writeFileSync(out+'/timings.json',JSON.stringify(times,null,2));console.log(label,ms+'ms');return ms;}
(async()=>{browser=await webkit.connect('ws://[::1]:1760/');context=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:2});page=await context.newPage();page.setDefaultTimeout(5000);await page.addInitScript('window.__ORE_BRIDGE = 1765');await page.addInitScript({path:root+'/apps/desktop/scripts/mock/tauri.js'});await page.addInitScript('Math.random = () => 0.1');await page.clock.setSystemTime(new Date('2026-12-01T08:00:00-08:00'));await page.goto('http://localhost:1764/');console.log('READY');const rl=readline.createInterface({input:process.stdin});for await(const line of rl){try{console.log(await eval('(async()=>{'+line+'})()'));}catch(e){console.log('ERROR',e.message)}}})();
