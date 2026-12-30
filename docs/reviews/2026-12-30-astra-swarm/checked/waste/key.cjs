const {webkit}=require("playwright")
const fs=require("fs"),path=require("path")
const [platform,r,action]=process.argv.slice(2),phone=platform==="phone",D=__dirname+"/run"+r
const read=f=>fs.readFileSync(f,'utf8'),json=f=>JSON.parse(read(f))
const data={}
for(const f of fs.readdirSync(D))if(f.endsWith(".json")&&!/^(phone|mac)-/.test(f))data[f.slice(0,-5)]=read(D+"/"+f)
const root=read(D+"/path").trim()+"/library"
if(!root.startsWith(__dirname+"/bench-"))throw Error(root)
const lib={}
function walk(dir=""){
 for(const entry of fs.readdirSync(root+'/'+dir,{withFileTypes:true})){
   if(entry.name.startsWith("."))continue
   const key=dir+entry.name
   if(entry.isDirectory())walk(key+"/")
   else if(/\.(md|ya?ml|jsonl?|excalidraw|vtt)$/.test(key))lib[key]=read(root+'/'+key)
 }
}
if(phone)walk()
const snapshot=JSON.stringify(lib)
const origin="http://localhost:"+(phone?2369:2367)+"/"
const csp=json(phone?"apps/phone/src-tauri/tauri.conf.json":"apps/desktop/src-tauri/tauri.conf.json").app.security.csp
async function run(context,mode,scheme,shot){
 const p=await context.newPage()
 const dir=__dirname+"/"+platform+"-"+mode
 const issues=[],other=new Set(),calls=[],startAssets=[]
 let chunk=false,atHome=false
 p.on('pageerror',e=>issues.push(e.message))
 p.on('console',m=>{if(m.type()==="error")issues.push(m.text().slice(0,125))})
 p.setDefaultTimeout(4800)
 if(phone)await p.addInitScript(()=>{window.__TAURI_INTERNALS__??={convertFileSrc:p=>"/library-file"+p,transformCallback:()=>0,invoke:()=>Promise.reject(new Error("no Tauri here"))}})
 else{
  await p.addInitScript(()=>window.__ORE_BRIDGE=2368)
  await p.addInitScript({path:process.cwd()+"/apps/desktop/scripts/mock/tauri.js"})
 }
 await p.emulateMedia({colorScheme:scheme,reducedMotion:'reduce'})
 await p.addInitScript(()=>{
  try{localStorage.clear();sessionStorage.clear()}catch{}
  let rendered
  const poll=()=>{
   if(!rendered&&document.querySelector("#root> *"))rendered=performance.now()
   const button=[...document.querySelectorAll(".home .home-go")].find(e=>e.textContent.includes("Start review"))
   if(button&&button.offsetWidth&&!button.disabled&&!document.querySelector(".phone-opening")){
    const b=button.getBoundingClientRect()
    if(button.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))){
     window.timing={rendered,ready:performance.now()}
     return
    }
   }
   requestAnimationFrame(poll)
  }
  requestAnimationFrame(poll)
 })
 await p.route("**/*",async route=>{
   const u=new URL(route.request().url())
   const filename=u.pathname
   if(u.port==='2368'&&filename==='/ore'){
     const args=route.request().postDataJSON().args
     const key=args.join(" ")
     calls.push(key)
     let val=data[key]
     if(!val&&args[0]==="ls")val=data['ls --all']
     if(!val&&args[0]==="due")val=data[Object.keys(data).find(k=>k.startsWith('due ')&&k.includes("skill=")===key.includes("skill="))]
     if(!val){other.add(key);val=JSON.stringify(['backlinks','recall-part','topics'].includes(args[0])?[]:null)}
     return route.fulfill({body:val,contentType:"application/json",headers:{"Access-Control-Allow-Origin":"*"}})
   }
   if(filename==="/library.json")return route.fulfill({body:snapshot,contentType:'application/json'})
   if(filename==="/")return route.fulfill({path:dir+"/index.html",contentType:"text/html",headers:{"Content-Security-Policy":phone?csp:csp.replace("connect-src ","connect-src http://localhost:2368 ")}})
   if(/^\/assets\/[a-zA-Z0-9_.-]+$/.test(filename)&&fs.existsSync(dir+filename)){
     if(filename.includes('NoteEditor-')){const once=chunk;chunk=true;if(action==="key")await new Promise(resolve=>setTimeout(resolve,550)); if(action==="fail"&&!once)return route.abort()}
     if(!atHome&&filename.endsWith(".js"))startAssets.push(filename)
     return route.fulfill({path:dir+filename})
   }
   if(/^\/skill-icons\/[a-zA-Z0-9_.-]+\.svg$/.test(filename)&&fs.existsSync("apps/desktop/dist"+filename))return route.fulfill({path:"apps/desktop/dist"+filename})
   other.add(filename)
   return route.fulfill({body:"",status:204})
 })
 try{
  await p.goto(origin,{waitUntil:"domcontentloaded"})
  await p.waitForFunction(()=>window.timing)
  atHome=true
  const times=await p.evaluate(()=>({...window.timing,theme:document.documentElement.dataset.theme,
    assetsEnd:Math.max(...performance.getEntriesByType("resource").filter(x=>/\/(assets\/(index|main)-.*\.js)$/.test(x.name)).map(x=>x.responseEnd))}))
  const info={platform,mode,scheme,...times,homeChunk:chunk}
  if(shot || action==="parse"){
    if(mode==="base"&&scheme==="light"){
     const styles=["base","css"].map(id=>read(__dirname+"/"+platform+"-"+id+"/"+json(__dirname+"/"+platform+"-"+id+".json").styles[0]))
     info.parse=await p.evaluate(styles=>{
       const ms=[[],[]]
       for(let i=-2;i<11;i++)for(const side of i%2?[1,0]:[0,1]){
          const t=performance.now()
          for(let j=0;j<5;j++){
            const sheet=new CSSStyleSheet()
            sheet.replaceSync(styles[side]+"\n/*"+i+"_"+j+"*/")
            if(sheet.cssRules.length<500)throw Error("CSS not parsed")
          }
          if(i>=0)ms[side].push((performance.now()-t)/5)
       }
       return {ms,medians:ms.map(values=>[...values].sort((a,b)=>a-b)[5])}
     },styles)
    }
    if(action==="parse"){console.log(JSON.stringify(info));return}
    await p.evaluate(()=>document.fonts.ready)
    await p.waitForTimeout(350)
    await p.screenshot({path:D+"/"+[platform,mode,scheme].join("-")+".png",animations:"disabled"})
  }
  if(mode!=="css" && action!=="shots"){
    if(phone)await p.getByRole("navigation",{name:"Library"}).getByRole("button",{name:"Skills",exact:true}).tap()
    const target=p.locator(phone?".phone-skills button":".sidebar .side-main").filter({hasText:/Learning/}).first()
    await target.evaluate(el=>el.addEventListener("click",()=>{window.t=performance.now();const obs=new MutationObserver(()=>{if(document.querySelector(".note-editor [contenteditable=true]")){window.editable=performance.now()-t;obs.disconnect()}});obs.observe(document.body,{childList:true,subtree:true,attributes:true})},{once:true,capture:true}))
    if(phone)await target.tap();else await target.click()
    await p.locator(".sh-try").first().waitFor({state:'attached'})
    await p.waitForTimeout(170)
    const note=p.locator('.sh-name[data-to="Note"]').first()
    if(action==="key"){
      info.atKey=await p.evaluate(()=>({mounted:!!document.querySelector(".note-editor [contenteditable=true]"),time:performance.now()-t}))
      await p.keyboard.press("n")
    }else if(await note.isVisible()){if(phone)await note.tap();else await note.click()}
    await p.waitForFunction(()=>window.editable||document.querySelector(".err"))
    if(action==="key"){
      await p.waitForTimeout(300)
      info.focus=await p.evaluate(()=>({editable:document.activeElement.isContentEditable,tag:document.activeElement.tagName,cls:document.activeElement.className}))
    }
    info.note=await p.evaluate(()=>({ms:window.editable,visible:!!document.querySelector(".note-editor [contenteditable=true]")?.offsetWidth,error:document.querySelector(".err")?.innerText}))
    info.skillChunk=chunk
    if(action==="fail"){
     const retry=p.getByRole("button",{name:"Try again"}).first()
     if(await retry.isVisible()){
       await retry.click()
       await p.waitForTimeout(600)
       info.retry=await p.evaluate(()=>({editable:!!document.querySelector(".note-editor [contenteditable=true]")?.offsetWidth,error:document.querySelector(".err")?.innerText}))
     }
    }
  }
  if(action==="inspect")console.log(JSON.stringify({calls,startAssets}))
  console.log(JSON.stringify({...info,other:[...other],issues}))
 }catch(e){console.error(e.message,await p.evaluate(()=>document.body.innerText.slice(0,560)),{other:[...other],issues,calls,startAssets});throw e}
 finally{await p.close()}
}
async function main(){
 const browser=await webkit.connect("ws://[::1]:2360/")
 const context=await browser.newContext(phone?{viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:2}:{viewport:{width:1280,height:800},deviceScaleFactor:2})
 try{
  if(action==="time"){
   for(let i=0;i<(phone?5:9);i++)for(const mode of (i+Number(r))%2?["base","editor","css"]:["css","editor","base"])await run(context,mode,"light",false)
  }else if(action==="parse"){await run(context,"base","light",false)
  }else if(action==="shots"){
   for(const scheme of ["dark","light"])for(const mode of ["base","css"])await run(context,mode,scheme,true)
  }else if(action==="fail")await run(context,"editor","light",false)
  else for(const mode of ["base","editor"])await run(context,mode,"dark",false)
 }finally{await context.close()}
}
main().then(()=>process.exit(0),e=>{console.error(e);process.exit(1)})
