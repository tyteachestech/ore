// bun codex-out/check-waste/jasper/feed.ts
// Mount the real useFeedRead and Feed's awaitLines + cleanup in React. The bridge
// controls reply order. A manually advanced interval counts ore calls without waiting.
import assert from "node:assert/strict";
const dep=(name:string)=>import(Bun.resolveSync(name,process.cwd()+"/apps/desktop"));
const {Window}=await dep("happy-dom");
const w=new Window();
for(const k of ["window","document","HTMLElement","Element","Node","MutationObserver","navigator","localStorage","addEventListener","removeEventListener","Event","CustomEvent"]){
  const v=w[k];
  Object.defineProperty(globalThis,k,{configurable:true,writable:true,value:typeof v==="function" && /^[a-z]/.test(k)?v.bind(w):v});
}
Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
const {createRoot}=await dep("react-dom/client");
const {act,createElement,useRef,useEffect}=await dep("react");
const {useFeedRead}=await import("../../../apps/desktop/src/feed-actions");
const {ore}=await import("../../../apps/desktop/src/ore");
const code=await Bun.file("apps/desktop/src/Feed.tsx").text();
const timer=code.slice(code.indexOf("const linesTimer ="),code.indexOf("// Not when it mounts beside"));
const constants=code.slice(code.indexOf("const TEACH_POLL_MS"),code.indexOf("/** Where a post's title"));
assert(timer.includes("useEffect(() => () => clearInterval(linesTimer.current), []);"));
const trial=timer.replace("function awaitLines() {","const mounted=useRef(false); function awaitLines() { if (!mounted.current) return;")
  .replace("useEffect(() => () => clearInterval(linesTimer.current), []);",
    "useEffect(() => { mounted.current=true; return () => { mounted.current=false; clearInterval(linesTimer.current); }; }, []);");
const ts=new Bun.Transpiler({loader:"ts"});
async function measure(src:string,stage:"initial"|"refresh"|"live",activePolls:number){
  const timers=new Map<number,()=>Promise<void>>();
  let last=0,after=0,closed=false,polled=0,asking=false;
  const fakeWindow={setInterval:(f:()=>Promise<void>,ms:number)=>{assert.equal(ms,10000);timers.set(++last,f);return last}};
  const env={useFeedRead,useEffect,useRef,ore,window:fakeWindow,clearInterval:(i:number)=>timers.delete(i)};
  const Page=new Function(...Object.keys(env),ts.transformSync(constants+
    '\nreturn function Page(){const {setData}=useFeedRead(0,()=>{},{teaching:awaitLines,checkError:()=>{}});\n'+src+'\nreturn null;};'))(...Object.values(env));
  const loaded={posts:[{url:"local:1"}],feeds:[{url:"local:feed",checked_at:new Date().toISOString()}]};
  let answer!:()=>void;
  const held=new Promise(r=>{answer=()=>r({...loaded,teaching:true})});
  w.__TAURI_INTERNALS__={invoke:async(_cmd:string,{args:[cmd,flag]}:any)=>{
    assert.equal(cmd,"feed");
    if(closed)after++;
    if(flag==="--cached")return null;
    if(stage==="refresh" && !asking && !flag)return {...loaded,feeds:[{url:"local:feed"}]};
    if(!asking){assert.equal(flag,stage==="refresh"?"--refresh":undefined); asking=true;return held}
    polled++;
    return {...loaded,teaching:polled<activePolls};
  }};
  const slot=document.body.appendChild(document.createElement("div"));
  const root=createRoot(slot);
  const leave=async()=>{await act(async()=>root.unmount());closed=true;slot.remove()};
  await act(async()=>root.render(createElement(Page)));
  assert(asking);
  if(stage!=="live")await leave();
  await act(async()=>{answer();await Bun.sleep(0)});
  const armed=timers.size;
  for(let tick=0;tick<13 && timers.size;tick++){
    await act(async()=>{for(const f of [...timers.values()])await f()});
  }
  if(!closed)await leave();
  assert.equal(timers.size,0);
  return {armed,polled,after};
}
try {
  for(const [stage,n] of [["initial",1],["refresh",3],["refresh",20],["live",3]] as const){
    const before=await measure(timer,stage,n), after=await measure(trial,stage,n);
    console.log({stage,n,before,after});
    assert.equal(before.polled,Math.min(12,n));
    if(stage==="live")assert.deepEqual(before,after);
    else{assert.equal(before.after,before.polled);assert.equal(after.armed+after.after,0)}
  }
}finally{await w.happyDOM.close()}
