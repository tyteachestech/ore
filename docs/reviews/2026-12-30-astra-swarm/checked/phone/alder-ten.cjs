const { webkit } = require("playwright");
const assert = require("node:assert/strict");
const colorScheme = process.argv[2] ?? "light";
const timeout = setTimeout(() => process.exit(2), 55000);
(async () => {
  const browser = await webkit.connect("ws://[::1]:2360/");
  const context = await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,colorScheme});
  const p = await context.newPage();
  p.setDefaultTimeout(5500);
  const sleep = ms => p.waitForTimeout(ms);
  const shot = label => p.screenshot({path:__dirname+"/alder-ten-"+colorScheme+"-"+label+".png"});
  const runs = async () => p.evaluate(async ()=>{
    const url = performance.getEntriesByType("resource").find(x=>x.name.includes("/src/ore.ts"))?.name;
    const {ore} = await import(url || "/src/ore.ts");
    const rows = await ore("recall-part","teaching","--list");
    return rows.map(x=>[x.id,x.part,x.text,x.at]);
  });
  try {
    await p.addInitScript(()=>{window.__TAURI_INTERNALS__ ??= {convertFileSrc:p=>"/library-file"+p,transformCallback:()=>0,invoke:()=>Promise.reject(new Error("no Tauri here"))}});
    await p.goto("http://localhost:2363/",{waitUntil:"domcontentloaded", timeout:9000});
    await p.getByRole("navigation",{name:"Library"}).getByRole("button",{name:"Skills",exact:true}).tap();
    await p.locator(".phone-skills section button").filter({hasText:"Teaching"}).first().tap();
    await p.locator('.sh-name[data-to="Note"]').tap();
    const note = p.locator(".phone-skill-note [contenteditable=true]").first();
    await note.waitFor();
    await sleep(550);
    await note.tap();
    await p.keyboard.type("## Retrieval");
    await p.keyboard.press("Enter");
    await p.keyboard.type("A short quiz from memory helps a student recall later.");
    await sleep(1400);
    await p.locator(".phone-full:has(.phone-skill) .phone-back").first().tap();
    const week = p.locator(".sh-part").filter({hasText:"Retrieval"}).first();
    await week.waitFor();
    await sleep(750);
    const state = () => p.evaluate(async ()=>{
      const url = performance.getEntriesByType("resource").find(x=>x.name.includes("/src/ore.ts"))?.name;
      const {ore} = await import(url || "/src/ore.ts");
      const rows = await ore("questions","--skill=teaching","--with-status");
      return {
        labels: Array.from(document.querySelectorAll(".phone-sheet"),s=>s.getAttribute("aria-label")),
        focus: document.activeElement.outerHTML.slice(0,130),
        rootInert: document.getElementById("root").inert,
        questions: rows.questions.map(x=>x.text||x.exact),
        typed:document.querySelector(".q-ask input")?.value,
        recall:document.querySelector(".phone-recall-sheet textarea")?.value,
      };
    });
    await p.locator('.sh-note button[aria-label="Recall"]').tap();
    await p.evaluate(()=>window.__ORE_SLOW={"recall-part":4100});
    await p.getByText('Ten minutes, guided',{exact:true}).tap();
    await sleep(400);
    await p.locator('.sh-name[data-to="Questions"]').tap();
    const qs = p.locator('.phone-sheet[aria-label="Questions"]');
    await qs.waitFor();
    await sleep(400);
    await qs.locator('.sheet-head button[aria-label="Ask a question"]').tap();
    const input = qs.getByRole("textbox",{name:"New question"});
    await input.fill("How do I teach");
    await sleep(180);
    const initial = await state();
    console.log("Before reply",initial);
    assert.equal(initial.labels.length,1);
    await shot("before");
    await sleep(4200);
    console.log("After reply",await state());
    await p.keyboard.type(" retrieval?");
    await sleep(600);
    const after = await state();
    console.log("After typing from keyboard",after);
    await shot("after");
    if (after.labels.length > 1) {
      await p.locator('.phone-sheet').last().locator(".sheet-close").tap();
      await sleep(600);
      console.log("After closing top sheet",await state());
      await shot("closed");
    }
    assert.deepEqual(after.labels,["Questions"], "Ten minutes took over Questions after the learner started typing");
  } catch (e) {console.log(await p.locator("body").innerText());throw e}
  finally {
    await context.close();
    await browser.close();
  }
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>clearTimeout(timeout));
