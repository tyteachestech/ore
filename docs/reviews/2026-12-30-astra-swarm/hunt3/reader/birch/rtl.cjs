// Exercises the real Reader DOM and both handle positions. Mac saves are reflected in memory.
const {webkit}=require('playwright');
const assert=require('node:assert/strict');
const phone=process.argv.includes('phone'), theme=process.argv.includes('dark')?'dark':'light';
(async()=>{
 const browser=await webkit.connect('ws://[::1]:2800/');
 const ctx=await browser.newContext({colorScheme:theme,deviceScaleFactor:2,...(phone?{viewport:{width:390,height:844},isMobile:true,hasTouch:true}:{viewport:{width:1280,height:800}})});
 try {
   const p=await ctx.newPage();
   p.setDefaultTimeout(6500);
   if(phone) await p.addInitScript('window.__TAURI_INTERNALS__ ??= { convertFileSrc: (p) => "/library-file" + p, transformCallback: () => 0, invoke: () => Promise.reject(new Error("no Tauri here")) }');
   else {
     await p.addInitScript('window.__ORE_BRIDGE=2805');
     await p.addInitScript({path:process.cwd()+'/apps/desktop/scripts/mock/tauri.js'});
     await require("./mock.cjs")(p);
     await p.addInitScript('window.__ORE_REPLY={place:{}};window.__ORE_FAIL={highlight:"mock missing"}; window.__ORE_EDIT={show:d=>({...d,annotations:[]})}');
   }
   await p.goto(phone?'http://localhost:2806/':'http://localhost:2804/',{waitUntil:'domcontentloaded'});
   if(phone) await p.getByRole('navigation',{name:'Library'}).getByRole('button',{name:'Sources',exact:true}).tap();
   else await p.getByRole('button',{name:/^(All sources|Sources)\b/i}).first().click();
   const title=p.getByText('أثر الاختبار:',{exact:false}).first();
   if(phone) await title.tap(); else await title.click();
   const para=p.locator('.doc p').filter({hasText:'ممارسة الاسترجاع'}).first();
   await para.waitFor(); await p.waitForTimeout(680);
   await para.scrollIntoViewIfNeeded();
   const text='ممارسة الاسترجاع';
   await para.evaluate((el,{phone,text})=>{
     const walk=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
     let t;while((t=walk.nextNode())&&!t.data.includes(text)){}
     if(!t)throw new Error(el.outerHTML.slice(0,300));
     const start=t.data.indexOf(text);
     getSelection().setBaseAndExtent(t,start,t,start+text.length);
     window.testRange=getSelection().getRangeAt(0).cloneRange();
     const b=testRange.getBoundingClientRect();
     if(!phone)el.dispatchEvent(new MouseEvent('mouseup',{detail:1,bubbles:true,clientX:b.left,clientY:b.top+4}));
   },{phone,text});
   if(phone)await p.locator('.touch-highlight button.keep').tap();
   const first=p.locator('.grab-edge.start');
   await first.waitFor();
   await p.waitForTimeout(460);
   const data=await p.evaluate(()=>{
      const r=window.testRange;
      const start=r.cloneRange(),end=r.cloneRange();
      start.setEnd(r.startContainer,r.startOffset+1);
      end.setStart(r.endContainer,r.endOffset-1);
      function center(el){const b=el.getBoundingClientRect();return b.left+b.width/2}
      return {passage:document.querySelector('.grab-edge.start').getAttribute('aria-valuetext'),firstLetter:String(start),lastLetter:String(end),
        expectedStart:start.getBoundingClientRect().right, expectedEnd:end.getBoundingClientRect().left,
        start:center(document.querySelector('.grab-edge.start')),end:center(document.querySelector('.grab-edge.end'))};
   });
   console.log({phone,theme,...data});
   assert.equal(data.passage,text);
   assert.ok(Math.abs(data.start-data.expectedStart)<2 && Math.abs(data.end-data.expectedEnd)<2,'The Arabic start knob must be on the right of the first letter and the end on the left of the last letter.');
 }finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
