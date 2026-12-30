/* node codex-out/reader/elm/early.cjs [mac|phone] [held|whole] */
const {webkit}=require("playwright");
const phone=process.argv[2]==="phone", held=process.argv[3]!=="whole";
const body=Array.from({length:2500},(_,i)=>"Passage "+i+" about memory and practice. 記憶のために。 The words on the page still surround us and we carry them with us.").join("\n\n");
const cap=setTimeout(()=>process.exit(2),54000);
(async()=>{
 const b=await webkit.connect("ws://[::1]:2800/");
 const c=await b.newContext(phone?{viewport:{width:390,height:844},hasTouch:true,isMobile:true}:{viewport:{width:1280,height:800},deviceScaleFactor:2});
 try{
   const p=await c.newPage();p.setDefaultTimeout(9000);
   if(phone){
     await p.addInitScript('window.__TAURI_INTERNALS__ ??= { convertFileSrc: (p) => "/library-file" + p, transformCallback: () => 0, invoke: () => Promise.reject(new Error("no Tauri here")) }');
     await p.route("**/library.json",async r=>{
       const res=await r.fetch(),data=await res.json();
       const eligible=Object.keys(data).filter(k=>k.endsWith("/doc.md")&&typeof data[k]==="string");
       const hit=eligible.find(k=>/story.spine/i.test(k+" "+data[k].slice(0,300)))||eligible.find(k=>/^(?:type|kind): (?:text|article|markdown)$/m.test(data[k]))||eligible[0];
       data[hit]=data[hit].split("\n---\n")[0].replace(/^title: .*$/m,"title: Terminal peach")+"\n---\n"+body;
       await r.fulfill({response:res,json:data});
     });
   }else{
     await p.addInitScript("window.__ORE_BRIDGE = 2805");
     await p.addInitScript({path:process.cwd()+"/apps/desktop/scripts/mock/tauri.js"});
     await p.addInitScript(body=>{window.__ORE_REPLY={place:{},opened:{}};window.__ORE_EDIT={ls:d=>d?.places?{...d,places:[]}:d,show:d=>({...d,body,annotations:[]})}},body);
   }
   await p.addInitScript(held=>window.__ORE_HOLD_DRAW=held,held);
   await p.goto(phone?"http://localhost:2806/":"http://localhost:2804/",{waitUntil:"domcontentloaded"});
   if(phone) {
     await p.getByRole("navigation",{name:"Library"}).getByRole("button",{name:"Sources",exact:true}).tap();
     await p.locator(".phone-sources li button").filter({hasText:/Terminal peach/i}).first().tap();
   }else await p.locator(".home-source .home-open").first().click();
   const main=p.locator(".reader-scroll"), passage=main.locator("article.doc p").filter({hasText:/^Passage 50 /});
   await passage.waitFor({state:"attached"});
   if(!held)await p.locator(".reader-scroll[data-whole]").waitFor({timeout:17000});
   await p.waitForTimeout(500);
   await passage.evaluate(n=>{const pane=n.closest(".reader-scroll");pane.scrollTop+=n.getBoundingClientRect().top-pane.getBoundingClientRect().top-82});
   await p.waitForTimeout(500);
   const read=()=>passage.evaluate(n=>{
     const pane=n.closest(".reader-scroll"), v=pane.getBoundingClientRect(),top=n.getBoundingClientRect().top-v.top;
     return {top,size:getComputedStyle(n).fontSize,height:v.height,undrawn:pane.querySelectorAll(".slab:not([data-full])").length,focus:!!pane.querySelector(".focus-box"),view:[...pane.querySelectorAll(".slab:not(.away) p")].filter(el=>el.getBoundingClientRect().top>v.top+56).slice(0,2).map(el=>el.textContent.split(" ")[1])};
   });
   const before=await read();console.log("start",before);
   if(!!before.undrawn!==held||Math.abs(before.top-82)>3)throw Error("bad start");
   if(!phone){
     await main.focus();await p.keyboard.press("ArrowDown");await p.waitForTimeout(180);
     const key=await read();console.log("after ArrowDown",key);
     if(!key.focus)process.exitCode=1;
     else {await p.keyboard.press("Escape");await p.waitForTimeout(140);}
     await p.keyboard.press("Meta+Equal");await p.keyboard.press("Meta+Equal");
   }else{
     await p.getByRole("button",{name:"Text and page"}).tap();
     const bigger=p.getByRole("button",{name:"Larger text"});
     await bigger.tap();await bigger.tap();
     await p.keyboard.press("Escape");
   }
   await p.waitForTimeout(480);
   const after=await read();console.log("after two size steps",after);
   if(before.size===after.size)throw Error("size unchanged");
   if(Math.abs(after.top-before.top)>100)process.exitCode=1;
   if(held){
     await p.evaluate(()=>window.__ORE_HOLD_DRAW=false);
     await p.locator(".reader-scroll[data-whole]").waitFor({timeout:17000});
     await p.waitForTimeout(420);console.log("when drawn",await read());
   }
 }finally{await c.close();await b.close();}
})().catch(e=>{console.error(e);process.exitCode=2}).finally(()=>clearTimeout(cap));
