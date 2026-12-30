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
 const scenes=require("./scenes.json")
 let release, seen, diagramReads=0
 const pending=new Promise(ok=>{release=ok})
 const started=new Promise(ok=>{seen=ok})
 await p.addInitScript(()=>{
    window.armed=new Map()
    const orig=setInterval, stop=clearInterval
    window.setInterval=(cb,ms,...a)=>{
       const id=orig(cb,ms,...a)
       if(ms===10000)window.armed.set(id,cb)
       return id
    }
    window.clearInterval=id=>{window.armed.delete(id);stop(id)}
    window.addEventListener("ore:diagram-open",e=>window.openedLabel=e.detail.scene.elements[0].text)
 })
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
     if(action==="scene"){
       if(args[0]==="notes")val=JSON.stringify({...JSON.parse(val),text:"## Retrieval\n\n![A loop](diagrams/loop.excalidraw)\n\nWhat is a loop?\n"})
       if(args[0]==="diagram"){
         const which=diagramReads++
         if(which===0){seen();await pending}
         val=JSON.stringify(scenes[Math.min(which,1)])
       }
     }
     if(action==="feed"&&args[0]==="feed"){
        if(key==="feed"){seen();await pending}
        val=JSON.stringify(key==="feed --cached"?null:{teaching:true,feeds:[],posts:[]})
     }
     if(!val&&args[0]==="ls")val=data['ls --all']
     if(!val&&args[0]==="due")val=data[Object.keys(data).find(k=>k.startsWith('due ')&&k.includes("skill=")===key.includes("skill="))]
     if(!val){other.add(key);val=JSON.stringify(['backlinks','recall-part','topics'].includes(args[0])?[]:null)}
     return route.fulfill({body:val,contentType:"application/json",headers:{"Access-Control-Allow-Origin":"*"}})
   }
   if(filename==="/library.json")return route.fulfill({body:snapshot,contentType:'application/json'})
   if(filename==="/")return route.fulfill({path:dir+"/index.html",contentType:"text/html",headers:{"Content-Security-Policy":phone?csp:csp.replace("connect-src ","connect-src http://localhost:2368 ")}})
   if(/^\/assets\/[a-zA-Z0-9_.-]+$/.test(filename)&&fs.existsSync(dir+filename)){
     if(filename.includes('NoteEditor-')){const once=chunk;chunk=true;if(action==="fail"&&!once)return route.abort()}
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
  const side=name=>p.locator(".sidebar .side-main").filter({hasText:new RegExp("^"+name)}).first().click()
  const wait=async()=>{await Promise.race([started,p.waitForTimeout(2500).then(()=>{throw Error("no held read")})])}
  if(action==="scene"){
    const go=async()=>{
     await side("Learning")
     await p.locator('.sh-name[data-to="Note"]').first().click()
     await p.locator(".note-diagram").first().waitFor()
    }
    await go()
    await wait()
    await side("Home")
    await p.locator(".home .home-go").waitFor()
    await p.locator(".note-diagram").waitFor({state:"detached"})
    await go()
    await p.locator(".note-diagram svg").first().waitFor()
    release()
    await p.waitForFunction(()=>!window.__ORE_PENDING)
    const d=p.locator(".note-diagram").first()
    info.preview=await d.locator(".note-diagram-view").textContent()
    await d.click()
    await p.waitForFunction(()=>window.openedLabel!==undefined)
    info.clicked=await p.evaluate(()=>window.openedLabel)
    info.diagramReads=diagramReads
    info.showing=await p.getByRole("dialog").first().innerText()
  }
  if(action==="feed"){
    await side("Feed")
    await wait()
    await side("Home")
    await p.locator(".home .home-go").waitFor()
    await p.waitForTimeout(100)
    info.before=await p.evaluate(()=>window.armed.size)
    const count=()=>calls.filter(x=>x==="feed").length
    const n=count()
    release()
    await p.waitForFunction(()=>!window.__ORE_PENDING)
    await p.waitForTimeout(50)
    info.after=await p.evaluate(()=>window.armed.size)
    if(!info.before&&info.after===1){
      for(let i=0;i<13;i++)await p.evaluate(async()=>{for(const f of [...window.armed.values()])await f()})
    }
    info.extra=count()-n
    info.remaining=await p.evaluate(()=>window.armed.size)
  }
  console.log(JSON.stringify({...info,calls,issues}))
 }catch(e){console.error(e.message,await p.evaluate(()=>document.body.innerText.slice(0,560)),{other:[...other],issues,calls,startAssets});throw e}
 finally{await p.close()}
}
async function main(){
 const browser=await webkit.connect("ws://[::1]:2360/")
 const context=await browser.newContext(phone?{viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:2}:{viewport:{width:1280,height:800},deviceScaleFactor:2})
 try{
  await run(context,"base",r==="1"?"light":"dark",false)
 }finally{await context.close()}
}
main().then(()=>process.exit(0),e=>{console.error(e);process.exit(1)})
