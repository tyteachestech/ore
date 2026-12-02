const { webkit } = require('playwright');
const fs = require('node:fs');
const readline = require('node:readline');
const vm = require('node:vm');
const out = __dirname;
global.fs = fs; global.out = out;
global.day = 1;
global.log = (s) => fs.appendFileSync(out+'/log.md', `- Day ${day} · ${s}\n`);
global.snap = async () => ({text:(await p.locator('body').innerText()).slice(0,15000),focus:await p.evaluate(()=>({tag:document.activeElement?.tagName,label:document.activeElement?.getAttribute('aria-label'),text:document.activeElement?.textContent?.slice(0,100),placeholder:document.activeElement?.getAttribute('placeholder')}))});
global.shot = async (name) => p.screenshot({path:out+'/'+name+'.png'});
global.key = async (k) => p.keyboard.press(k);
global.type = async (s) => p.keyboard.type(s);
global.reach = async (name, reverse=false, limit=100) => {
  for (let i=0;i<limit;i++) {
    const found=await p.evaluate((n)=>{const e=document.activeElement;return e && (e.getAttribute('aria-label')===n || e.textContent?.trim()===n || e.getAttribute('placeholder')===n)},name);
    if(found) return i;
    await key(reverse?'Shift+Alt+Tab':'Alt+Tab');
  }
  throw Error('Not reached: '+name);
};
global.measure = async (label, action, ready) => { const t=await p.evaluate(()=>performance.now());await action();if(ready)await ready();const ms=await p.evaluate(()=>performance.now())-t; fs.appendFileSync(out+'/timings.jsonl',JSON.stringify({day,label,ms})+'\n');return ms; };
global.palette = async (s, enter=false) => {await key('Meta+k');await p.getByRole('dialog',{name:'Command palette'}).waitFor();await type(s);await p.waitForTimeout(450);const text=await p.getByRole('dialog').innerText();if(enter)await key('Enter');return text};
global.audit = async () => {
const lib='/Users/tylerpoelking/Developer/ore-wt/realuse/codex-out/libs/tutor-keys';
const walk=(d)=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()&&!e.name.startsWith('.')?walk(d+'/'+e.name):e.isFile()?[d+'/'+e.name]:[]);
const files=walk(lib);const chats=files.filter(x=>x.includes('/chats/')&&x.endsWith('.json')).map(x=>{const j=JSON.parse(fs.readFileSync(x));return {file:x.slice(lib.length+1),id:j.id,title:j.title,turns:j.turns?.map(t=>({id:t.id,role:t.role,text:t.text?.slice(0,200),status:t.status,versions:t.versions?.length}))}});
const result={day,chats,reviews:files.filter(x=>/\/(reviews|sessions)\//.test(x)).map(x=>({file:x.slice(lib.length+1),lines:fs.readFileSync(x,'utf8').trim().split('\n').length,last:fs.readFileSync(x,'utf8').trim().split('\n').slice(-2)}))};
fs.writeFileSync(out+`/day-${day}-audit.json`,JSON.stringify(result,null,2));return result;
};
(async()=>{
global.browser=await webkit.connect('ws://[::1]:1760/');
global.context=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:2,colorScheme:'dark'});
global.p=await context.newPage();
p.setDefaultTimeout(6000);p.setDefaultNavigationTimeout(15000);
await p.addInitScript('window.__ORE_BRIDGE = 1768');
await p.addInitScript({path:process.cwd()+'/apps/desktop/scripts/mock/tauri.js'});
await p.goto('http://localhost:1767/');
await p.waitForTimeout(1500);
fs.appendFileSync(out+'/log.md','# Tutor keyboard friction log\n\nOnly keyboard input operates the UI. Option-Tab traverses all controls in this Mac WebKit. Dates move forward with setSystemTime; timers remain live.\n\n');
console.log('READY',JSON.stringify(await snap()));
const rl=readline.createInterface({input:process.stdin,output:process.stdout,terminal:false});
for await(const line of rl){
if(line==='EXIT'){await context.close();await browser.close();process.exit(0);}
try {fs.appendFileSync(out+'/actions.jsonl',JSON.stringify({day,code:line})+'\n');console.log('RESULT',JSON.stringify(await vm.runInThisContext('(async()=>{'+line+'})()')));}
catch(e){console.log('ERROR',e.stack);}
}
})();
