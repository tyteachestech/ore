const {webkit} = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");
const missing = process.argv[2] === "missing";

async function check(context, theme) {
  const page=await context.newPage();
  try {
    page.setDefaultTimeout(4800);
    await page.emulateMedia({colorScheme:theme});
    await page.addInitScript(() => {
      localStorage.clear(); sessionStorage.clear();
      window.__TAURI_INTERNALS__ ??= {convertFileSrc:p=>"/library-file"+p,transformCallback:()=>0,invoke:()=>Promise.reject(new Error("no Tauri here"))};
    });
    await page.goto("http://localhost:2363/");
    await page.locator(".phone-tabs").getByRole("button",{name:"Skills",exact:true}).tap();
    await page.evaluate(async missing => {
      const url = performance.getEntriesByType("resource").map(x=>x.name).find(x=>x.includes("/src/ore.ts"));
      const {ore} = await import(url || "/src/ore.ts");
      const key = missing ? "deleted-skill" : "teaching";
      await ore("notes","--skill=learning","--append=Apply this in [Teaching](ore:skill/"+key+").");
    }, missing);
    await page.locator(".phone-skills section button").filter({hasText:/^Learning/}).first().tap();
    await page.locator(".sh-asks .sh-head").waitFor();
    await page.waitForTimeout(500);
    await page.locator('.sh-name[data-to="Note"]').tap();
    const note=page.locator(".phone-skill-note .note-editor");
    const link=note.locator('a[data-ore-href]').filter({hasText:"Teaching"}).last();
    await link.scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    const shot = stage=>page.screenshot({path:path.join(__dirname,"pine-skill-"+(missing?"missing":"back")+"-"+theme+"-"+stage+".png")});
    await shot("before");
    await link.tap();
    await page.waitForTimeout(550);
    if(!missing) {
      const heading=page.locator(".phone-skill .skill-name");
      await heading.filter({hasText:"Teaching"}).waitFor();
      const back=page.locator(".phone-full:has(.phone-skill) .phone-back");
      console.log(theme,"opened",await heading.innerText(),"Back label",await back.innerText());
      await shot("opened");
      await back.tap();
      await page.waitForTimeout(750);
    }
    await shot("after");
    const result = await page.evaluate(()=>({
      noteStillThere: document.querySelector(".phone-skill-note .note-editor")?.innerText?.includes("Apply this in") ?? false,
      currentTab:document.querySelector(".phone-tabs [aria-current=page]")?.innerText,
      screens:document.querySelectorAll(".phone-full").length,
      error:document.querySelector('[role="alert"],.toast')?.innerText || null,
    }));
    console.log(theme, result);
    return result.noteStillThere;
  } finally {await page.close()}
}
(async () => {
  const browser = await webkit.connect("ws://[::1]:2360/");
  try {
    const context = await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
    try {
      const results = [];
      for(const theme of [process.env.THEME||"light"]) results.push(await check(context,theme));
      assert.deepEqual(results,[true],missing?"A missing skill must leave the current note open":"Back should return to the note that linked to this skill");
    } finally {await context.close()}
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
