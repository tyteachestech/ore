const { webkit } = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");
const base = process.argv[2] === "base";
(async()=>{
  const browser = await webkit.connect("ws://[::1]:2800/");
  const context = await browser.newContext({viewport:{width:1280,height:800}, deviceScaleFactor:2});
  try {
    const p = await context.newPage();
    p.setDefaultTimeout(6500);
    await p.addInitScript("window.__ORE_BRIDGE = 2802");
    await p.addInitScript({path:path.resolve("apps/desktop/scripts/mock/tauri.js")});
    let replacement = false;
    if(base) await p.route("**/assets/index-*.js", async r=>{
      const response = await r.fetch();
      const source = await response.text();
      // Only give Escape the base version's guard. No application file changes.
      const body=source.replace(/if\(([a-zA-Z$]+)\x7c\x7c([a-zA-Z$]+)\.defaultPrevented\x7c\x7c\2\.isComposing\)return;(?=.{0,120}\.tutor.{0,70}finish)/, "if($1)return;");
      replacement = body!==source;
      await r.fulfill({response,body});
    });
    await p.goto("http://localhost:2801/");
    await p.getByRole("button",{name:/^All sources/}).click();
    await p.locator(".row").filter({hasText:"Building Effective Agents"}).first().click();
    await p.evaluate(()=>{window.__ORE_FAIL={"key-points":"Offline"}});
    await p.getByRole("button",{name:"Finish",exact:true}).click();
    const field = p.getByLabel("Free recall");
    await field.waitFor();
    if(base) assert.ok(replacement,"could not restore the base event guard in memory");
    await p.waitForTimeout(600);
    await p.locator(".quiz-close").hover();
    await p.locator(".hint").filter({hasText:"your answers are kept"}).first().waitFor();
    await p.evaluate(()=>window.addEventListener("keydown",e=>{
      if (e.key==="Escape") window.esc={target:e.target.className,defaultPrevented:e.defaultPrevented};
    }, {once:true}));
    await p.keyboard.press("Escape");
    await p.waitForTimeout(300);
    const first=await field.isVisible();
    const hint=await p.locator(".hint:visible").count();
    if (first) await p.keyboard.press("Escape");
    await p.waitForTimeout(300);
    console.log({version:base?"4e4f32f9b guard":"HEAD", esc:await p.evaluate(()=>window.esc), hint, visibleAfterOne:first, visibleAfterTwo:await field.isVisible()});
    assert.equal(first,false,"One Escape closes the hint and Finish");
  } finally {
    await context.close();
    await browser.close();
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
