// Mac Feed only. Scripted bridge and interval ticks, no CLI, AI, sites, or real timers.
import { strict as assert } from "node:assert";
import { Window } from "../../../apps/desktop/node_modules/happy-dom/lib/index.js";
import { act, createElement } from "../../../apps/desktop/node_modules/react/index.js";
const w = new Window();
for (const k of ["window", "document", "HTMLElement", "HTMLIFrameElement", "navigator", "Node", "Element"]) {
  Object.defineProperty(globalThis, k, {configurable:true, writable:true, value:k==="window"?w:w[k]});
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { createRoot } = await import("../../../apps/desktop/node_modules/react-dom/client.js");
const feed = await Bun.file(import.meta.dir+"/../../../apps/desktop/src/Feed.tsx").text();
const body = feed.match(/  const linesTimer = [\s\S]*?clearInterval\(linesTimer.current\), \[\]\);/)![0];
const render = [
  'import { useRef, useEffect } from "../../../apps/desktop/node_modules/react/index.js";',
  'import { useFeedRead } from "../../../apps/desktop/src/feed-actions.ts";',
  'import { ore } from "../../../apps/desktop/src/ore.ts";',
  ...feed.match(/^const TEACH_POLL.+$/gm)!,
  'export function Page({capture}){',
  '  const { data, setData, check } = useFeedRead(0, ()=>{}, { teaching: awaitLines, checkError: ()=>{} });',
  '  capture(check);',
  body,
  '  return data?.posts[0]?.teach ?? "";',
  '}',
].join("\n");
let time=0;
const pending=new Map<number,()=>Promise<void>>();
const oldClear=globalThis.clearInterval;
w.setInterval = ((f,ms)=>{assert.equal(ms,10_000);pending.set(++time,f);return time;}) as never;
globalThis.clearInterval = ((id:number)=>{if(!pending.delete(id))oldClear(id)}) as never;
for (const fix of [false,true]) {
  const path = import.meta.dir+(fix?"/feed-after.ts":"/feed-before.ts");
  const changed = render.replace("function awaitLines() {", "const here = useRef(true); function awaitLines() { if (!here.current) return;")
    .replace("useEffect(() => () => clearInterval(linesTimer.current), []);", "useEffect(() => { here.current = true; return () => { here.current = false; clearInterval(linesTimer.current); }; }, []);");
  await Bun.write(path,fix?changed:render);
  const { Page } = await import(path);
  for (const mode of ["open", "refresh", "live"]) {
    const late=Promise.withResolvers<any>();
    const calls:string[]=[];
    const d=(teaching:boolean, teach?:string)=>({posts:[{url:"post", teach}],feeds:[],teaching});
    let released=false;
    w.__TAURI_INTERNALS__={ invoke:async (_:string,{args}:{args:string[]})=>{
      calls.push(args.join(" "));
      if(args[0]!=="feed") throw Error(args.join(" "));
      if(args.includes("--cached"))return null;
      if(!released && mode==="refresh" && !args.includes("--refresh")) return d(false);
      if(!released) return late.promise;
      return mode==="live"?d(false,"ready"):d(true);
    }};
    const host=w.document.createElement("div");
    w.document.body.append(host);
    const root=createRoot(host);
    let check;
    await act(async()=>{root.render(createElement(Page,{capture:f=>{check=f}}));});
    if(mode==="refresh") await act(async()=>{void check();});
    assert(calls.includes(mode==="refresh"?"feed --refresh":"feed"));
    if(mode!=="live") await act(async()=>root.unmount());
    const start=calls.length;
    released=true;
    await act(async()=>{late.resolve(d(true));await new Promise<void>(r=>setImmediate(r));});
    const intervals=pending.size;
    for(let t=0;t<14 && pending.size;t++) await act(async()=>{for (const tick of [...pending.values()]) await tick();});
    const polls=calls.length-start;
    console.log({fix,mode,intervals,polls,remaining:pending.size,display:host.textContent});
    if(mode==="live") {
      assert.equal(host.textContent,"ready");
      assert.equal(polls,1);
      await act(async()=>root.unmount());
    } else if(fix) assert.equal(polls,0);
    assert.equal(pending.size,0);
    host.remove();
  }
}
globalThis.clearInterval=oldClear;
await w.happyDOM.close();
