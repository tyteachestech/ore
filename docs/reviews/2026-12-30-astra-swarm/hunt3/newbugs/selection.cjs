const {webkit}=require("playwright");
const assert=require("node:assert/strict");
(async()=>{
 const browser=await webkit.connect("ws://[::1]:2800/",{timeout:4500});
 const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 ctx.setDefaultTimeout(6500);
 try {
  const p=await ctx.newPage();
  await p.addInitScript(()=>{
    window.__TAURI_INTERNALS__ ??= {convertFileSrc:p=>"/library-file"+p,transformCallback:()=>0,invoke:()=>Promise.reject(new Error("no Tauri here"))};
    localStorage.setItem("ore-phone-place",JSON.stringify({tab:"sources",skill:null,openId:null,review:null}));
  });
  await p.goto("http://localhost:2803/");
  await p.locator('.phone-which [aria-pressed=true]').waitFor();
  const segment=await p.locator('.phone-which [aria-pressed=true]').innerText();
  console.log("pre-patch place restores",segment);
  assert.equal(segment,"To read");
  await p.locator('.phone-sources li button').filter({hasText:"Testing Effect"}).first().tap();
  await p.locator('.phone-reader .doc p').first().waitFor();
  await p.waitForTimeout(600);
  for(const theme of ["light","dark"]) {
   await p.emulateMedia({colorScheme:theme});
   for (const type of [1,1.647]) {
    await p.evaluate(type=>{
     document.documentElement.style.setProperty("--type",String(type));
     document.documentElement.style.setProperty("--bold",type===1?"0":"1");
    },type);
    await p.waitForTimeout(400);
    await p.evaluate(()=>{
      const e=document.querySelector(".phone-reader .doc p");
      const t=document.createTreeWalker(e, NodeFilter.SHOW_TEXT).nextNode();
      document.dispatchEvent(Object.assign(new Event("touchstart"),{touches:[{clientX:150,clientY:440}]}));
      window.getSelection().setBaseAndExtent(t,0,t,Math.min(6,t.length));
    });
    await p.waitForTimeout(550);
    assert.equal(await p.locator(".touch-highlight").count(),0);
    await p.evaluate(()=>document.dispatchEvent(Object.assign(new Event("touchend"),{touches:[]})));
    await p.locator(".touch-highlight").waitFor();
    const stats=await p.locator(".touch-highlight button").evaluateAll(nodes=>nodes.map(el=>{
     const r=el.getBoundingClientRect();
     return {label:el.textContent.trim(),width:r.width,height:r.height,clip:el.scrollWidth-el.clientWidth,hit:el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};
    }));
    console.log(theme,type,JSON.stringify(stats));
    assert.equal(stats.length,4);
    assert.ok(stats.every(b=>b.width>=44&&b.height>=44&&b.clip<=1&&b.hit));
    await p.evaluate(()=>getSelection().removeAllRanges());
    await p.locator(".touch-highlight").waitFor({state:"detached"});
   }
  }
 } finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
