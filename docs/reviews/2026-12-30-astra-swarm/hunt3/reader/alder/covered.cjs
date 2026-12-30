// Uses only source viewing, the column eye, and arrows. No clipboard or edits.
const {webkit}=require("playwright"),assert=require("node:assert/strict");
(async()=>{
 const browser=await webkit.connect("ws://[::1]:2800/");
 let ctx;
 try {
   ctx=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:2,colorScheme:process.argv[2]||"light"});
   const p=await ctx.newPage();
   p.setDefaultTimeout(5000);
   await p.addInitScript(()=>{window.__ORE_BRIDGE=2805});
   await p.addInitScript({path:process.cwd()+"/apps/desktop/scripts/mock/tauri.js"});
   await p.goto("http://localhost:2804/");
   await p.getByRole("button",{name:/^All sources/}).click();
   await p.locator("main .row").filter({hasText:"أثر الاختبار"}).first().locator(".row-main > :first-child").click({position:{x:20,y:8}});
   const read=p.locator(".reader-scroll");
   const live=read.locator('[role="status"][aria-live="polite"][aria-atomic="true"]');
   const head=read.locator(".doc th").last();
   await head.hover();
   await head.locator(".col-cover").click();
   const hidden=read.locator("tbody td.covered");
   await hidden.nth(1).waitFor();
   const hiddenAnswers=await hidden.allTextContents();
   const visible=await read.locator(".doc tbody tr:last-child td:first-child").textContent();
   await read.focus();
   const readings=[];
   for(let i=0;i<22;i++){
     await p.keyboard.press("ArrowDown");
     await p.waitForTimeout(60);
     const status=(await live.textContent()).trim();
     if(status!==readings.at(-1))readings.push(status);
   }
   const exposed=readings.filter(text=>hiddenAnswers.includes(text));
   console.log({hiddenAnswers,readings,exposed,stillCovered:await hidden.count(),labels:await hidden.evaluateAll(ts=>ts.map(t=>t.getAttribute("aria-label")))});
   assert.equal(await hidden.count(),2);
   assert.ok(readings.includes(visible),"control, arrows reach the final row");
   assert.equal(exposed.length,0,"a covered value must not be sent to the polite live region until Show");
 } finally {await ctx?.close();await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
