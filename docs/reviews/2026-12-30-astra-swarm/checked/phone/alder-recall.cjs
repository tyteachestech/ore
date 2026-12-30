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
  const shot = label => p.screenshot({path:__dirname+"/alder-recall-"+colorScheme+"-"+label+".png"});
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
    const sheet = p.locator(".phone-recall-sheet .phone-sheet");
    const write = sheet.locator("textarea");
    const submit = sheet.getByRole("button",{name:"I had them all"});
    const compare = sheet.getByRole("button",{name:/Compare with my note/});
    const close = sheet.getByRole("button",{name:"Close",exact:true});
    const phrase = "A quiz from memory helps the student recall later.";
    const open = async () => {await week.tap(); await write.waitFor(); await sleep(450)};
    const saved = async () => {
      await sheet.locator(".part-verdict").filter({hasText:"Nothing left out."}).waitFor();
      await sleep(350);
    };
    const exit = async () => {await close.tap(); await sheet.waitFor({state:"detached"}); await sleep(450);};
    console.log("before",await runs());
    await open();
    await write.fill(phrase); await compare.tap(); await submit.tap();
    await saved(); await exit();
    await open();
    console.log("normal save",await runs(),"reopened",JSON.stringify(await write.inputValue()));
    assert.equal(await write.inputValue(),"","A completed comparison starts empty on the next visit");
    await write.fill(phrase+" Even a short quiz works."); await compare.tap();
    await p.evaluate(()=>window.__ORE_SLOW={"recall-part":2100});
    await submit.tap();
    await sleep(200);
    assert.equal(await submit.isDisabled(), true, "Waiting for the marks to save");
    await shot("saving");
    await exit();
    await p.evaluate(()=>window.__ORE_SLOW={});
    await sleep(2300);
    const after = await runs();
    console.log("delayed save", after);
    await open();
    const restored = await write.inputValue();
    console.log("reopened",JSON.stringify(restored));
    await shot("reopened");
    if (restored) {
      assert.equal(restored, after.at(-1)[2],"Same answer as the completed comparison");
      await compare.tap(); await submit.tap();
      await saved();
      console.log("resubmission",await runs());
    }
    assert.equal(restored, "", "A completed comparison reappeared as an unfinished answer");
  } finally {
    await context.close();
    await browser.close();
  }
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>clearTimeout(timeout));
