// node codex-out/reader/delta/focus.cjs stale|table [dark|light]
const {webkit}=require('playwright');
const mode=process.argv[2]||'stale',colorScheme=process.argv[3]||'light';
const para=Array.from({length:130},(_,i)=>'Passage '+i+'. Keeping the focus on an example helps the learner review the right detail.').join('\n\n');
const table='|'+Array.from({length:20},(_,i)=>'Column'+String(i+1)).join('|')+'|\n|'+ ' --- |'.repeat(20)+'\n|'+Array.from({length:20},(_,i)=>'Value'+String(i+1)).join('|')+'|';
const body=mode==='stale'?para+'\n\n## 算術\n\nFinding new words.':'## 算術\n\n' + table+'\n\n'+para;
async function main(){
 const b=await webkit.connect('ws://[::1]:2800/',{timeout:4000});
 const ctx=await b.newContext({colorScheme,viewport:{width:1280,height:800},deviceScaleFactor:2});
 try{
  const p=await ctx.newPage();p.setDefaultTimeout(5000);
  await p.addInitScript('window.__ORE_BRIDGE = 2805');
  await p.addInitScript({path:process.cwd()+'/apps/desktop/scripts/mock/tauri.js'});
  await p.addInitScript(text=>{
    window.__ORE_REPLY={place:{},opened:{}};
    window.__ORE_EDIT={ls:d=>d?.places?{...d,places:[]}:d,show:d=>({...d,body:text,annotations:[],prequestions:[]})};
    const t=window.__TAURI_INTERNALS__,invoke=t.invoke.bind(t);window.requests=[];
    t.invoke=(cmd,o)=>{
       if(cmd==='ore'&&o.args[0]==='highlight'){window.requests.push(o.args.slice(2));return Promise.reject('Intercepted test highlight');}
       return invoke(cmd,o);
    };
  },body);
  await p.goto('http://localhost:2804/',{waitUntil:'domcontentloaded',timeout:10500});
  await p.locator('.home-source .home-open').first().click();
  await p.locator('.reader-scroll[data-whole] .doc p').first().waitFor({state:'attached'});
  await p.waitForTimeout(580);
  await p.evaluate(mode=>{
    const s=document.querySelector('.reader-scroll');s.focus({preventScroll:true});
    const target=document.querySelector(mode==='table'?'.doc th':'.doc p:nth-of-type(10)');
    s.scrollTop+=target.getBoundingClientRect().top-s.getBoundingClientRect().top-s.clientHeight/3+5;
  },mode);
  await p.waitForTimeout(200);
  async function state(){
    await p.waitForTimeout(90);
    return await p.evaluate(()=>{
      const get=el=>{if(!el)return null;let {left,top,right,bottom}=el.getBoundingClientRect();return [left,top,right,bottom].map(Math.round)};
      const focus=document.querySelector('.reader-scroll > [role=status]').textContent;
      const cell=[...document.querySelectorAll('.doc th')].find(th=>th.textContent===focus);
      return {focus,box:get(document.querySelector('.focus-box')),table:get(document.querySelector('.doc table')),cell:get(cell),reader:get(document.querySelector('.reader-scroll')),dst:get(document.querySelector('.doc h2'))};
    });
  }
  await p.keyboard.press('ArrowDown');
  await p.waitForSelector('.focus-box',{state:'attached'});
  const initial=await state();console.log({initial});
  let end=initial;
  if(mode==='stale'){
    await p.keyboard.press('Meta+f');
    await p.locator('.find-bar input').fill('算術');
    await p.waitForSelector('.find-count:not(.none)');
    await p.waitForTimeout(220);
    await p.keyboard.press('Escape');end=await state();
  }else if(mode==='table'){
    for(let i=1;i<=18;i++){
      await p.keyboard.press('ArrowDown');end=await state();
      if(i===1)console.log('next',end);
      if(end.cell&&end.cell[0]>end.table[2])break;
    }
  }
  console.log({end});
  await p.keyboard.press('h');await p.waitForTimeout(320);
  const writes=await p.evaluate(()=>window.requests);
  console.log('intercepted',writes);
  if(mode==='stale'&&end.box&&end.box[3]<end.reader[1]&&writes.length) process.exitCode=1;
  if(mode==='table'&&end.cell&&end.cell[0]>end.table[2]&&writes.length)process.exitCode=1;
 }finally{await ctx.close();await b.close()}
}
main().catch(e=>{console.error(e);process.exitCode=2});
