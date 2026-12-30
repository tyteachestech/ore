// Same mixed line as the F3204 guard, passed through Reader's actual Markdown renderers.
const {webkit}=require('playwright'), assert=require('node:assert/strict');
const text='الشمس - the sun, a solar letter';
const body='[00:00] '+text+'\n\n[00:30] في دراسة جديدة نقرأ شيئًا.\n\n'+text+'\n\n| '+text+' | Meaning |\n| --- | --- |\n| '+text+' | Test |\n';
(async()=>{
 const b=await webkit.connect('ws://[::1]:2800/',{timeout:5000});
 const ctx=await b.newContext({viewport:{width:1280,height:800},deviceScaleFactor:2});
 const t=setTimeout(()=>ctx.close().catch(()=>{}),48000);
 try {
    const p=await ctx.newPage();
    p.setDefaultTimeout(6000);
    await p.addInitScript('window.__ORE_BRIDGE = 2805');
    await p.addInitScript({path:process.cwd()+'/apps/desktop/scripts/mock/tauri.js'});
    const results=[];
    for (const audio of [false,true]) {
      await p.goto('http://localhost:2804/',{waitUntil:'domcontentloaded',timeout:9500});
      await p.getByRole('button',{name:/^All sources/}).click();
      await p.evaluate(body=>{window.__ORE_EDIT={show:d=>({...d,body,annotations:[]})}},body);
      await p.locator('.row').filter({hasText:audio?'Lecture 4':'أثر الاختبار'}).first().click();
      await p.locator('.reader-scroll[data-whole] .doc table').waitFor();
      await p.waitForTimeout(550);
      const measure=()=>p.evaluate(()=>[...document.querySelectorAll('.doc p, .doc th:first-child, .doc td:first-child')].map(e=>{
        function x(s) {
          const walk=document.createTreeWalker(e,NodeFilter.SHOW_TEXT);
          for(let n;n=walk.nextNode();) {
            const i=n.data.indexOf(s); if(i<0)continue;
            const r=document.createRange();r.setStart(n,i);r.setEnd(n,i+s.length);return r.getClientRects()[0]?.left;
          }
          return null;
        }
        return {tag:e.tagName,stamp:!!e.querySelector('.ts'),dir:e.dir,css:getComputedStyle(e).direction,ar:x('الشمس'),en:x('the sun')};
      }));
      const before=await measure();
      await p.evaluate(()=>{for(const el of document.querySelectorAll('.doc p,.doc th')) if(el.textContent.includes('the sun'))el.dir='ltr'});
      const after=await measure();
      results.push({audio,before,after});
      console.log(JSON.stringify({audio,before,after}));
    }
    assert(results[0].before[2].ar<results[0].before[2].en,'control did not render in expected order');
    assert(results[1].before[0].stamp,'no transcript');
    assert(results.every(({before})=>before.every(({ar,en})=>ar==null || ar<en)),'the same English line reads backwards in recordings or table headings');
 } finally {clearTimeout(t);await ctx.close();await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
