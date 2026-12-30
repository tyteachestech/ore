/* node codex-out/reader/elm/focus.cjs [mac|phone] [cover|nested|rtl|cell] */
const {webkit}=require("playwright");
const phone=process.argv[2]==="phone",mode=process.argv[3]||"cover";
const many=mode==="rtl"||mode==="cell";
const header=many?Array.from({length:12},(_,i)=>mode==="rtl"?"المقارنة"+i:"Population"+i):["Country","Capital"];
const vals=many?Array.from({length:12},(_,i)=>mode==="rtl"?"المشاهدة"+i:"Count"+i):["Japan","Tokyo"];
const table=[header,header.map(()=>"---"),vals].map(r=>"|"+r.join("|")+"|").join("\n");
const body=Array.from({length:9},(_,i)=>"Start "+i).join("\n\n")+"\n\nBefore\n\n"+(mode==="nested"?"- Parent concept\n  - Child example\n- Last":table)+"\n\nAfter\n\n"+Array.from({length:25},(_,i)=>"Finish "+i).join("\n\n");
const cap=setTimeout(()=>process.exit(2),50000);
(async()=>{
  const b=await webkit.connect("ws://[::1]:2800/");
  const c=await b.newContext(phone?{viewport:{width:390,height:844},hasTouch:true,isMobile:true}:{viewport:{width:1280,height:800},deviceScaleFactor:2});
  try{
    const p=await c.newPage();p.setDefaultTimeout(7000);
    if(phone) {
      await p.addInitScript('window.__TAURI_INTERNALS__ ??= { convertFileSrc: (p) => "/library-file" + p, transformCallback: () => 0, invoke: () => Promise.reject(new Error("no Tauri here")) }');
      await p.route('**/library.json',async r=>{
        const res=await r.fetch(),data=await res.json();
        for(const k of Object.keys(data)) if(k.endsWith('/doc.md')&&typeof data[k]==='string')data[k]=data[k].split('\n---\n')[0]+'\n---\n'+body;
        await r.fulfill({response:res,json:data});
      });
    } else {
      await p.addInitScript("window.__ORE_BRIDGE = 2805");
      await p.addInitScript({path:process.cwd()+"/apps/desktop/scripts/mock/tauri.js"});
      await p.addInitScript(body=>{window.__ORE_REPLY={place:{},opened:{}};window.__ORE_EDIT={ls:d=>d?.places?{...d,places:[]}:d,show:d=>({...d,body,annotations:[]})}},body);
    }
    await p.goto(phone?"http://localhost:2806/":"http://localhost:2804/",{waitUntil:"domcontentloaded"});
    await p.locator(".home-source .home-open").first().click();
    const main=p.locator(".reader-scroll[data-whole]");
    await main.locator("article.doc p").first().waitFor();await p.waitForTimeout(420);
    await main.evaluate(e=>{const ref=[...e.querySelectorAll("article.doc p")].find(p=>p.textContent==="Before");e.scrollTop+=ref.getBoundingClientRect().top+5-e.getBoundingClientRect().top-e.getBoundingClientRect().height/3});
    await p.waitForTimeout(220);
    const geometry=()=>main.evaluate(e=>{
      const t=e.querySelector("table"),r=t.getBoundingClientRect(),cols=[...t.querySelectorAll("tbody tr:first-child td")];
      return {dir:getComputedStyle(t).direction,x:t.scrollLeft,overflow:t.scrollWidth-t.clientWidth,edges:[r.left,r.right],cells:[cols[0],cols.at(-1)].map(el=>{const b=el.getBoundingClientRect();return {text:el.textContent,left:b.left,right:b.right,visible:b.right>r.left+1&&b.left<r.right-1}})};
    });
    if(mode==="rtl"){
      const start=await geometry();
      await main.locator("table").evaluate(t=>t.scrollLeft=-t.scrollWidth);await p.waitForTimeout(220);
      const end=await geometry();console.log(JSON.stringify({phone,start,end}));
      if(end.dir!=="rtl"||end.x>=-50)throw Error("fixture did not scroll RTL");
      if(!end.cells[0].visible)process.exitCode=1;
      return;
    }
    if(mode==="cover")await main.locator("th").nth(1).locator("button.col-cover").click();
    await main.focus();
    const status=main.locator('[role="status"][aria-live="polite"][aria-atomic="true"]');
    const said=[];
    for(let i=0;i<30;i++){
      await p.keyboard.press("ArrowDown");
      await p.waitForTimeout(45);
      const msg=await status.textContent();said.push(msg);
      if(msg==="After"||msg===vals.at(-1))break;
    }
    console.log({said});
    if(!said.includes("Before"))throw Error("missed the paragraph before the fixture");
    if(mode==="cover"){
      const answer=main.locator("td.covered");
      console.log({covered:await answer.textContent(),label:await answer.getAttribute("aria-label"),status:await status.ariaSnapshot()});
      if(said.includes("Tokyo"))process.exitCode=1;
    }else if(mode==="nested"){
      console.log(await main.locator("article.doc > .slab > ul").innerHTML());
      if(!said.includes("Parent concept"))process.exitCode=1;
    }else if(mode==="cell"){
      const pos=await geometry();console.log(JSON.stringify(pos));
      if(!said.includes(vals.at(-1)))throw Error("missed last cell");
      if(!pos.cells[1].visible)process.exitCode=1;
    }
  }finally{await c.close();await b.close();}
})().catch(e=>{console.error(e);process.exitCode=2}).finally(()=>clearTimeout(cap));
