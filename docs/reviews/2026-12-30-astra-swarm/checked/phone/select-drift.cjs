const assert = require("node:assert/strict");
const { webkit } = require("playwright");
const colorScheme = process.argv[2] || "light";
(async () => {
  const browser = await webkit.connect("ws://[::1]:2360/");
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, colorScheme });
  const p = await context.newPage();
  p.setDefaultTimeout(5000);
  const button = (name) => p.getByRole("button", { name, exact: true }).first();
  const settle = () => p.waitForTimeout(450);
  try {
    await p.addInitScript(() => { window.__TAURI_INTERNALS__ ??= {convertFileSrc:p=>"/library-file"+p,transformCallback:()=>0,invoke:()=>Promise.reject(new Error("no Tauri here"))}; });
    await p.goto("http://localhost:2363/", { waitUntil: "domcontentloaded", timeout: 10000 });
    await p.locator(".phone-app").waitFor(); await settle();
    await button("Sources").tap(); await settle();
    await button("Select").tap();
    const rows=p.locator('.phone-sources li > button[aria-pressed]');
    await rows.nth(0).tap(); await rows.nth(1).tap();
    const picked=p.locator(".pick-n");
    assert.equal(await picked.innerText(),"2 picked");
    await settle();
    // One steady hold without drift. Synthetic touch and corresponding touch pointer pair, no manual contextmenu event.
    await rows.first().evaluate(async el => {
      let r=el.getBoundingClientRect(), x=r.x+r.width*.5, y=r.y+r.height*.5, target=document.elementFromPoint(x,y);
      if (!el.contains(target)) throw Error("row covered");
      const t={target, identifier:1, clientX:x, clientY:y};
      const pointer=(name)=>target.dispatchEvent(new PointerEvent(name,{pointerType:"touch",isPrimary:true,pointerId:1,bubbles:true,cancelable:true,clientX:x,clientY:y,buttons:name==="pointerup"?0:1}));
      const touch=(name)=>target.dispatchEvent(Object.assign(new Event(name,{bubbles:true,cancelable:true}),{touches:name==="touchend"?[]:[t],changedTouches:[t]}));
      pointer("pointerdown");touch("touchstart");
      await new Promise(r=>setTimeout(r,100)); x+=1; t.clientX=x; pointer('pointermove'); touch('touchmove'); await new Promise(r=>setTimeout(r,880));
      pointer("pointerup");touch("touchend");
    });
    await settle();
    const opened=await p.locator('[role=menuitem]').allInnerTexts();
    console.log({colorScheme,picked:await picked.innerText(),singleRowMenu:opened});
    await p.screenshot({path:__dirname+"/select-drift-"+colorScheme+".png"});
    assert.deepEqual(opened,[],"Long press must rest while picking [D348].");
  } finally { await context.close(); await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
