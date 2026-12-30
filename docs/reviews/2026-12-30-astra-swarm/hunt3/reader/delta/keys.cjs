// node codex-out/reader/delta/keys.cjs [light|dark]
const {webkit}=require("playwright");
const body=Array.from({length:2500},(_,i)=>'Line '+i+' in this source. The spacing of review changes how much we remember.').join('\n\n');
async function main(){
 const b=await webkit.connect('ws://[::1]:2800/',{timeout:4000});
 const ctx=await b.newContext({colorScheme:process.argv[2]||'light',viewport:{width:1280,height:800},deviceScaleFactor:2});
 try{
  const p=await ctx.newPage();p.setDefaultTimeout(6500);
  await p.addInitScript('window.__ORE_BRIDGE = 2805');
  await p.addInitScript({path:process.cwd()+'/apps/desktop/scripts/mock/tauri.js'});
  await p.addInitScript(text=>{
    window.__ORE_HOLD_DRAW=true;
    window.__ORE_REPLY={place:{},opened:{}};
    window.__ORE_EDIT={ls:d=>d?.places?{...d,places:[]}:d,show:d=>({...d,body:text,annotations:[],prequestions:[]})};
  },body);
  await p.goto('http://localhost:2804/',{waitUntil:'domcontentloaded',timeout:10000});
  await p.locator('.home-source .home-open').first().click();
  await p.locator('.doc .slab[data-full]').first().waitFor();
  await p.waitForTimeout(350);
  await p.keyboard.press('Meta+f');
  await p.locator('.find-bar input').waitFor();
  await p.keyboard.type('line 17 i');
  await p.waitForTimeout(240);
  const state=()=>p.evaluate(()=>({undrawn:document.querySelectorAll('.doc .slab:not([data-full])').length,query:document.querySelector('.find-bar input')?.value,focused:document.activeElement?.outerHTML.slice(0,92),count:document.querySelector('.find-count')?.textContent,note:!!document.querySelector('.mynotes-text .ProseMirror')}));
  const before=await state();console.log({before});
  await p.evaluate(()=>window.__ORE_HOLD_DRAW=false);
  await p.waitForSelector('.reader-scroll[data-whole]',{timeout:15000});
  await p.waitForTimeout(300);
  const ready=await state();console.log({ready});
  await p.keyboard.press('n');await p.waitForTimeout(300);
  const after=await state();console.log({after});
  if(before.query!=='line 17 i'||!before.undrawn)throw Error('Setup');
  if(after.query!=='line 17 in')process.exitCode=1;
 }finally{await ctx.close();await b.close()}
}
main().catch(e=>{console.error(e);process.exitCode=2});
