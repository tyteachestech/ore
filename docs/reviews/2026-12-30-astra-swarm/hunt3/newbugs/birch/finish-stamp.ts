// Run twice, with "base" and then no argument. Supply the original Finish and Toast in memory.
import { execFileSync } from "node:child_process";
import { Window } from "../../../apps/desktop/node_modules/happy-dom/lib/index.js";
import { createElement as h, act } from "../../../apps/desktop/node_modules/react/index.js";
import { createRoot } from "../../../apps/desktop/node_modules/react-dom/client.js";
import assert from "node:assert/strict";
const base = process.argv[2] === "base", loaded = [];
if (base) Bun.plugin({
  name: "base",
  setup(b) {
    b.onLoad({filter: /\/apps\/desktop\/src\/(Finish|Toast)\.tsx$/}, ({path}) => {
      const file = path.slice(process.cwd().length+1);
      loaded.push(file);
      return {loader:"tsx", contents: execFileSync("git", ["show", "4e4f32f9b:" + file], {encoding:"utf8"})};
    });
  }
});
const w = new Window();
for(const k of "window document Event CustomEvent HTMLElement HTMLFormElement Element Node navigator localStorage CSS ResizeObserver MutationObserver getComputedStyle addEventListener removeEventListener requestAnimationFrame cancelAnimationFrame matchMedia".split(" ")) {
  const v = w[k];
  Object.defineProperty(globalThis,k,{configurable:true, writable:true,value:typeof v==="function" && /^[a-z]/.test(k) ? v.bind(w) : v});
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const {Finish} = await import("../../../apps/desktop/src/Finish.tsx");
const {useToast} = await import("../../../apps/desktop/src/Toast.tsx");
const {HintProvider} = await import("../../../apps/desktop/src/Hint.tsx");
if (base) assert.equal(new Set(loaded).size, 2);
const host=document.createElement("div");
document.body.append(host);
const root=createRoot(host);
import {mkdtempSync,rmSync} from "node:fs";
import {initLibrary} from "../../../packages/core/src/init.ts";
import {createItem,setItemStatus,findItem} from "../../../packages/core/src/items.ts";
const {ore} = await import("../../../apps/desktop/src/ore.ts");
const {statusArgs} = await import("../../../apps/desktop/src/list-actions.ts");
const {inQuotes} = await import("../../../apps/desktop/src/util.ts");
const {isDrafting} = await import("../../../apps/desktop/src/drafting.ts");
const scratch = mkdtempSync(import.meta.dir+"/stamp-");
const lib=await initLibrary(scratch);
const item=await createItem(lib,{type:"snippet",title:"Tides",body:"One sentence"});
const was="2025-08-10T14:27:03.012Z";
const doc={...await setItemStatus(lib,item.meta.id,"done",was),body:item.body};
let toast, writer, saved;
const calls=[];
w.__TAURI_INTERNALS__ = {invoke: async(_, {args})=>{
  if (args[0]==="status") {
    calls.push(args.slice(2));
    return writer = setItemStatus(lib,args[1],args[2],args.find(a=>a.startsWith("--at="))?.slice(5));
  }
  if(args[0]==="show") return {annotations:[]};
  if(args[0]==="enrich") return {item:doc.id,cards:[{}]};
}};
// Extract the unmodified base App.onDone callback from the Reader wiring.
const original=execFileSync("git",["show","4e4f32f9b:apps/desktop/src/App.tsx"],{encoding:"utf8"});
const code=original.match(/onDone=\{(\(\) => \{\n\s+\/\/ The panel showed[\s\S]*?\n\s+\})\}/)?.[1];
assert.ok(code?.includes('writeStatus(item, "done")'));
const onDone = ()=>{
  if (!base) return;
  const ctx={openItem:doc,openItemRef:{current:doc},setOpenId(){},setFinishing(){},refresh(){},inQuotes,isDrafting,
    notify:toast.notify,writeStatus:(item,to)=>ore("status",item.id,...statusArgs(item,to))};
  Function(...Object.keys(ctx),"return ("+code+")()")(...Object.values(ctx));
};
function App({open}) {
  toast=useToast();
  return h(HintProvider,{},open && h(Finish,{doc,blocked:false,setReveal(){},notify:toast.notify,onCancel(){},onDone,flushNotes:async()=>true,onNotes(){}}),toast.view);
}
const settle=async()=>{
  for(let i=0;i<4;i++){await new Promise(r=>setTimeout(r,10));await writer;}
};
try{
  await act(async()=>root.render(h(App,{open:true})));
  await act(async()=>{host.querySelector(".quiz-foot .quiz-ghost").click();await settle()});
  assert.equal(findItem(lib,doc.id).meta.finished_at,was);
  await act(async()=>{host.querySelector(".quiz-foot .quiz-go").click();await settle()});
  await act(async()=>root.render(h(App,{open:false})));
  await act(async()=>{toast.history.undo();await settle()});
  assert.equal(findItem(lib,doc.id).meta.status,"reading");
  await act(async()=>{toast.history.redo();await settle()});
  const restored=findItem(lib,doc.id).meta.finished_at;
  console.log({version:base?"4e4f32f9b":"HEAD",calls,was,restored});
  assert.equal(restored,was,"Redo dropped the original finish date");
}finally{
  await act(async()=>root.unmount());
  await w.happyDOM.close();
  rmSync(scratch,{recursive:true,force:true});
}

