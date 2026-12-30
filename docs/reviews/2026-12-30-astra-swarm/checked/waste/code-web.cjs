const {webkit}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict')
const read=s=>fs.readFileSync(s,'utf8')
async function main(){
 const browser=await webkit.connect("ws://[::1]:2360/")
 const context=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:2})
 try{
 const page=await context.newPage()
 await page.addInitScript(()=>window.__ORE_BRIDGE=2368)
 await page.addInitScript({path:process.cwd()+"/apps/desktop/scripts/mock/tauri.js"})
 await page.route("**/*",route=>route.request().url().endsWith("/low.js")?route.fulfill({contentType:'application/javascript',body:read(__dirname+"/low.js")}):route.fulfill({contentType:'text/html',body:'<!doctype html><body><pre><code></code></pre></body>'}))
 await page.goto("http://localhost:2367/")
 const out=await page.evaluate(async ([a,b])=>{
  const l=await import("/low.js")
  const ready=Promise.resolve(l.createLowlight(l.common))
  if(!CSS.highlights)throw Error("CSS.highlights missing")
  const fn=[a,b].map(s=>new Function("loadLowlight",s+"\nreturn colour;")(()=>ready))
  const code=document.querySelector("code")
  const all=[]
  for(const rows of [3,32,128,1024]){
   code.textContent=JSON.stringify(Array.from({length:rows},(_,i)=>({id:i,name:"line-"+i,score:i+1})),null,2)
   const ms=[[],[]],inner=rows<32?80:rows<128?12:rows===128?5:1
   for(let rep=-3;rep<13;rep++){
    const result=[]
    for(const side of rep%2?[1,0]:[0,1]){
     let r
     const start=performance.now()
     for(let i=0;i<inner;i++) r=await fn[side](code,"json",()=>true)
     if(rep>=0)ms[side].push((performance.now()-start)/inner)
     result[side]=JSON.stringify([...r].map(([k,rs])=>[k,rs.map(x=>[x.startOffset,x.endOffset])]))
    }
    if(result[0]!==result[1] || result[0].length<20)throw Error("range mismatch")
   }
   const median=a=>a.slice().sort((a,b)=>a-b)[6]
   all.push({rows,bytes:code.textContent.length,lines:code.textContent.split("\n").length,inner,medians:ms.map(median),paired:median(ms[0].map((x,i)=>x-ms[1][i])),ms})
  }
  return all
 },require("./range-code.json"))
 for(const r of out)console.log(JSON.stringify(r))
 }finally{await context.close()}
}
main().then(()=>process.exit(0),e=>{console.error(e);process.exit(1)})
