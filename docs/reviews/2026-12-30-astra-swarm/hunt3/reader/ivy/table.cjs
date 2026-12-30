// node codex-out/reader/ivy/table.cjs [phone|mac]
// Same wide Arabic/English tables. Phone uses Add text. Mac substitutes Markdown in the mock bridge's show reply only.
const {webkit}=require('playwright'),assert=require('node:assert/strict');
const phone=process.argv[2]==='phone';
const numbers=Array.from({length:12},(_,i)=> 2010+i);
function table(term) {
  return '| '+[term,...numbers].join(' | ')+' |\n|'+[term,...numbers].map(()=>'---').join('|')+'|\n'+
    ['القاهرة','بيروت','دبي'].map((city,i)=>'| '+[city,...numbers.map(x=>x*3+i)].join(' | ')+' |').join('\n');
}
const body='أعداد الزوار\n\n'+table('المدينة')+'\n\n'+table('City')+'\n';
(async()=>{
 const browser=await webkit.connect('ws://[::1]:2800/',{timeout:5000});
 const ctx=await browser.newContext({viewport:phone?{width:390,height:844}:{width:1280,height:800},deviceScaleFactor:2,hasTouch:phone,isMobile:phone});
 const t=setTimeout(()=>ctx.close().catch(()=>{}),48000);
 try {
   const p=await ctx.newPage();
   p.setDefaultTimeout(8000);
   if(phone)await p.addInitScript('window.__TAURI_INTERNALS__ ??= { convertFileSrc: (p) => "/library-file" + p, transformCallback: () => 0, invoke: () => Promise.reject(new Error("no Tauri here")) }');
   else {
     await p.addInitScript('window.__ORE_BRIDGE = 2805');
     await p.addInitScript({path:process.cwd()+'/apps/desktop/scripts/mock/tauri.js'});
   }
   await p.goto('http://localhost:'+(phone?2806:2804)+'/',{waitUntil:'domcontentloaded',timeout:11500});
   if(phone) {
      await p.getByRole('button',{name:'Add a source',exact:true}).last().tap();
      await p.locator('.add-link .field').fill(body);
      await p.locator('.add-link .field').press('Enter');
   } else {
      await p.getByRole('button',{name:/^All sources/}).click();
      await p.evaluate(body=>{window.__ORE_EDIT={show:d=>({...d,body,annotations:[]})}},body);
      await p.locator('.row').filter({hasText:'أثر الاختبار'}).first().click();
   }
   await p.locator('.reader-scroll[data-whole] .doc table').nth(1).waitFor();
   await p.waitForTimeout(600);
   const measure=async()=>p.evaluate(async()=>{
      const result=[];
      for (const el of document.querySelectorAll('.doc table')) {
        el.scrollIntoView({block:'center', behavior:'instant'});
        const rtl=getComputedStyle(el).direction==='rtl';
        const r=el.getBoundingClientRect(),td=el.querySelector('tbody td');
        const get=()=>{
          const a=td.getBoundingClientRect();
          return {scroll:el.scrollLeft,table:[r.left,r.right],label:[a.left,a.right],visible:Math.max(0,Math.min(r.right,a.right)-Math.max(r.left,a.left)),width:a.width};
        };
        el.scrollLeft=0; const start=get();
        el.scrollLeft=rtl?-el.scrollWidth:el.scrollWidth;
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        result.push({rtl,start,end:get()});
      }
      return result;
   });
   const before=await measure();
   const patch=await p.addStyleTag({content:'.doc table:dir(rtl) tr > :first-child {left:auto; right:0}'});
   const after=await measure();
   console.log(JSON.stringify({phone,before,after},null,2));
   await patch.evaluate(e=>e.remove());
   assert(before[0].rtl&&!before[1].rtl&&before[0].end.scroll<-100&&before[1].end.scroll>100,'need two overflowing tables with opposite directions');
   assert.equal(before[1].end.visible,before[1].end.width,'control');
   assert.equal(before[0].end.visible,before[0].end.width,'the Arabic table scrolled its row label out of view');
 } finally {clearTimeout(t);await ctx.close();await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
