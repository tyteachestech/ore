// node codex-out/newbugs/cedar/review-wait.cjs
const { webkit } = require("playwright");
const assert = require("node:assert/strict");
const timer = setTimeout(()=>process.exit(2),50000);
(async()=>{
 const browser=await webkit.connect("ws://[::1]:2800/");
 const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
 try {
  for(const colorScheme of ["light","dark"]){
   const p=await ctx.newPage();
   await p.emulateMedia({colorScheme});
   p.setDefaultTimeout(5200);
   await p.addInitScript(()=>{
    window.__TAURI_INTERNALS__ ??= {convertFileSrc:p=>"/library-file"+p,transformCallback:()=>0,invoke:()=>Promise.reject(new Error("no Tauri here"))};
    localStorage.setItem("ore-phone-place",JSON.stringify({tab:"sources",skill:null,openId:null,review:null}));
    localStorage.removeItem("ore.today");
    const held=new Promise(resolve=>window.releaseToday=resolve);
    window.__ORE_SLOW={get today(){window.waitingOnToday=true;return held;}};
   });
   await p.goto("http://localhost:2803/",{waitUntil:"domcontentloaded",timeout:8500});
   await p.locator(".phone-sources li button").first().waitFor();
   await p.locator(".phone-tabs [aria-label=Search]").tap();
   await p.locator("[cmdk-input]").fill("Start review");
   await p.getByRole("option",{name:"Start review"}).tap();
   await p.waitForFunction(()=>window.waitingOnToday);
   await p.waitForTimeout(2300); // The project's two-second silent wait check, not a speed measurement.
   const during=await p.evaluate(()=>({
     review:JSON.parse(localStorage.getItem("ore-phone-place")).review,
     indicators:[...document.querySelectorAll(".working,.toast,[role=dialog],[aria-busy=true]")].filter(e=>e.getClientRects().length).map(e=>e.innerText),
     visibleList:!!document.querySelector(".phone-sources li button")?.getClientRects().length,
   }));
   await p.evaluate(()=>window.releaseToday());
   await p.locator('[role=dialog]').first().waitFor();
   const after=await p.locator('[role=dialog]').first().getAttribute("aria-label");
   console.log({colorScheme,during,after});
   failures += !during.indicators.length && !during.review ? 1 : 0;
   await p.close();
  }
  assert.equal(failures,0,"Start review gave no sign it was starting while today was pending");
 } finally {await ctx.close();await browser.close();}
})().catch(e=>{console.error(e); process.exitCode=1;}).finally(()=>clearTimeout(timer));
let failures=0;
