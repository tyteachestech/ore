const {webkit}=require('playwright');
const fs=require('fs');
const readline=require('readline');
const {performance}=require('perf_hooks');
const ROOT=process.cwd(), OUT=ROOT+'/codex-out/importer', LIB=ROOT+'/codex-out/libs/importer';
let browser,context,page,day=1;
const log=(s)=>fs.appendFileSync(OUT+'/log.md',`- Day ${day} | ${s}\n`);
const timing=(label,ms,feedback)=>{fs.appendFileSync(OUT+'/timings.jsonl',JSON.stringify({day,label,ms:Math.round(ms),feedback})+'\n'); console.log(JSON.stringify({label,ms:Math.round(ms),feedback}));};
async function snap(){console.log((await page.locator('body').innerText()).slice(0,14000));}
async function shot(name){await page.screenshot({path:OUT+'/'+name+'.png'});}
async function tick(d){day=d;await page.clock.setSystemTime(new Date(`2026-12-${String(d).padStart(2,'0')}T08:00:00-08:00`));await page.reload();await page.getByRole('button',{name:'Add source',exact:true}).waitFor({timeout:15000});}
(async()=>{browser=await webkit.connect('ws://[::1]:1760/');context=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:2,colorScheme:'dark'});page=await context.newPage();page.setDefaultTimeout(12000);await page.addInitScript('window.__ORE_BRIDGE=1765');await page.addInitScript({path:ROOT+'/apps/desktop/scripts/mock/tauri.js'});await page.addInitScript('Math.random=()=>0.1');await page.clock.setSystemTime(new Date('2026-12-01T08:00:00-08:00'));await page.goto('http://localhost:1764/');await snap();const rl=readline.createInterface({input:process.stdin,terminal:false});for await(const line of rl){if(line==='EXIT'){await context.close();await browser.close();break;}try{await eval('(async()=>{'+line+'})()');console.log('READY');}catch(e){console.log('ERROR '+e.stack);}}})();
