const { webkit } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  const browser = await webkit.connect("ws://[::1]:2360/");
  const method=process.argv[2] ?? "keyboard", mode=process.argv[3] ?? "light";
  const ctx = await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,colorScheme:mode});
  try {
    const p = await ctx.newPage();
    p.setDefaultTimeout(4300);
    const wait = ms=>p.waitForTimeout(ms);
    const shot = what => p.screenshot({path:__dirname+"/elm-"+method+"-"+mode+"-"+what+".png"});
    const button = name => p.getByRole("button", {name,exact:true}).first();
    await p.addInitScript(() => { window.__TAURI_INTERNALS__ ??= {convertFileSrc:p=>"/library-file"+p,transformCallback:()=>0,invoke:()=>Promise.reject(new Error("no Tauri here"))} });
    await p.goto("http://localhost:2363/", {waitUntil:"domcontentloaded",timeout:7000});
    await p.locator(".phone-app").waitFor();
    await wait(550);
    await button("Skills").tap();
    await p.locator(".phone-skills section button").filter({hasText:"Teaching"}).first().tap();
    await p.locator('.sh-name[data-to="Note"]').tap();
    const note=p.locator('.phone-skill-note [contenteditable=true]').first();
    await note.tap();
    await p.keyboard.press('Meta+ArrowDown');
    if((await note.innerText()).trim())await p.keyboard.press('Enter');
    await p.keyboard.type('## Retrieval');
    await p.keyboard.press('Enter');
    await p.keyboard.type('Ask for an explanation before giving feedback.');
    await wait(1400);
    console.log("note",await note.innerText());
    await note.evaluate(e=>e.blur());
    await wait(450);
    if(method.startsWith("keyboard") && method!=="keyboard-normal") await p.addStyleTag({content:'html.phone{--type:1.647 !important}'});
    await button("Recall Retrieval from memory").tap();
    const answer=p.locator('.phone-sheet .part-recall textarea');
    await answer.tap();
    const wording='Recall the material before reading it again.';
    await answer.fill(method.startsWith("keyboard") ? (wording+' ').repeat(8) : wording);
    await wait(450);
    const compare=p.locator('.phone-sheet .part-acts .pill-btn').first();
    if(method.startsWith("keyboard")){
      await p.evaluate(()=>{
        const vv=visualViewport, full=innerHeight;
        Object.defineProperty(vv,'height',{configurable:true,get:()=>full-330});
        vv.dispatchEvent(new Event('resize'));
      });
      await p.addStyleTag({content:'body::after {content:"Simulated keyboard · 330 pt"; position:fixed; inset:auto 0 0; height:var(--keyboard); background:#898989; color:white; text-align:center; z-index:99999; pointer-events:none}'});
      const measure=async label=>{
        await wait(500);
        await p.locator('.phone-sheet .sheet-body').evaluate(e=>e.scrollTop=e.scrollHeight);
        await wait(180);
        const result=await p.evaluate(()=>{
          const body=document.querySelector('.phone-sheet .sheet-body');
          const rect=sel=>document.querySelector('.phone-sheet '+sel).getBoundingClientRect();
          return {type:getComputedStyle(document.documentElement).getPropertyValue('--type'),focused:document.activeElement.tagName,keyboard:getComputedStyle(document.documentElement).getPropertyValue('--keyboard'), visibleBottom:visualViewport.height, fieldBottom:rect('textarea').bottom, compareTop:rect('.part-acts button').top, compareBottom:rect('.part-acts button').bottom,scroll:body.scrollTop,scrollMax:body.scrollHeight-body.clientHeight};
        });
        console.log(label,result);
        await shot(label);
        return result;
      };
      const before=await measure('before');
      await p.addStyleTag({content:'.phone-recall-sheet[data-large] .phone-sheet { bottom:var(--keyboard,0px) }'});
      const after=await measure('trial');
      assert.ok(after.compareBottom<=after.visibleBottom,"trial did not expose Compare");
      assert.ok(before.compareBottom<=before.visibleBottom,"Compare still below keyboard at maximum scroll");
    } else {
      await compare.tap();
      await button('I had them all').tap();
      await button('Add my wording to the note').tap();
      await button('Added to the note').waitFor();
      await wait(480);
      const saved=await note.innerText();
      console.log({saved});
      assert.ok(saved.includes(wording),"setup: answer not appended");
      await p.keyboard.press("Meta+z");
      await wait(950);
      const undone=await note.innerText();
      const action=await p.locator(".part-acts").innerText();
      console.log({undone,action});
      await shot('undone');
      assert.ok(!undone.includes(wording),"setup: Undo not received");
      await button('End with a recap').first().tap();
      await wait(520);
      const recap=await p.locator('.phone-sheet').innerText();
      console.log({recap});
      await shot('recap');
      assert.ok(!action.includes('Added to the note')&&!recap.includes('Added your wording'),"Undo removed the answer from the skill note, yet Compare keeps Add disabled and Recap claims it was added");
    }
  } finally {await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
