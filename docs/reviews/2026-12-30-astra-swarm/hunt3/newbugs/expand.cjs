// Double-tap a group while its extra matches are held. Use a phone-page snapshot only.
const { webkit } = require("playwright");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { readFileSync } = require("node:fs");
const old = execFileSync("git", ["show", "4e4f32f9b:apps/desktop/src/Palette.tsx"], { encoding: "utf8" });
assert.ok(old.includes('...(PHONE ? ["--limit", "500"] : ["--fold"])'));
assert.ok(old.includes("const placesOf = (l: Hit[]) => l[0]!.matches ?? l.length;"));
assert.ok(old.includes("if (l.length < placesOf(l)) {"));
assert.ok(readFileSync("apps/desktop/src/Palette.tsx","utf8").includes("if (l.length < placesOf(l)) {"));
(async () => {
  const browser = await webkit.connect("ws://[::1]:2800/");
  const context = await browser.newContext({ viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:"reduce" });
  const p = await context.newPage();
  p.setDefaultTimeout(5000);
  try {
    await p.addInitScript(() => { window.__TAURI_INTERNALS__ ??= {convertFileSrc:p=>"/library-file"+p,transformCallback:()=>0,invoke:()=>Promise.reject(new Error("no Tauri here"))}; });
    const base=process.argv[2]==='base';
    let swapped=false;
    if(base) await p.route(/\/src\/Palette\.tsx(?:\?.*)?$/,async route=>{
      const response=await route.fetch(), src=await response.text();
      // Restore just the original phone request, which returns every matching place.
      const body=src.replace(/oreWith\(\s*recentIds,\s*"search",[\s\S]*?\)\.then\(/, 'oreWith(null, "search", opt("query", query), "--limit", "500").then(');
      swapped=body!==src;
      await route.fulfill({response,body});
    });
    await p.goto("http://localhost:2803/");
    await p.locator('.phone-tabs [aria-label="Search"]').tap();
    assert.equal(swapped,base); const q = "strengthens the route back";
    const control = await p.evaluate(async q => {
      const url = performance.getEntriesByType("resource").find(x=>x.name.includes("/src/ore.ts"))?.name;
      const { ore } = await import(url || "/src/ore.ts");
      const rows = await ore("search","--query="+q,"--limit","500");
      const item = rows.find(h=>h.kind==="item").item;
      await ore("notes",item,"--set",q+" after a holiday");
      const old = (await ore("search","--query="+q,"--limit","500")).filter(h=>h.item===item);
      const fold = (await ore("search","--query="+q,"--fold")).find(h=>h.item===item);
      return {rawPlaces:old.length,baseNeedsRead:old.length < (old[0].matches ?? old.length),newNeedsRead: 1 < fold.matches};
    }, q);
    assert.deepEqual([control.baseNeedsRead,control.newNeedsRead],[false,true]);
    await p.locator("[cmdk-input]").fill(q);
    const more = p.locator(".palette-more").first();
    await more.waitFor();
    await p.waitForFunction(()=>!window.__ORE_PENDING);
    await p.evaluate(()=>{window.__ORE_SLOW={search:new Promise(done=>window.release=done)};});
    const state = () => more.evaluate(e=>({ expanded:e.getAttribute("aria-expanded"), under:document.querySelectorAll(".palette-hit.under").length, pending:window.__ORE_PENDING, feedback:document.querySelector(".panel [aria-busy=true], .panel .working, .panel [role=status]")?.textContent || null, label:e.getAttribute("aria-label") }));
    await more.tap();
    await p.waitForTimeout(2200);
    const first = await state();
    await more.tap();
    await p.waitForTimeout(120);
    const second = await state();
    await p.evaluate(()=>{window.__ORE_SLOW={};window.release()});
    await p.waitForFunction(()=>!window.__ORE_PENDING);
    await p.waitForTimeout(250);
    const final = await state();
    console.log({control,first,second,final});
    assert.equal(final.expanded,"false","two presses should return the group to closed");
  } finally { await context.close(); await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
