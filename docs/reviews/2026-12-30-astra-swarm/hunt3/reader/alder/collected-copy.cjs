// Capture clipboard output in the page so the system clipboard stays untouched.
const {webkit}=require("playwright");
const assert=require("node:assert/strict");
(async()=>{
 const browser=await webkit.connect("ws://[::1]:2800/");
 let ctx;
 try {
   ctx=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:2});
   const p=await ctx.newPage();
   p.setDefaultTimeout(5500);
   await p.addInitScript(()=>{window.__ORE_BRIDGE=2805});
   await p.addInitScript({path:process.cwd()+"/apps/desktop/scripts/mock/tauri.js"});
   await p.goto("http://localhost:2804/");
   await p.getByRole("button",{name:/^All sources/}).click();
   await p.locator("main .row").filter({hasText:"أثر الاختبار"}).first().locator(".row-main > :first-child").click({position:{x:20,y:8}});
   await p.locator(".doc p").filter({hasText:"ممارسة الاسترجاع"}).first().waitFor();
   await p.evaluate(()=>{
     window.copies=[];
     Object.defineProperty(navigator,"clipboard",{value:{
       writeText:async text=>window.copies.push(text),
       write:async items=>window.copies.push(await (await items[0].getType("text/plain")).text())
     }});
   });
   if(!await p.locator(".cp-row").first().isVisible()) await p.keyboard.press("c");
   const rows=p.locator("button.cp-row");
   await rows.nth(1).waitFor();
   await rows.first().focus();
   const results=[];
   for(const direction of ["ArrowDown","ArrowUp"]){
     await p.keyboard.press(direction);
     const row=await p.evaluate(()=>{
       if(!document.activeElement.matches(".cp-row") || window.getSelection()?.toString()) throw Error("Need focused row and no selection");
       return {passage:document.activeElement.querySelector(".cp-text").textContent,note:document.activeElement.querySelector(".cp-note")?.textContent||""};
     });
     await p.keyboard.press("Meta+c");
     await p.waitForFunction(n=>window.copies.length>n,results.length);
     results.push({...row,clipboard:await p.evaluate(()=>window.copies.at(-1))});
   }
   console.log(results);
   assert.ok(results.every(r=>r.clipboard.includes(r.passage)&&r.clipboard.includes(r.note)),"D87 says copy the arrowed highlight with its note and source");
 }finally{await ctx?.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
