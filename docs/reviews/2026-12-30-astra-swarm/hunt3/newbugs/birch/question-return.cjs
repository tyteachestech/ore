// Compare current behavior against the old callback's unconditional close on saved.
const {webkit} = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");
const base = process.argv[2]==="base";
(async()=>{
  const browser=await webkit.connect("ws://[::1]:2800/");
  const context=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:2});
  try {
    const page=await context.newPage();
    page.setDefaultTimeout(6000);
    await page.addInitScript("window.__ORE_BRIDGE = 2802");
    await page.addInitScript({path:path.resolve("apps/desktop/scripts/mock/tauri.js")});
    let replaced=false;
    if(base) await page.route("**/src/Questions.tsx*", async route=>{
      const response = await route.fetch(), source = await response.text();
      const body = source.replace(/if\s*\(field\.current\)\s*\{\s*giveBack\(\);\s*onClose\?\.\(\);/, "{ giveBack(); onClose?.();");
      replaced = source!==body;
      await route.fulfill({response,body});
    });
    await page.goto("http://localhost:2801/");
    await page.locator(".sidebar .side-item").filter({hasText:"Learning"}).first().click();
    const link=page.locator('.sh-name[data-to="Questions"]');
    await link.click();
    await page.getByRole("button",{name:"Ask a question"}).first().click();
    const field=page.getByLabel("New question");
    await field.fill("Does reviewing tests before sleep help?");
    if(base) assert.ok(replaced,"could not restore the previous save callback");
    await page.evaluate(()=>{
      window.__ORE_HOLD={snippet:["manual"]};
      window.__ORE_REPLY={snippet:{annotation:{id:"no-library-write"}}};
    });
    await field.press("Enter");
    await page.waitForFunction(()=>window.__ORE_HELD.includes("snippet"));
    await page.locator(".desk-home").click();
    await field.waitFor({state:"hidden"});
    await page.evaluate(()=>window.__ORE_RELEASE("snippet"));
    await page.waitForFunction(()=>window.__ORE_PENDING===0);
    await page.waitForTimeout(500);
    await link.click();
    await page.locator('nav[aria-label="Questions"]').waitFor();
    await page.waitForTimeout(350);
    const state=await page.evaluate(()=>({
      askInputs:document.querySelectorAll(".q-ask input").length,
      focused:document.activeElement?.getAttribute("aria-label") || document.activeElement?.className,
      newQuestionValue:document.querySelector(".q-ask input")?.value
    }));
    console.log({version:base?"4e4f32f9b close callback":"HEAD",...state});
    assert.equal(state.askInputs,0,"Opening the Questions list should not start a new question");
  } finally {
    await context.close();
    await browser.close();
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
