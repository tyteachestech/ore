// A fresh context owns an in-browser snapshot only. Open a source by a phrase in its note,
// replace it in the actual note editor, then return to the same Reading query.
const { webkit } = require("playwright");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const old = execFileSync("git", ["show", "4e4f32f9b:apps/desktop/src/phone/PhoneApp.tsx"], { encoding: "utf8" });
assert.ok(old.includes("const found: Line[] = q ? ranked(mine, q, searchFieldsOf(mine, skills)).map("));
(async () => {
  const browser = await webkit.connect("ws://[::1]:2800/");
  const context = await browser.newContext({ viewport: {width:390,height:844}, hasTouch:true,isMobile:true,reducedMotion:"reduce" });
  const p = await context.newPage();
  p.setDefaultTimeout(6500);
  try {
    await p.addInitScript(() => { window.__TAURI_INTERNALS__ ??= {convertFileSrc:p=>"/library-file"+p,transformCallback:()=>0,invoke:()=>Promise.reject(new Error("no Tauri here"))}; });
    await p.goto("http://localhost:2803/");
    await p.getByRole("navigation",{name:"Library"}).getByRole("button",{name:"Skills",exact:true}).tap();
    await p.locator(".phone-skills section button").filter({hasText:"Learning"}).first().tap();
    await p.locator('.sh-name[data-to="Reading"]').waitFor();
    const q = "quercuswinterleaf";
    const sample = await p.evaluate(async q => {
      const src = name => performance.getEntriesByType("resource").find(x=>x.name.includes("/src/"+name+".ts"))?.name || "/src/"+name+".ts";
      const { ore, searchFieldsOf } = await import(src("ore"));
      const { ranked } = await import(src("match"));
      window.readOre = ore;
      const mine = (await ore("ls","--all")).items.filter(i => i.skills.includes("learning") && !i.archived_at && !i.unavailable);
      const skills = await ore("skills");
      const before = ranked(mine,q,searchFieldsOf(mine,skills)).length;
      const {id, title} = mine.find(i=>i.title.includes("Testing Effect")) || mine[0];
      await ore("notes",id,"--set",q);
      return { id, title, before };
    }, q);
    assert.equal(sample.before, 0);
    console.log("Base metadata matches and source",sample);
    await p.locator('.sh-name[data-to="Reading"]').tap();
    const sheet = p.locator(".phone-sheet");
    await sheet.getByRole("button",{name:"Search sources"}).tap();
    await sheet.locator("input").fill(q);
    const row = sheet.locator("li button").filter({hasText:q});
    await row.first().tap();
    await p.getByRole("button",{name:"Close find"}).tap();
    const edit = p.locator(".mynotes .ProseMirror").first();
    await edit.tap();
    await p.keyboard.press("Meta+a");
    await p.keyboard.insertText("cedar replaced");
    await p.waitForFunction(async id => {
      const d = await window.readOre("notes",id);
      return d.text.includes("cedar replaced") && !d.text.includes("quercuswinterleaf");
    }, sample.id, {polling:250});
    const back = p.locator(".phone-source .phone-back").first();
    await back.tap();
    await back.tap();
    await sheet.waitFor();
    await p.waitForTimeout(800);
    const after = await p.evaluate(async q => (await window.readOre("search","--query="+q,"--sources")).length,q);
    const rows = await row.count();
    console.log("After save & Back", { query: await sheet.locator("input").inputValue(), freshHits:after, visibleRows: rows, text:await sheet.innerText() });
    await sheet.locator("input").fill(q+"z");
    await p.waitForTimeout(350);
    await sheet.locator("input").fill(q);
    await p.waitForTimeout(500);
    console.log("After changing the query and back", await sheet.innerText());
    assert.equal(after,0);
    assert.equal(await row.count(),0);
    assert.equal(rows,0,"Reading retained the deleted name");
  } finally { await context.close(); await browser.close(); }
})().catch(e=>{ console.error(e);process.exitCode=1 });
