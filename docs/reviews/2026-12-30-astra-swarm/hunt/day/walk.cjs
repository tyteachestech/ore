const {webkit}=require('playwright'), fs=require('node:fs'),path=require('node:path')
const out=__dirname+'/', lib=path.resolve(out,'../libs/day'), state=out+'local.json'
const timer=setTimeout(()=>process.exit(124),56500)
module.exports=async function walk(day,at,job,theme='light'){
 const browser=await webkit.connect('ws://[::1]:1760/',{timeout:6000})
 const ctx=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:2,colorScheme:theme,...fs.existsSync(state)?{storageState:state}:{}})
 const p=await ctx.newPage()
 p.setDefaultTimeout(3800)
 const log=console.log, key=k=>p.keyboard.press(k), type=s=>p.keyboard.insertText(s), wait=n=>p.waitForTimeout(n), q=s=>p.locator(s), t=s=>p.getByText(s,{exact:true}).first(), b=name=>p.getByRole('button',{name,exact:typeof name==='string'}).first()
 const now=async()=>p.evaluate(()=>Date.now()), jump=async sec=>p.clock.setSystemTime(new Date(await now()+sec*1000))
 const shot=async name=>{await wait(250);await p.screenshot({path:out+name+'.png'})}
 const text=()=>q('body').innerText()
 const dump=async (n=1450)=>{await wait(320); const raw=await text(); log(raw.slice(0,n),raw.length>n?'...'+raw.slice(-440):'',await p.evaluate(()=>[document.activeElement.outerHTML.slice(0,90),window.__ORE_INFLIGHT]))}
 const controls=async()=>log((await q('button:visible,input:visible,textarea:visible,[contenteditable=true]:visible').evaluateAll(a=>a.slice(0,100).map(x=>x.getAttribute('aria-label')||x.placeholder||x.innerText||x.className))).join('|').slice(0,1800))
 const save=(name,o)=>fs.writeFileSync(out+name+'.json',JSON.stringify(o,null,2))
 const idle=async(n=5000)=>{await wait(170);await p.waitForFunction(()=>!window.__ORE_PENDING,null,{timeout:n});await wait(150)}
 p.on('pageerror',e=>log('pageerror',e.message.slice(0,160)))
 const req=[]
 p.on('response',async r=>{if(r.url().endsWith('/ore')&&r.request().method()==='POST'){const {args,now}=r.request().postDataJSON();const x={args,now,status:r.status()};req.push(x);try{x.answer=await r.json()}catch{} }})
 try{
 await p.addInitScript('window.__ORE_BRIDGE = 1768')
 await p.addInitScript({path:process.cwd()+'/apps/desktop/scripts/mock/tauri.js'})
 const date=new Date(2026,11,29+day,...at.split(':').map(Number))
 await p.clock.setSystemTime(date)
 await p.goto('http://localhost:1767/',{waitUntil:'domcontentloaded',timeout:9000})
 await q('button:visible').first().waitFor({timeout:6500})
 await wait(630)
 await job({p,key,type,q,t,b,wait,now,jump,shot,text,dump,controls,save,idle,log,req,lib,out})
 }catch(e){log(String(e).slice(0,800));if(!String(e).startsWith("Error: "))log((await text()).slice(-380));process.exitCode=1}
 finally{
 await wait(250)
 fs.appendFileSync(out+'events.ndjson',req.map(x=>JSON.stringify(x)).join('\n')+'\n')
 await ctx.storageState({path:state})
 await ctx.close();await browser.close();clearTimeout(timer)
 }
}

