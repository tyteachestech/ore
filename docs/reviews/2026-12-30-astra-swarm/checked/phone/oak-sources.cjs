const assert = require("node:assert/strict");
const { webkit } = require("playwright");
const colorScheme = process.argv[2] || "light";
(async () => {
  const browser = await webkit.connect("ws://[::1]:2360/");
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, colorScheme });
  const p = await context.newPage();
  p.setDefaultTimeout(5500);
  const button = (name) => p.getByRole("button", { name, exact: true }).first();
  const wait = (ms=550) => p.waitForTimeout(ms);
  const list=()=>p.locator(".phone-root main.phone-page");
  const state=()=>p.evaluate(()=>({
    selected:document.querySelector(".phone-which [aria-pressed=true]")?.textContent,
    scroll:document.querySelector(".phone-root main.phone-page")?.scrollTop,
    row:document.elementFromPoint(170,280)?.closest("li")?.innerText,
    open:document.querySelector(".phone-reader .doc-head h1")?.innerText,
    place:JSON.parse(localStorage.getItem("ore-phone-place")),
  }));
  const shot=(tag)=>p.screenshot({path:__dirname+"/oak-sources-"+tag+"-"+colorScheme+".png"});
  try {
    await p.addInitScript(() => { window.__TAURI_INTERNALS__ ??= {convertFileSrc:p=>"/library-file"+p,transformCallback:()=>0,invoke:()=>Promise.reject(new Error("no Tauri here"))}; });
    await p.goto("http://localhost:2363/", { waitUntil:"domcontentloaded",timeout:10000 });
    await p.locator(".phone-app").waitFor();await wait();
    await button("Sources").tap();await p.locator(".phone-which").waitFor();
    const done=p.locator(".phone-which button").filter({hasText:"Done"});
    await done.tap(); await wait();
    await list().evaluate(el=>el.scrollTop=1080);await wait();
    const before=await state();await shot("before");
    assert.equal(before.selected,"Done");
    await p.reload({waitUntil:"domcontentloaded",timeout:10000});
    await p.locator(".phone-which").waitFor();await wait(900);
    const resumed=await state();await shot("resumed");
    console.log({before,resumed});
    // Hold the Sources reread that follows adding a text until after the user leaves To read for Done.
    await list().evaluate(el=>el.scrollTop=0);await wait();
    await p.locator(".phone-which button").filter({hasText:"To read"}).tap();
    await button("Add a source").tap(); await p.locator(".add-link .field").fill("Interruption probe\n\nThis source was added from To read.");
    await p.evaluate(()=>{window.__ORE_SLOW={ls:new Promise(r=>{window.resume=r;})}});
    await p.locator(".add-link button[type=submit]").tap();
    await p.locator(".add-link").waitFor({state:"detached"});
    await done.tap();await wait();
    const moved=await state();await shot("moved");
    await p.evaluate(()=>{window.resume();window.__ORE_SLOW={}});
    await p.locator(".toast").filter({hasText:"Interruption probe"}).first().waitFor();
    await wait(850);
    const landed=await state();await shot("landed");
    console.log({moved,landed});
    assert.deepEqual([resumed.selected,landed.open],["Done",undefined],"Done should remain selected through reload and in front after a late Add finishes.");
  } finally { await context.close();await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
