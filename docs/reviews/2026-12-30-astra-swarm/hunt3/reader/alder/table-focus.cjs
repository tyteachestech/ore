const {webkit}=require("playwright"), assert=require("node:assert/strict");
(async()=>{
 const browser=await webkit.connect("ws://[::1]:2800/");
 let ctx;
 try {
   ctx=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:2,colorScheme:process.argv[2]||'light'});
   const p=await ctx.newPage();
   p.setDefaultTimeout(5000);
   await p.addInitScript(()=>{window.__ORE_BRIDGE=2805});
   await p.addInitScript({path:process.cwd()+"/apps/desktop/scripts/mock/tauri.js"});
   await p.goto("http://localhost:2804/");
   await p.getByRole("button",{name:/^All sources/}).click();
   await p.locator("main .row").filter({hasText:"أثر الاختبار"}).first().locator(".row-main > :first-child").click({position:{x:20,y:8}});
   await p.locator(".doc tbody tr:last-child td").last().waitFor();
   await p.evaluate(()=>{
     const bridge=window.__TAURI_INTERNALS__, invoke=bridge.invoke;
     window.attempts=[];
     window.__ORE_FAIL={highlight:"probe rejected this write"};
     bridge.invoke=(cmd,options)=>{
       if(cmd==="ore"&&options.args[0]==="highlight")window.attempts.push(options.args.find(a=>a.startsWith("--exact="))?.slice(8));
       return invoke(cmd,options);
     };
     document.querySelector(".reader-scroll").focus({preventScroll:true});
   });
   await p.waitForTimeout(300);
   for(let i=0;i<22;i++)await p.keyboard.press("ArrowDown");
   const log=[];
   for(let i=0;i<3;i++){
     if(i)await p.keyboard.press("ArrowUp");
     await p.locator(".focus-box").waitFor();
     await p.waitForTimeout(100);
     const rect=await p.locator(".focus-box").boundingBox();
     const cells=await p.locator(".doc tbody tr:last-child td").evaluateAll((xs,r)=>xs.filter(x=>{
       const c=x.getBoundingClientRect();
       return c.left>=r.x-1&&c.right<=r.x+r.width+1&&c.top>=r.y-1&&c.bottom<=r.y+r.height+1;
     }).map(x=>x.textContent),rect);
     await p.keyboard.press("h");
     await p.waitForFunction(i=>window.attempts.length>i&&!document.querySelector(".popup"),i);
     log.push({box:rect,cells,hSelected:await p.evaluate(()=>window.attempts.at(-1))});
   }
   console.log(log);
   assert.equal(new Set(log.map(l=>l.hSelected)).size,3,"precondition: H targeted the three cells");
   assert.ok(log.every(l=>l.cells.length===1&&l.cells[0]===l.hSelected),"single cell steps should visibly distinguish their targets");
 } finally {await ctx?.close();await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
