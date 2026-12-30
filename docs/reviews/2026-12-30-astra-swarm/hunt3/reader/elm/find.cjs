/* node codex-out/reader/elm/find.cjs [mac|phone] [wide|ime|large] */
const {webkit}=require("playwright");
const phone=process.argv[2]==="phone";
const mode=process.argv[3]||"wide";
const row=Array.from({length:15},(_,i)=>"Experiment"+i);
const body=mode==="large" ? Array.from({length:2000},(_,i)=>"Line "+i+" "+"あおい".repeat(80)).join("\n\n") :
  ["## Summary","検索 first","検索 second","\x60\x60\x60txt\n"+("x".repeat(186))+" コード終端\n\x60\x60\x60",
  "|"+row.join("|")+"|", "","|"+row.map(()=>"---").join("|")+"|","","|"+[...row.slice(0,-1),"جدول"].join("|")+"|"]
    .join("\n\n").replaceAll("|\n\n\n\n|","|\n|");
const timeout=setTimeout(()=>process.exit(2),52000);
(async()=>{
  const b=await webkit.connect("ws://[::1]:2800/");
  const c=await b.newContext(phone?{viewport:{width:390,height:844},hasTouch:true,isMobile:true}:{viewport:{width:1280,height:800},deviceScaleFactor:2});
  try{
    const p=await c.newPage();p.setDefaultTimeout(7500);
    const errors=[];
    p.on("pageerror",e=>{errors.push(String(e));console.log("page error",String(e))});
    if(phone) {
      await p.addInitScript('window.__TAURI_INTERNALS__ ??= { convertFileSrc: (p) => "/library-file" + p, transformCallback: () => 0, invoke: () => Promise.reject(new Error("no Tauri here")) }');
      await p.route('**/library.json',async r=>{
        const res=await r.fetch(),data=await res.json();
        for(const k of Object.keys(data)) if(k.endsWith('/doc.md') && typeof data[k]==='string' && (mode!=="large" || /story-spine/i.test(k))) {
          data[k]=data[k].split('\n---\n')[0]+'\n---\n'+body;
        }
        await r.fulfill({response:res,json:data});
      });
    } else {
      await p.addInitScript("window.__ORE_BRIDGE = 2805");
      await p.addInitScript({path:process.cwd()+"/apps/desktop/scripts/mock/tauri.js"});
      await p.addInitScript(body=>{ window.__ORE_REPLY={place:{},opened:{}};
        window.__ORE_EDIT={ls:d=>d?.places?{...d,places:[]}:d,show:d=>({...d,body,annotations:[]})} },body);
    }
    await p.goto(phone?"http://localhost:2806/":"http://localhost:2804/",{waitUntil:"domcontentloaded"});
    if (phone && mode==="large") {
      await p.getByRole("navigation",{name:"Library"}).getByRole("button",{name:"Sources",exact:true}).tap();
      await p.locator(".phone-sources li button").filter({hasText:/story spine/i}).first().tap();
    } else await p.locator(".home-source .home-open").first().click();
    await p.waitForSelector(".reader-scroll[data-whole] article.doc p",{state:"attached",timeout:14000});
    await p.waitForTimeout(500);
    if(phone) await p.getByRole("button",{name:"Find in source",exact:true}).tap();
    else await p.keyboard.press("Meta+f");
    const field=p.locator(".find-bar input");
    if(mode==="wide"){
      for(const q of ["コード終端","جدول"]){
        await field.fill(q);
        await p.waitForFunction(q=>[...(CSS.highlights.get("find-on")||[])][0]?.toString()===q,q);
        await p.waitForTimeout(250);
        const seen=await p.evaluate(()=>{
          const r=[...CSS.highlights.get("find-on")][0],rect=r.getBoundingClientRect();
          let el=r.startContainer.parentElement;
          while(el && !(el.scrollWidth>el.clientWidth && /scroll|auto/.test(getComputedStyle(el).overflowX))) el=el.parentElement;
          if(!el) throw Error("fixture did not overflow");
          const box=el.getBoundingClientRect();
          return {count:document.querySelector(".find-count").textContent,box:el.tagName+"."+el.className,edges:[box.left,box.right],left:el.scrollLeft,match:[rect.left,rect.right],visible:rect.left>=box.left-1&&rect.right<=box.right+1};
        });
        console.log({phone,q,...seen});
        if(!seen.visible) process.exitCode=1;
      }
    } else if (mode==="ime") {
      await field.fill("検索");await p.waitForFunction(()=>document.querySelector(".find-count")?.textContent==="1/2");
      for (const key of ["Enter","Escape"]) {
        const blocked=await field.evaluate((el,key)=>!el.dispatchEvent(new KeyboardEvent("keydown",{key,code:key,keyCode:229,isComposing:true,bubbles:true,cancelable:true})),key);
        await p.waitForTimeout(200); const still=await p.locator(".find-count").allTextContents();
        console.log({phone,key,blocked,still});if(blocked||still[0]!=="1/2")process.exitCode=1;
      }
    } else if(mode==="large") {
      await field.fill("あ");
      await p.waitForTimeout(1600);
      const state=await p.evaluate(()=>({find:document.querySelector(".find-count")?.textContent,marks:CSS.highlights.get("find")?.size,reader:!!document.querySelector("article.doc")}));
      console.log({phone,...state,errors});if(!state.reader||errors.length||!state.marks)process.exitCode=1;
    }
  }finally{await c.close();await b.close();}
})().catch(e=>{console.error(e);process.exitCode=2}).finally(()=>clearTimeout(timeout));
