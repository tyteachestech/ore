// Each trial uses a fresh iPhone page. No seed or filesystem edits. Reader actions persist only in that page.
const {webkit} = require('playwright');
const assert = require('node:assert/strict');
const quote='لأننا لم نحاول استرجاعه', extended='القصير: لأننا لم نحاول استرجاعه';
const note='جرّب هذا غدًا ✅';
async function trial(ctx, delayed) {
 const p=await ctx.newPage();
 try {
   p.setDefaultTimeout(6000);
   await p.addInitScript('window.__TAURI_INTERNALS__ ??= { convertFileSrc: (p) => "/library-file" + p, transformCallback: () => 0, invoke: () => Promise.reject(new Error("no Tauri here")) }');
   await p.goto('http://localhost:2806/',{timeout:9500,waitUntil:'domcontentloaded'});
   await p.getByRole('navigation',{name:'Library'}).getByRole('button',{name:'Sources',exact:true}).tap();
   const rows=p.locator('.phone-sources li button');
   const row=rows.filter({hasText:'بودكاست'}).first();
   await rows.first().waitFor();
   if (!await row.count()) await p.locator('.phone-which button[aria-pressed=false]').tap();
   async function open() {
     await row.tap();
     await p.locator('.phone-source .reader-scroll[data-whole]').waitFor();
     await p.waitForTimeout(550);
   }
   const marks=()=>p.evaluate(()=>[...(CSS.highlights.get('hl-keep')||[])].map(r=>r.toString()));
   const field=p.locator('.popup textarea[data-field=keep]');
   async function pick(phrase) {
     await p.evaluate(phrase=>{
       const walk=document.createTreeWalker(document.querySelector('.phone-source .doc'),NodeFilter.SHOW_TEXT);
       for(let n;n=walk.nextNode();) {
         const off=n.data.indexOf(phrase);
         if(off<0)continue;
         getSelection().setBaseAndExtent(n,off,n,off+phrase.length);
         return;
       }
       throw Error('phrase missing');
     },phrase);
     await p.locator('.touch-highlight .keep').tap();
     await field.waitFor();
     await p.waitForTimeout(500);
     return field.inputValue();
   }
   await open();
   const before=await marks();
   assert(before.some(x=>x.includes(quote)));
   const originalNote=await pick(quote);
   assert.equal(originalNote,note);
   await p.keyboard.press('Escape');
   await field.waitFor({state:'detached'});
   if(delayed) await p.evaluate(()=>{
      window.__ORE_SLOW={highlight:new Promise(resolve=>window.releaseHighlight=resolve)};
   });
   const inPopup=await pick(extended);
   console.log({delayed, originalNote, before, inPopup, resized:await marks()});
   if(delayed)assert.equal(inPopup,'');
   else assert.equal(inPopup,note);
   await p.locator('.popup [aria-label="Play from here"]').tap();
   await p.locator('.popup').waitFor({state:'detached'});
   if(delayed) await p.evaluate(()=>window.releaseHighlight());
   await p.waitForTimeout(750);
   const played=await marks();
   const time=await p.locator('.player .time').first().innerText();
   await p.locator('.phone-source .phone-back').tap();
   await p.locator('.phone-source').waitFor({state:'detached'});
   await open();
   const reopened=await marks();
   const stored=await p.evaluate(async()=>{const {run}=await import("/src/phone/core.ts");const row=(await run(["ls","--json"],null)).find(a=>a.title.startsWith("بودكاست"));return (await run(["show",row.id,"--annotations","--json"],null)).annotations.map(a=>({status:a.status,note:a.note}));});console.log({stored});
   const count=await p.locator('.phone-tools .collected-chip').count();
   const retained=reopened.some(x=>x.includes(quote));
   const savedNote=retained?await pick(quote):null;
   console.log({delayed,time,played,reopened,count,savedNote});
   return savedNote===note;
 } finally { await p.close() }
}
(async()=>{
 const b=await webkit.connect('ws://[::1]:2800/',{timeout:5000});
 const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2,reducedMotion:'reduce'});
 const limit=setTimeout(()=>ctx.close().catch(()=>{}),48000);
 try {
   const results=[];
   for(const delayed of [process.argv[2]!=="control"]) results.push(await trial(ctx,delayed));
   console.log({retained:results});
   assert(results.every(Boolean),'Play from here erased the saved annotation with its Arabic note');
 } finally {clearTimeout(limit);await ctx.close();await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
