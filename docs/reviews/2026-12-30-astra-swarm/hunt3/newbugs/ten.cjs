const {webkit}=require("playwright");
const assert=require("node:assert/strict");
const {execFileSync}=require("node:child_process");
const old=execFileSync("git",["show","4e4f32f9b:apps/desktop/src/skill/recall-run.tsx"],{encoding:"utf8"});
assert.ok(old.includes('const [ten, setTen] = useHeld<Ten | null>'));
assert.ok(!old.includes('steps.filter('));
assert.ok(old.includes('setTen((t) => t && { ...t, at });'));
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
      // Restore just the base strip membership and direct navigation, leaving all other changes in place.
      const body=src.replace(/(\w+)&&\1\.at!==.try.&&!\w+\?\{\.\.\.\1,steps:\1\.steps\.filter\([^)]+\)\}:\1/,"$1")
        .replace(/\w+!==.try.\|\|\w+&&\w+&&\w+\(\w+\)\|\|\(\w+=.recap.\),/,"");
      assert.ok(src.length-body.length>65 && !body.includes(".steps.filter(e=>e!==`try`)"));
      await route.fulfill({response:res,body});
    });
    await p.goto("http://localhost:2801/");
    const link=p.locator(".sidebar .side-main").filter({hasText:"Learning"}).first();
    await link.waitFor();
    await p.evaluate(()=>{
      const plan={id:"my-test-plan",item:"book",note:"Pause before I answer",status:"open",active:true,point:true,uses:[],ts:"2026-11-14T12:00:00Z",rev:1};
      window.__ORE_REPLY={"recall-part":[],tries:{tries:[plan],warning:null},notes:{text:"## Retrieval\n\nExplain it from memory."}};
      window.__ORE_EDIT={settings: (s)=>({...s,review:{...s.review,ask_plans:true}})};
    });
    await link.click();
    await p.locator(".sh-plan").filter({hasText:"Pause before I answer"}).waitFor();
    await p.locator(".desk-recall:visible").click();
    const btn=name=>p.getByRole("button",{name,exact:true});
    await btn("Ten minutes, guided").click();
    const go=btn("Skip to Your try");
    const words="I counted to three first";
    await go.click();
    const field=p.getByRole("textbox",{name:"What happened"});
    await field.fill(words);
    await p.waitForFunction(()=>localStorage.getItem("ore.try-use-drafts")?.includes("I counted to three first"));
    const before=await p.locator(".ten-seg").count();
    await btn("Back to Recall a part").click();
    await p.locator(".part-recall textarea").first().waitFor();
    const after=await p.locator(".ten-seg").count();
    console.log({before,after,returnButtons:await go.count(),draftKept:await p.evaluate(()=>localStorage.getItem("ore.try-use-drafts")?.includes("I counted to three first"))});
    assert.equal(await go.count(),1,"The open, unfinished reflection has no way back in the same Ten minutes session");
    await go.click();
    assert.equal(await field.inputValue(),words);
  } finally {await ctx.close();await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
