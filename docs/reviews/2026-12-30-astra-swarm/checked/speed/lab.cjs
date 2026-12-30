const {webkit}=require("playwright"),fs=require("fs");
const phone=process.argv.includes('phone'), trial=process.argv.includes('trial'), wait=ms=>new Promise(r=>setTimeout(r,ms));
const file=process.argv.find(s=>s.endsWith(".jsonl"));
function probe({phone,trial,clear}) {
 if(clear)localStorage.clear();
 window.mobile=phone;window.trial=trial;
 const now=()=>performance.now(), counts={commit:0,reads:0,call:0,resize:0};let excluded=false;
 const commands=[],resizes=[];
 window.__REACT_DEVTOOLS_GLOBAL_HOOK__={supportsFiber:true,renderers:new Map(),inject(r){this.renderers.set(1,r);return 1},onCommitFiberRoot(){counts.commit++},onCommitFiberUnmount(){},checkDCE(){}};
 const desc=(proto,name)=>Object.getOwnPropertyDescriptor(proto,name);
 for (let type of [Element,HTMLElement,Range,Window])for(let key of ['getBoundingClientRect','getClientRects','offsetLeft','offsetTop','offsetWidth','offsetHeight','scrollHeight','scrollWidth','clientWidth','clientHeight','clientTop','clientLeft','scrollLeft','scrollTop','offsetParent']) {
   let p=type.prototype,d=desc(p,key);if(!d?.configurable)continue;
   let k=d.get?'get':'value',f=d[k];if(typeof f!=='function')continue;
   Object.defineProperty(p,key,{...d,[k]:function(...a){if(!excluded)counts.reads++;return f.apply(this,a)}})
 }
 const RO=ResizeObserver;
 window.ResizeObserver=class extends RO {constructor(cb){super((es,self)=>{counts.resize+=es.length;cb(es,self)})}};
 if(!phone){
  const T=window.__TAURI_INTERNALS__,orig=T.invoke;
  T.invoke=async function(cmd,o){
   if(cmd!=='ore')return orig(cmd,o);
   const a=o.args, row={cmd:a.slice(0,5).join(' '),s:now()};commands.push(row); counts.call++;
   try{let res=await orig(cmd,o);if(window.edit)res=window.edit(a,res);return res} catch(e){row.err=String(e);throw e}finally{row.e=now()}
  };
 }else{
  let pending=0;
  Object.defineProperty(window,'__ORE_PENDING',{get(){return pending},set(v){if(v>pending){commands.push({s:now(),cmd:'run'});counts.call++}pending=v}});
  window.__ORE_SLOW=new Proxy({},{get(o,k){commands.push({cmd:k,e:now()})}});
 }
 if(typeof AudioNode!=='undefined'){
  const orig=AudioNode.prototype.connect,out=new WeakMap();
  AudioNode.prototype.connect=function(o,...a){if(o!==this.context.destination)return orig.call(this,o,...a);
    if(!out.has(o)){let g=this.context.createGain();g.gain.value=0;orig.call(g,o);out.set(o,g)}orig.call(this,out.get(o),...a);return o}
 }
 Object.assign(window,{counts,commands,$:s=>document.querySelector(s),all:s=>[...document.querySelectorAll(s)],by:(s,r)=>all(s).find(x=>r.test(x.textContent)),id:()=>vis('.review-q')?.closest('.review-card')?.dataset.id,
 vis:(s,hit=true)=>{
  let el=typeof s==='string'?$(s):s;if(!el)return;
  const r=el.getBoundingClientRect(),l=Math.max(0,r.left),t=Math.max(0,r.top),b=Math.min(innerHeight,r.bottom),right=Math.min(innerWidth,r.right);
  if(l>=right||t>=b||getComputedStyle(el).visibility==='hidden')return;
  return (!hit||el.contains(document.elementFromPoint((l+right)/2,(t+b)/2)))?el:undefined
 },
 async measure(name,act,test,limit=4800){
  const before={...counts},at=act?now():0,ix=commands.length;
  let frames=0,prev=at,max=0;
  if(act)act();
  return new Promise((resolve,reject)=>{
   const frame=()=>{
    frames++;const t=now();max=Math.max(max,t-prev);prev=t;
    if(t-at>limit)return reject(new Error('timeout '+name));
    let yes;
    try{excluded=true;yes=test()}catch(e){reject(e);return}finally{excluded=false}
    if(!yes)return requestAnimationFrame(frame);
    setTimeout(()=>{
     const end=now();
     const row={name,ms:Math.round(end-at),raf:Math.round(t-at),frames,max:Math.round(Math.max(max,end-t))};
     for(let k in counts)row[k]=counts[k]-before[k];
     row.log=commands.slice(ix).map(x=>[x.cmd,x.s==null?null:Math.round(x.s-at),x.e==null?null:Math.round(x.e-at),x.err]);
     resolve(row)
    },0)
   };requestAnimationFrame(frame)
  })
 }});
 window.launch=measure("launch",null,()=>vis(".home .home-go")&&!$(".home .home-go").disabled,14000);launch.catch(()=>{});
}
async function run(task,{init,route,clear=true}={}){
 const b=await webkit.connect('ws://[::1]:1760/',{timeout:4000});
 let ctx,p;const timer=setTimeout(async()=>{console.error('53s cap');await ctx?.close();await b.close();process.exit(2)},53000);
 try {
 ctx=await b.newContext(phone?{viewport:{width:390,height:844},isMobile:true,hasTouch:true}:{viewport:{width:1280,height:800},deviceScaleFactor:2});
 const record=(row,meta={})=>{if(!row)throw Error("empty step");const data={phone,trial,...row,...meta};if(file)fs.appendFileSync(__dirname+'/'+file,JSON.stringify(data)+'\n');console.log([row.name,row.ms,row.call,row.commit,row.reads,row.resize,process.env.DEBUGLOG?JSON.stringify(row.log):''].join(' '));return row};
 const fresh=async()=>{
 if(p)await p.close();
 p=await ctx.newPage();p.setDefaultTimeout(4000);
 p.on('pageerror',e=>console.error('page error',e.message.slice(0,200)));
 if(phone)await p.addInitScript('window.__TAURI_INTERNALS__ ??= { convertFileSrc: (p) => "/library-file" + p, transformCallback: () => 0, invoke: () => Promise.reject(new Error("no Tauri here")) }');
 else {await p.addInitScript("window.__ORE_BRIDGE = 1765");await p.addInitScript({path:process.cwd()+"/apps/desktop/scripts/mock/tauri.js"})}
 await p.addInitScript(probe,{phone,trial,clear});
 if(init)await p.addInitScript(init,{trial,phone});
 if(route)await route(p);
 await p.goto('http://localhost:'+(phone?1766:1764)+'/',{waitUntil:'domcontentloaded',timeout:12500});
 const launch=await p.evaluate(()=>window.launch);
 return {p,launch}
 };
 await task({fresh,record,wait,phone,trial,settle:async(ms=160)=>{await wait(ms);await p.waitForFunction(()=>!window.__ORE_PENDING);await wait(45)},dump:async()=>console.log(await p.evaluate(()=>({text:document.body.innerText.slice(0,700),buttons:all("button,[role=button],[contenteditable]").filter(x=>x.offsetWidth).map(x=>[x.className,x.getAttribute('aria-label')||x.textContent.slice(0,35)].join(' / ')).slice(-42),log:commands.slice(-16),counts})))});
 }catch(e){console.error(e);console.log(await p?.evaluate(()=>[document.body?.innerText.slice(0,1000),window.commands?.slice(-18),location.href]).catch(()=>null));process.exitCode=1}
 finally{await ctx?.close();await b.close();clearTimeout(timer)}
}
module.exports={run,phone,trial};
if(require.main===module)run(async({fresh,record,settle,dump})=>{const {p,launch}=await fresh();record(launch);await settle(450);await dump()})
