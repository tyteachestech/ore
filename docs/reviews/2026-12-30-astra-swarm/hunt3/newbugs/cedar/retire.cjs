// node codex-out/newbugs/cedar/retire.cjs
const { webkit } = require("playwright");
const assert = require("node:assert/strict");
const timer=setTimeout(()=>process.exit(2),50000);
(async()=>{
 const browser=await webkit.connect("ws://[::1]:2800/");
 const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
 try {
  const p=await ctx.newPage();
  p.setDefaultTimeout(5000);
  const button=name=>p.getByRole("button",{name,exact:true}).first();
  await p.addInitScript(()=>{window.__TAURI_INTERNALS__??={convertFileSrc:p=>"/library-file"+p,transformCallback:()=>0,invoke:()=>Promise.reject(new Error("no Tauri here"))};});
  await p.goto("http://localhost:2803/",{waitUntil:"domcontentloaded",timeout:9000});
  await button("Start review").tap();
  await p.locator(".review-card").waitFor();
  const id=await p.locator(".review-card").getAttribute("data-id");
  const read = async () => p.evaluate(async id=>{
    const url=performance.getEntriesByType('resource').map(e=>e.name).find(n=>n.includes('/src/ore.ts'));
    const {ore}=await import(url||'/src/ore.ts');
    const x=await ore('card','show',id);
    const due=await ore("due","--review","--all");
    return {state:x.state,question:x.question,due:due.some(c=>c.id===id)};
  },id);
  const before=await read();
  console.log({id,before});
  assert(before.due);
  await button("No idea").tap();
  await button("Open in source").tap();
  await button("Source actions").tap();
  await p.locator(".action-sheet .pick-row").filter({hasText:"Edit exercises"}).first().tap();
  const box=p.locator(".exercises");
  const row=box.locator(".exercise-row").filter({hasText:before.question}).first();
  await row.scrollIntoViewIfNeeded();
  await p.waitForTimeout(350);
  await row.evaluate(async el=>{
    const box=el.getBoundingClientRect(), t={clientX:box.x+box.width/2,clientY:box.y+box.height/2,target:el,identifier:1};
    for(const type of ["touchstart","touchend"]){
      el.dispatchEvent(Object.assign(new Event(type,{bubbles:true,cancelable:true}),{touches:type==="touchstart"?[t]:[],changedTouches:[t]}));
      if(type==="touchstart")await new Promise(r=>setTimeout(r,620));
    }
  });
  if(before.state==="draft"){
    await p.getByRole("menuitem",{name:"Delete exercise",exact:true}).tap();
    await p.getByRole("menuitem",{name:"Delete this exercise",exact:true}).tap();
  } else await p.getByRole("menuitem",{name:"Retire exercise"}).tap();
  await row.waitFor({state:"detached"});
  await p.waitForTimeout(500);
  const after=await read();
  assert.equal(after.state,"retired");
  assert.equal(after.due,false);
  await box.getByRole("button",{name:"Close"}).tap();
  await p.locator(".phone-source .phone-back").tap();
  await p.locator(".phone-source").waitFor({state:"detached"});
  await p.waitForTimeout(650);
  const now=await p.evaluate(()=>({
    id:document.querySelector(".review-card")?.dataset.id,
    canRate:[...document.querySelectorAll(".review-rate button:not(:disabled)")].map(b=>b.innerText),
    message:document.querySelector(".review-elsewhere")?.innerText
  }));
  console.log({after,now});
  assert(now.id!==id || !now.canRate.length,"Back offered ratings on the exercise just removed in its own source");
 } finally {await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>clearTimeout(timer));
