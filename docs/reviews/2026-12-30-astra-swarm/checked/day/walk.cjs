const {webkit}=require('playwright'), fs=require('node:fs'),path=require('node:path')
const out=__dirname+'/'+process.argv[2]+'-'+process.argv[3]+'-'+(process.argv[4]?process.argv[4]+'-':''),lib=path.resolve(__dirname,'../libs/check-day')
const timer=setTimeout(()=>process.exit(124),56500)
module.exports=async function walk(day,at,job,theme='light'){
 const browser=await webkit.connect('ws://[::1]:1760/',{timeout:6000})
 const ctx=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:2,colorScheme:theme})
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
 await p.addInitScript('window.__ORE_BRIDGE = 1762')
 await p.addInitScript({path:process.cwd()+'/apps/desktop/scripts/mock/tauri.js'})
 if(process.argv[2]==='memory'){
  await p.addInitScript(()=>{
   const edit=j=>{
    const answer=j.data??j,h=(answer.first??answer)?.history
    if(h){h.reviews=[[130,3,95],[40,3,120],[4,1,1],[3,3,3]].map(([d,rating,strong])=>({ts:new Date(Date.now()-d*864e5).toISOString(),rating,strong}));h.strong[2]=6;h.strong[3]=7}
    return j
   }
   window.__ORE_EDIT={card:edit,due:edit}
   window.__ORE_REPLY={review:{ts:new Date().toISOString(),due_next:new Date(Date.now()+3*864e5).toISOString()}}
  })
 }
 if(process.argv[2]==='archive'){
 const data=JSON.parse(fs.readFileSync(__dirname+'/sim-'+theme+'-good/archived.json'))
 await p.addInitScript(t=>window.__ORE_EDIT={today:()=>t},data)
 }
 const date=new Date(2026,11,29+day,...at.split(':').map(Number))
 await p.clock.setSystemTime(date)
 await p.goto('http://localhost:1761/',{waitUntil:'domcontentloaded',timeout:9000})
 await q('button:visible').first().waitFor({timeout:6500})
 await wait(700)
 await job({p,key,type,q,t,b,wait,now,jump,shot,text,dump,controls,save,idle,log,req,lib,out})
 }catch(e){log(String(e).slice(0,800));log((await text()).slice(-560));await controls();await shot("err");process.exitCode=1}
 finally{
 await wait(250)
 fs.writeFileSync(out+'events.ndjson',req.map(x=>JSON.stringify({args:x.args,now:x.now,status:x.status})).join('\n')+'\n')
 await ctx.close();await browser.close();clearTimeout(timer)
 }
}


