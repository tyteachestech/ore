// Run twice, with "base" and then no argument. Supply the original Ten minutes hook in memory.
import { execFileSync } from "node:child_process";
import { Window } from "../../../apps/desktop/node_modules/happy-dom/lib/index.js";
import { createElement as h, act } from "../../../apps/desktop/node_modules/react/index.js";
import assert from "node:assert/strict";
const base = process.argv[2] === "base", loaded = [];
if (base) Bun.plugin({
  name: "base",
  setup(b) {
    b.onLoad({filter: /\/apps\/desktop\/src\/skill\/recall-run\.tsx$/}, ({path}) => {
      const file = path.slice(process.cwd().length+1);
      loaded.push(file);
      return {loader:"tsx", contents: execFileSync("git", ["show", "4e4f32f9b:" + file], {encoding:"utf8"})};
    });
  }
});
const w = new Window();
for(const k of "window document Event CustomEvent HTMLElement HTMLTextAreaElement HTMLFormElement Element Node navigator localStorage CSS ResizeObserver MutationObserver getComputedStyle addEventListener removeEventListener requestAnimationFrame cancelAnimationFrame matchMedia".split(" ")) {
  const v = w[k];
  Object.defineProperty(globalThis,k,{configurable:true, writable:true,value:typeof v==="function" && /^[a-z]/.test(k) ? v.bind(w) : v});
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const {createRoot} = await import("../../../apps/desktop/node_modules/react-dom/client.js");
const {useSkillRecall} = await import("../../../apps/desktop/src/skill/recall-run.tsx");
const {drafts} = await import("../../../apps/desktop/src/Forge.tsx");
const {HintProvider} = await import("../../../apps/desktop/src/Hint.tsx");
const {askedToday} = await import("../../../apps/desktop/src/try-asked.ts");
if(base) assert.ok(loaded.some(f=>f.endsWith("skill/recall-run.tsx")));
const host=document.createElement("div");
document.body.append(host);
const root=createRoot(host);
const plan={id:"demo",item:"book",note:"Ask first",status:"open",active:true,point:true};
const words="I paused before answering this time";
let recall;
w.__TAURI_INTERNALS__={invoke:async (_,{args})=>args[0]==="settings"?{review:{ask_plans:true}}:[]};
function Page(){
  recall=useSkillRecall({
    skill:{id:"test",name:"Learning"},notes:{text:"Note"},tries:{ts:[plan]},
    parts:[{heading:"Retrieval",depth:2,lines:["A quiz"]}],blocked:false,
    notify(){},host:{current:host},toPart(){},tenButton:()=>null,onOpenSource(){},onPassage(){}
  });
  return h(HintProvider,{},recall.view);
}
const click=selector=>act(async()=>host.querySelector(selector).click());
const reopen='[aria-label="Skip to Your try"]';
try{
  await act(async()=>root.render(h(Page)));
  await act(async()=>recall.onTen());
  await click(reopen);
  assert.equal(askedToday(plan.id),true);
  await act(async()=>{
    const el=host.querySelector(".ten-try textarea");
    Object.getOwnPropertyDescriptor(w.HTMLTextAreaElement.prototype,"value").set.call(el,words);
    el.dispatchEvent(new w.Event("input",{bubbles:true}));
  });
  assert.equal(drafts.get(plan.id),words);
  await click('[aria-label="Back to Recall a part"]');
  const steps=Array.from(host.querySelectorAll(".ten-seg")).map(n=>n.textContent);
  if(host.querySelector(reopen)) await click(reopen);
  const returned=host.querySelector(".ten-try textarea")?.value??null;
  console.log({version:base?"4e4f32f9b":"HEAD",steps,kept:drafts.get(plan.id),returned});
  assert.equal(returned,words,"Lost the way back to an unsent reflection in this same run");
}finally{
  await act(async()=>root.unmount());
  await w.happyDOM.close();
}

