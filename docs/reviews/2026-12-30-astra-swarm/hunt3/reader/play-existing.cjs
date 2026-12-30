// One phone page per trial. No bridge writes, seeded phone data is local to that page.
const { webkit } = require('playwright');
const assert = require('node:assert/strict');
const old = 'the memory gets stronger';
const grown = 'out of memory, the memory gets stronger';
async function trial(ctx, extend) {
 const p = await ctx.newPage();
 try {
   p.setDefaultTimeout(5200);
   await p.addInitScript('window.__TAURI_INTERNALS__ ??= { convertFileSrc: (p) => "/library-file" + p, transformCallback: () => 0, invoke: () => Promise.reject(new Error("no Tauri here")) }');
   await p.goto('http://localhost:2806/',{timeout:9500, waitUntil:'domcontentloaded'});
   await p.getByRole('navigation',{name:'Library'}).getByRole('button',{name:'Sources',exact:true}).tap();
   const rows=p.locator('.phone-sources li button');
   const row = rows.filter({hasText:'Lecture 4'}).first();
   await rows.first().waitFor();
   if (!await row.count()) await p.locator('.phone-which button[aria-pressed=false]').tap();
   async function open() {
     await row.tap();
     await p.locator('.phone-source .reader-scroll[data-whole]').waitFor();
     await p.waitForTimeout(550);
   }
   const marks=()=>p.evaluate(()=>[...(CSS.highlights.get('hl-keep')||[])].map(r=>r.toString()));
   await open();
   const before=await marks();
   assert(before.some(x=>x.includes(old)), 'missing seeded mark: '+JSON.stringify(before));
   await p.evaluate(phrase=>{
     const walk=document.createTreeWalker(document.querySelector('.phone-source .doc'),NodeFilter.SHOW_TEXT);
     for(let n;n=walk.nextNode();) {
       const off=n.data.indexOf(phrase);
       if(off===-1) continue;
       getSelection().setBaseAndExtent(n,off,n,off+phrase.length);
       return;
     }
     throw Error('text missing');
   }, extend ? grown : old);
   await p.locator('.touch-highlight .keep').tap();
   await p.locator('.popup textarea').first().waitFor();
   await p.waitForTimeout(650);
   const now=await marks();
   console.log({extend,before,now});
   assert.equal(now.length,before.length,'a second independent highlight was made');
   assert(now.some(x=>x.includes(extend?grown:old)),'selection was not applied');
   await p.locator('.popup [aria-label="Play from here"]').tap();
   await p.locator('.popup').waitFor({state:'detached'});
   await p.waitForTimeout(500);
   const played=await marks();
   const time=await p.locator('.player .time').first().innerText();
   await p.locator('.phone-source .phone-back').tap();
   await p.locator('.phone-source').waitFor({state:'detached'});
   await open();
   const reopened=await marks();
   console.log({extend,time,played,reopened});
   return reopened.some(x=>x.includes(old));
 } finally { await p.close() }
}
(async()=>{
 const b=await webkit.connect('ws://[::1]:2800/',{timeout:5000});
 const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2,reducedMotion:'reduce'});
 const limit=setTimeout(()=>ctx.close().catch(()=>{}),47500);
 try {
   const results=[];
   for(const extend of [process.argv[2]!=="control"]) results.push(await trial(ctx,extend));
   console.log({retained:results});
   assert(results.every(Boolean),'Play from here erased a saved highlight');
 } finally {clearTimeout(limit);await ctx.close();await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
