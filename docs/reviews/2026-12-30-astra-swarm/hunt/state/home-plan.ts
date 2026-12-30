import assert from "node:assert/strict";
const dep = (s: string) => import(Bun.resolveSync(s, import.meta.dir + "/../../apps/desktop"));
const { Window } = await dep("happy-dom");
const w = new Window();
for (const k of ["window", "document", "HTMLElement", "HTMLInputElement", "Element", "Node", "NodeFilter", "CustomEvent", "Event", "DOMRect",
  "navigator", "CSS", "localStorage", "MutationObserver", "ResizeObserver", "IntersectionObserver", "getComputedStyle",
  "requestAnimationFrame", "cancelAnimationFrame", "addEventListener", "removeEventListener", "matchMedia"]) {
  const v = w[k];
  Object.defineProperty(globalThis, k, { configurable: true, writable: true,
    value: typeof v === "function" && /^[a-z]/.test(k) ? v.bind(w) : v });
}
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const { createElement: h, act } = await dep("react");
const { createRoot } = await dep("react-dom/client");
const { Home } = await import("../../apps/desktop/src/Home");
const { HintProvider } = await import("../../apps/desktop/src/Hint");
const { wakeOpenScreens } = await import("../../apps/desktop/src/util");
const slot = document.createElement("div");
document.body.append(slot);
const app = createRoot(slot);
import {mkdtempSync,mkdirSync,rmSync} from "node:fs";
import {initLibrary} from "../../packages/core/src/init";
import {tryingNow,addTry,planTry} from "../../packages/core/src/tries";
const root=mkdtempSync(import.meta.dir+"/home-");
process.env.ORE_LIBRARY=root;
mkdirSync(root+"/.git");
let seed=2203;
const roll=(n:number)=>((seed=seed*16807%2147483647)%n);
try {
  const skill = { id: "writing", name: "Writing", priority: "P2" } as const;
  const lib=await initLibrary(root,[skill]);
  const first=(await addTry(lib,{skill:skill.id,plan:"Start with a question"})).tried.id;
  const second=(await addTry(lib,{skill:skill.id,plan:"Consider objections"})).tried.id;
  let pending:(()=>void)[]=[];
  let delay=false, replies=0;
  const today={ goal_minutes: 10, goal_ms: 600000, active_ms: 0, counts: true, due: 0,
      estimate_ms: 0, no_skill_due: 0, week: [], unreadable: [], skills: [] };
  w.__TAURI_INTERNALS__ = { invoke: async (_: string, {args}:{args:string[]}) => {
    if (args[0]==="today") return today;
    assert.equal(args[0],"tries");
    assert(args.includes("--now"));
    const saved=tryingNow(lib);
    if(delay) await new Promise<void>(resolve=>pending.push(resolve));
    replies++;
    return saved;
  }};
  const noop=()=>{};
  const visits:any[]=[];
  await act(async()=>app.render(h(HintProvider,null,h(Home,{skills:[skill],items:[],reload:0,blocked:false,
    onReview:noop,onOpenSkill:(...args:any[])=>visits.push(args),onOpenSource:noop,notify:noop}))));
  let count=0;
  const check=async()=>{
    const fresh=tryingNow(lib)[0]!;
    assert(fresh);
    const b=slot.querySelector<HTMLButtonElement>(".home-try-open")!;
    assert(b);
    assert(b.textContent.includes(fresh.note!),"wrong plan shown");
    await act(async()=>b.click());
    assert.deepEqual(visits.at(-1),[fresh.activeSkill,"try:"+fresh.id]);
    ++count;
  };
  await check();
  delay=true;
  let refused=0;
  for(let i=0;i<32;i++){
    await act(async()=>wakeOpenScreens());
    const target=roll(2)?first:second;
    if(roll(4)===0){
      await assert.rejects(planTry(lib,target,{plan:"Never saved",ifFields:{plan:"stale"}}),/changed/);
      ++refused;
    } else await planTry(lib,target,{pick:true});
    await act(async()=>wakeOpenScreens());
    await planTry(lib,target,{plan:"Practice version "+i});
    await act(async()=>wakeOpenScreens());
    assert.equal(pending.length,3);
    while(pending.length) await act(async()=>{pending.splice(roll(pending.length),1)[0]!()});
    await check();
  }
  console.log({matched:count,replies,refused});
} finally {
  await act(async()=>app.unmount());
  rmSync(root,{recursive:true,force:true});
  await w.happyDOM.close();
}
