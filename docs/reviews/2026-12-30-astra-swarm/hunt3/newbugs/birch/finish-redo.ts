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
const doc={id:"test", status:"reading", title:"Recalling", body:"One sentence", skills:[]};
let toast, saves=0, redone=0;
w.__TAURI_INTERNALS__ = { invoke: async (command,{args}) => {
  if (args[0] === "status") { ++saves; throw new Error("Disk full"); }
}};
function App(){
  toast=useToast();
  return h(HintProvider,{},h(Finish,{doc,blocked:false,setReveal(){},notify:toast.notify,onCancel(){},onDone(){},flushNotes:async()=>true,onNotes(){}}),toast.view);
}
try {
  await act(async()=>root.render(h(App)));
  await act(async()=>{
    toast.notify("Added Key point","quiet",async()=>{},async()=>{redone++;});
    toast.history.undo();
  });
  const name=toast.history.redoName;
  assert.equal(name,"Added Key point");
  await act(async()=>host.querySelector(".quiz-foot .quiz-ghost").click());
  assert.equal(saves,1);
  assert.match(host.textContent,/disk full/i);
  const after=toast.history.redoName ?? "none";
  await act(async()=>{toast.history.redo();});
  console.log({version:base?"4e4f32f9b":"HEAD", before:name, after, redone, saves});
  assert.equal(redone,1,"A refused Finish must preserve the unrelated Redo");
} finally {
  await act(async()=>root.unmount());
  await w.happyDOM.close();
}
