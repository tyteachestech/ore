/* node codex-out/reader/elm/seek.cjs [mac|phone] [draw|math] */
const {webkit}=require("playwright");
const phone=process.argv[2]==="phone", draw=process.argv[3]!=="math";
const body=draw ? Array.from({length:80},(_,i)=>"## Chapter "+i+"\n\n"+Array.from({length:30},(_,j)=>"Passage "+i+"."+j+" 検索 before the sun went down. The light was golden over the hills. "+"مرحبا ".repeat(9)).join("\n\n")).join("\n\n") :
  "## Symbols\n\nLook for the value $$730491$$.\n\nPlain words.";
const cap=setTimeout(()=>process.exit(2),53000);
(async()=>{
  const b=await webkit.connect("ws://[::1]:2800/");
  const c=await b.newContext(phone?{viewport:{width:390,height:844},hasTouch:true,isMobile:true}:{viewport:{width:1280,height:800},deviceScaleFactor:2});
  try {
    const p=await c.newPage();p.setDefaultTimeout(8500);
    if(phone){
      await p.addInitScript('window.__TAURI_INTERNALS__ ??= { convertFileSrc: (p) => "/library-file" + p, transformCallback: () => 0, invoke: () => Promise.reject(new Error("no Tauri here")) }');
      await p.route("**/library.json",async r=>{
        const res=await r.fetch(),data=await res.json();
        const eligible=Object.keys(data).filter(k=>k.endsWith("/doc.md")&&typeof data[k]==="string");
        const hit=eligible.find(k=>/story.spine/i.test(k+" "+data[k].slice(0,300)))||eligible.find(k=>/^(?:type|kind): (?:text|article|markdown)$/m.test(data[k]))||eligible[0];
        console.log("phone fixture",hit);
        data[hit]=data[hit].split("\n---\n")[0].replace(/^title: .*$/m,"title: Terminal peach")+"\n---\n"+body;
        await r.fulfill({response:res,json:data});
      });
    }else{
      await p.addInitScript("window.__ORE_BRIDGE = 2805");
      await p.addInitScript({path:process.cwd()+"/apps/desktop/scripts/mock/tauri.js"});
      await p.addInitScript(body=>{window.__ORE_REPLY={place:{},opened:{}};window.__ORE_EDIT={ls:d=>d?.places?{...d,places:[]}:d,show:d=>({...d,body,annotations:[]})}},body);
    }
    await p.addInitScript(draw=>window.__ORE_HOLD_DRAW=draw,draw);
    await p.goto(phone?"http://localhost:2806/":"http://localhost:2804/",{waitUntil:"domcontentloaded"});
    if(phone) {
      await p.getByRole("navigation",{name:"Library"}).getByRole("button",{name:"Sources",exact:true}).tap();
      await p.locator(".phone-sources li button").filter({hasText:/Terminal peach/i}).first().tap();
    } else await p.locator(".home-source .home-open").first().click();
    await p.waitForSelector(".reader-scroll article.doc p",{state:"attached"});await p.waitForTimeout(450);
    if(draw) {
      if(phone) {
        await p.locator(".read-sections").tap();
        await p.getByRole("button",{name:"Chapter 52",exact:true}).tap();
      }else{
        await p.locator("nav.outline").hover();
        await p.locator(".outline-panel button").filter({hasText:/^Chapter 52$/}).click();
        await p.mouse.move(640,400);
      }
      await p.waitForFunction(()=>[...document.querySelectorAll("article.doc h2")].some(h=>h.textContent==="Chapter 52"&&h.getBoundingClientRect().height&&h.getBoundingClientRect().top<innerHeight));
      await p.waitForTimeout(550);
    }else await p.locator("article.doc .katex").waitFor();
    if(phone) await p.getByRole("button",{name:"Find in source",exact:true}).tap();
    else await p.keyboard.press("Meta+f");
    await p.locator(".find-bar input").fill(draw?"検索":"730491");
    await p.waitForFunction(()=>CSS.highlights.get("find-on")?.size>0);
    await p.waitForTimeout(250);
    const status=async()=>await p.evaluate(()=>{
      const hits=[...(CSS.highlights.get("find-on")||[]),...(CSS.highlights.get("find")||[])];
      const r=hits[0],rect=r?.getBoundingClientRect();
      const parent=r?.startContainer.parentElement;
      return {count:document.querySelector(".find-count").textContent,paragraph:parent?.closest("p")?.textContent.slice(0,36),top:rect?.top,height:rect?.height,
        undrawn:document.querySelectorAll(".slab:not([data-full])").length,
        formula:hits.filter(h=>h.startContainer.parentElement.closest(".katex-html")).length,
        clippedMathML:hits.filter(h=>h.startContainer.parentElement.closest(".katex-mathml")).length};
    });
    const before=await status();console.log("before",before);
    if(draw) {
      if(!before.undrawn || !/^Passage 5/.test(before.paragraph)) throw Error("fixture not at the target chapter");
      await p.evaluate(()=>window.__ORE_HOLD_DRAW=false);
      await p.locator(".reader-scroll[data-whole]").waitFor({timeout:17000});
      await p.waitForFunction(()=>document.querySelector(".find-count").textContent.endsWith("/2400"));
      const after=await status();console.log("after",after);
      await p.locator('[aria-label="Next match"]').click();
      await p.waitForTimeout(240);console.log("next",await status());
      if(before.paragraph!==after.paragraph)process.exitCode=1;
    }else if(before.clippedMathML||before.formula!==1)process.exitCode=1;
  }finally{await c.close();await b.close();}
})().catch(e=>{console.error(e);process.exitCode=2}).finally(()=>clearTimeout(cap));
