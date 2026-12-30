/* node codex-out/reader/elm/note.cjs [slow|fast] */
const {webkit}=require("playwright");
const slow=process.argv[2]!=="fast";
const cap=setTimeout(()=>process.exit(2),46000);
(async()=>{
 const b=await webkit.connect("ws://[::1]:2800/");
 const c=await b.newContext({viewport:{width:1280,height:800},deviceScaleFactor:2});
 try{
   const p=await c.newPage();p.setDefaultTimeout(8500);
   await p.addInitScript("window.__ORE_BRIDGE = 2805");
   await p.addInitScript({path:process.cwd()+"/apps/desktop/scripts/mock/tauri.js"});
   await p.addInitScript(()=>{window.__ORE_REPLY={opened:{},place:{}};window.__ORE_EDIT={ls:d=>d?.places?{...d,places:[]}:d}});
   await p.goto("http://localhost:2804/",{waitUntil:"domcontentloaded"});
   const id=await p.locator(".home-source[data-id]").filter({hasText:"忘却曲線"}).first().getAttribute("data-id",{timeout:850}).catch(()=>null) || "01MB4NAW1BNCC8C25XBV7TBQT9";
   await p.getByRole("button",{name:/^All sources/}).first().click();
   await p.locator(".row").first().waitFor();
   await p.evaluate(({id,slow})=>{
     const word="Zephyrite";
     window.__ORE_REPLY.search=[{kind:"notes",ref:id,item:id,snippet:"Last paragraph ["+word+"]"}];
     window.__ORE_EDIT.notes=d=>({...d,text:Array.from({length:120},(_,i)=>"記録 "+i+" before the end.").join("\n\n")+"\n\nLast paragraph "+word});
     if(slow)window.__ORE_SLOW={notes:2400};
   },{id,slow});
   const field=p.getByLabel("Search sources");
   await field.fill("Zephyrite");
   await p.locator(".row.hit").first().click();
   await p.locator(".find-bar input").waitFor({timeout:13500});
   console.log("at first paint",await p.locator(".find-count").allTextContents());
   await p.waitForFunction(()=>document.querySelector(".find-count")?.textContent==="1/1");
   await p.waitForTimeout(420);
   const snapshot=()=>p.evaluate(()=>{
      const r=[...(CSS.highlights.get("find-on")||[])][0];
      const v=document.querySelector(".mynotes-text"),b=v.getBoundingClientRect(),m=r?.getBoundingClientRect();
      return {query:document.querySelector(".find-bar input")?.getAttribute("aria-label"),count:document.querySelector(".find-count")?.textContent,word:r?.toString(),scroll:v.scrollTop,bounds:[b.top,b.bottom],hit:m?.top,inside:!!m&&m.top>=b.top&&m.bottom<=b.bottom};
   });
   const loaded=await snapshot();console.log("loaded",loaded);
   await p.locator('[aria-label="Next match"]').click();
   await p.waitForTimeout(300);console.log("next",await snapshot());
   await p.locator('[role=tab][data-tab=questions]').click();
   await p.waitForTimeout(370);const left={query:await p.locator(".find-bar input").first().getAttribute("aria-label",{timeout:400}).catch(()=>null),count:await p.locator(".find-count").allTextContents()};console.log("left note",left);
   if(!loaded.inside||left.query==="Find in note")process.exitCode=1;
 }finally{await c.close();await b.close();}
})().catch(e=>{console.error(e);process.exitCode=2}).finally(()=>clearTimeout(cap));
