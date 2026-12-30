const {webkit}=require('playwright');
const assert=require('node:assert/strict');
const theme=process.argv.includes('dark')?'dark':'light';
(async()=>{
 const browser=await webkit.connect("ws://[::1]:2360/");
 const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,colorScheme:theme});
 try {
   const p=await ctx.newPage();
   p.setDefaultTimeout(4400);
   await p.addInitScript('window.__TAURI_INTERNALS__ ??= {convertFileSrc: (p) => "/library-file" + p,transformCallback:()=>0,invoke:()=>Promise.reject(new Error("no Tauri here"))}');
   await p.goto('http://localhost:2363/',{waitUntil:'domcontentloaded',timeout:10000});
   await p.getByRole('button',{name:'Add a source',exact:true}).first().tap();
   await p.locator('.add-link .field').fill('Better examples\n\nDraw an example from yesterday’s discussion, then decide what you will try before your next meeting.');
   await p.locator('.add-link').getByRole('button',{name:'Add',exact:true}).tap();
   const para=p.locator('.doc p').filter({hasText:'Draw an example'}).first();
   await para.waitFor();
   await p.waitForTimeout(650);
   const bar=p.locator('.touch-highlight');
   const results=[];
   for(const size of ['regular','largest','trial']){
     await p.evaluate(size=>{
       getSelection().removeAllRanges();
       document.documentElement.style.setProperty('--type',size==='regular'?'1':'1.647');
     },size);
     if(size==='trial')await p.addStyleTag({content:'.phone .touch-highlight { width:calc(100vw - 16px) } .phone .touch-highlight button { font-size:min(calc(13px * var(--type,1)),3.45vw); padding-inline:2px; gap:2px } .phone .touch-highlight button svg { flex:none }'});
     await p.waitForTimeout(300);
     await para.evaluate(el=>{
       const t=document.createTreeWalker(el,NodeFilter.SHOW_TEXT).nextNode();
       getSelection().setBaseAndExtent(t,0,t,15);
     });
     await bar.waitFor();
     await p.waitForTimeout(360);
     const geometry=await bar.locator('button').evaluateAll(buttons=>buttons.map(b=>{
       const t=[...b.childNodes].find(n=>n.nodeType===Node.TEXT_NODE&&n.textContent.trim());
       const r=document.createRange();r.selectNodeContents(t);
       const bb=b.getBoundingClientRect(),tb=r.getBoundingClientRect(),ib=b.querySelector('svg').getBoundingClientRect();
       const hit=x=>document.elementFromPoint(x,tb.y+tb.height/2)?.closest('button')?.innerText;
       return {name:b.innerText,textLeft:Math.round(tb.left),textRight:Math.round(tb.right),left:Math.round(bb.left),right:Math.round(bb.right),icon:Math.round(ib.width),atStart:hit(tb.left+1),atEnd:hit(tb.right-1)};
     }));
     console.log(size);console.table(geometry);results.push({size,geometry});
     await p.screenshot({path:__dirname+'/ash-highlight-'+theme+'-'+size+'.png'});
   }
   const button=bar.locator('button.card');
   await button.evaluate(el=>el.click());
   await p.waitForTimeout(500);
   const clicked=await p.locator('.popup .field').count();
   if(!clicked&&await button.count())await button.tap();
   await p.waitForTimeout(400);
   const field=p.locator('.popup .field').first();
   console.log({afterProgrammaticClick:clicked,afterTouch:await field.count()});
   await field.fill('試してみる');
   const key=await field.evaluate(el=>{
     const e=new KeyboardEvent('keydown',{key:'Enter',code:'Enter',isComposing:false,cancelable:true,bubbles:true});
     Object.defineProperty(e,'keyCode',{value:229});
     el.dispatchEvent(e);return {key:e.key,code:e.keyCode,composing:e.isComposing,prevented:e.defaultPrevented};
   });
   await p.waitForTimeout(400);
   console.log({key,fieldStillOpen:await field.count()});
   const problems=results.find(x=>x.size==='largest').geometry.filter(v=>v.atStart!==v.name||v.atEnd!==v.name||v.icon<10);
   assert.deepEqual(problems,[],'Each visible label must activate its own button and keep its icon.');
   assert.ok(await field.count(),'IME confirmation must keep the highlight note open.');
 } finally {await ctx.close();await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
