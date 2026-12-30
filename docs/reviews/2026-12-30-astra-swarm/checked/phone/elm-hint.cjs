const { webkit }=require("playwright");
const assert=require("node:assert/strict");
(async()=>{
  const browser=await webkit.connect("ws://[::1]:2360/");
  const mode=process.argv[2]||"light";
  const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,colorScheme:mode});
  const run=async interrupted=>{
    const p=await ctx.newPage();
    try{
      p.setDefaultTimeout(4600);
      const wait=ms=>p.waitForTimeout(ms);
      const button=name=>p.getByRole('button',{name,exact:true}).first();
      const shot=name=>p.screenshot({path:__dirname+'/elm-hint-'+mode+'-'+name+'.png'});
      await p.addInitScript(()=>{window.__TAURI_INTERNALS__ ??= {convertFileSrc:p=>'/library-file'+p,transformCallback:()=>0,invoke:()=>Promise.reject(new Error("no Tauri here"))}});
      await p.goto("http://localhost:2363/", {waitUntil:"domcontentloaded",timeout:7000});
      await p.locator(".phone-app").waitFor(); await wait(650);
      await button('Start review').tap();
      const q=p.locator('.review-q');
      const fact=p.locator('input.quiz-answer-line');
      await q.waitFor(); await wait(550);
      for(let i=0;i<5&&!(await fact.count());i++){
        await button('Exercise actions').tap();
        await p.locator('.action-sheet').getByRole('button',{name:'Later',exact:true}).tap();
        await wait(600);
      }
      await fact.waitFor();
      const question=await q.innerText();
      await button("Hint").tap();
      const cue=await p.locator(".review-cue").innerText();
      await fact.fill('First words');
      await wait(600);
      const c=await p.evaluate(async()=>{
        const url=performance.getEntriesByType('resource').map(e=>e.name).find(n=>n.includes('/src/ore.ts'));
        const {ore}=await import(url||'/src/ore.ts');
        const id=JSON.parse(localStorage.getItem('ore.review-drafts')).find(([id,d])=>d.v.text==='First words')[0];
        const {answer}=await ore('card','show',id,'--review');
        return {id,answer};
      });
      await fact.fill(c.answer); await wait(500);
      if(interrupted){
        await shot('before');
        await p.reload({waitUntil:'domcontentloaded',timeout:7000});
        await fact.waitFor(); await wait(600);
        assert.equal(await q.innerText(),question);
        assert.equal(await fact.inputValue(),c.answer);
        await shot('resumed');
      }
      const visibleCue=await p.locator('.review-cue').allInnerTexts();
      await p.locator('#review-check').tap();
      const suggested=await p.locator(".review-bar button.suggested").innerText();
      await wait(600);
      const storedCues=await p.evaluate(id=>JSON.parse(localStorage.getItem('ore.review-checked')).find(([key])=>key===id)?.[1].v.shown.cued,c.id);
      await shot(interrupted?'after':'control');
      const result={interrupted,question,...c,cue,visibleCue,suggested,storedCues};
      console.log(JSON.stringify(result));
      return result;
    }finally{await p.evaluate(()=>localStorage.clear()).catch(()=>{});await p.close();}
  };
  try{
    const control=await run(false);
    const resumed=await run(true);
    assert.equal(control.id,resumed.id,"control and interrupted trials must use the same exercise");
    assert.equal(control.suggested.trim(),"Hard");
    assert.equal(resumed.suggested.trim(),"Hard","D358 requires a correct answer after a hint to suggest Hard even on resume");
  }finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
