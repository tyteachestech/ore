// node codex-out/newbugs/ash/ask-return.cjs
const {webkit}=require("playwright");
const assert=require("node:assert/strict");
const {execFileSync}=require("node:child_process");
const base=(file)=>execFileSync("git",["show","4e4f32f9b:apps/desktop/src/"+file],{encoding:"utf8"});
assert.match(base("Questions.tsx"), /current === pending \? null : current\);\s+onDone\(true\);/);
assert.match(base("skill/QuestionsView.tsx"), /onDone=\{\(added\) => \(onAsking\(false\),/);
(async()=>{
  const browser=await webkit.connect("ws://[::1]:2800/");
  const ctx=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:2});
  try {
    const p=await ctx.newPage();
    p.setDefaultTimeout(7000);
    await p.addInitScript("window.__ORE_BRIDGE = 2802");
    await p.addInitScript({path:process.cwd()+"/apps/desktop/scripts/mock/tauri.js"});
    if(process.argv[2]==="base") await p.route("**/assets/index-*.js",async route=>{
      const res=await route.fetch(),src=await res.text();
      // Base invokes the close callback on success even after the field detached.
      const body=src.replace(/(Question added.{0,85}?,)\w+\.current&&(?=\(\w+\(\),\w+\?\.\(\)\),)/,"$1");
      assert.notEqual(body.length,src.length);
      await route.fulfill({response:res,body});
    });
    await p.goto("http://localhost:2801/");
    await p.locator(".sidebar .side-main").filter({hasText:"Learning"}).first().click();
    const go=p.locator('.sh-name[data-to="Questions"]');
    const field=p.locator(".q-ask input");
    const results=[];
    for (const mode of ["settled","pending","pending"]) {
      await p.locator('.sh-head button[aria-label="Ask a question"]').first().click();
      await field.fill("Where could spaced retrieval help?");
      await p.evaluate(()=>{
        window.__ORE_HOLD={snippet:["manual"]};
        window.__ORE_REPLY={snippet:{annotation:{id:"mock-test"}}};
      });
      await field.press("Enter");
      await p.waitForFunction(()=>window.__ORE_HELD.includes("snippet"));
      if (mode==="pending") {
        await p.locator(".desk-home").click();
        await go.waitFor();
      }
      await p.evaluate(()=>window.__ORE_RELEASE("snippet"));
      await p.waitForFunction(()=>window.__ORE_PENDING===0);
      if (mode==="settled") {
        await field.waitFor({state:"hidden"});
        await p.locator(".desk-home").click();
      }
      await go.click();
      await p.locator('.desk-pane[data-pane="questions"]').waitFor();
      const result=await p.evaluate(()=>({inputs:document.querySelectorAll(".q-ask input").length,focus:document.activeElement?.getAttribute("aria-label")}));
      console.log(mode, result);
      results.push(result.inputs);
      if (result.inputs) await field.press("Escape");
      await p.locator(".desk-home").click();
    }
    assert.deepEqual(results,[0,0,0],"Questions opened a blank editor without asking");
  } finally {await ctx.close();await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
