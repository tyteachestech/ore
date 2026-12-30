// Headless React, isolated shared hook; no app or CLI. One commit boundary per completed rating.
// App.tsx:1517,2530-44 and PhoneApp.tsx:1608-41, SkillPage.tsx:266 keep this hook under Review.
import { strict as assert } from "node:assert";
import { Window } from "../../../apps/desktop/node_modules/happy-dom/lib/index.js";
import { act, createElement, useLayoutEffect } from "../../../apps/desktop/node_modules/react/index.js";
const w = new Window();
for (const k of ["window", "document", "HTMLElement", "HTMLIFrameElement", "navigator", "Node", "Element"]) {
  Object.defineProperty(globalThis, k, {configurable:true, writable:true, value:k==="window"?w:w[k]});
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { createRoot } = await import("../../../apps/desktop/node_modules/react-dom/client.js");
const { ore } = await import("../../../apps/desktop/src/ore.ts");
const base = import.meta.dir+"/../../../apps/desktop/src/";
const hook = (await Bun.file(base+"skill/SkillHome.tsx").text()).match(/export function useSkillOpening[\s\S]*?\n\}/)![0];
const session = await Bun.file(base+"review-session.ts").text();
const keyEffect=async(file:string,line:number,last:number)=>{
  const src=(await Bun.file(base+file).text()).split("\n").slice(line-1,last).join("\n")
  assert.ok(src.includes('window.addEventListener("keydown", onKey'))
  return src
}
const mac=await keyEffect("skill/SkillDesk.tsx",254,272)
const phone=await keyEffect("SkillPage.tsx",139,153)
const deps = [
  'import { useEffect, useRef, useState } from "../../../apps/desktop/node_modules/react/index.js";',
  'import { askAhead } from "../../../apps/desktop/src/ahead.ts";',
  'import { store } from "../../../apps/desktop/src/store.ts";',
  'import { useLibraryChanges } from "../../../apps/desktop/src/util.ts";',
  'import { opt } from "../../../apps/desktop/src/ore.ts";',
  ...session.match(/^export const (pickArgs|openingArgs) = .+$/gm)!
].join("\n");
for (const platform of ["mac","phone"]) for (const fix of [false,true]) {
  const path = import.meta.dir+"/"+platform+(fix?"-covered-after.ts":"-covered-before.ts");
  const updated = hook
    .replace("() => setAgain((n) => n + 1)", '() => { if (blocked) read.current = ""; else setAgain((n) => n + 1); }')
    .replace("}, []);", "}, [blocked]);");
  await Bun.write(path, deps+"\n"+(fix?updated:hook)+"\nexport function useKeys(blocked,window){\n"+(platform==="mac"?mac:phone)+"\n}");
  const { useSkillOpening,useKeys } = await import(path);
  let adds=0, removes=0; const keys={addEventListener(){adds++},removeEventListener(){removes++}};
  let ratings=0, calls=0, renders=0, commits=0;
  w.__TAURI_INTERNALS__ = { invoke: async (_:string, {args}:{args:string[]}) => {
    if(args[0]==="review") { ratings++; return {ts:"stub"+ratings}; }
    if(args[0]==="due") { calls++; return { first:{id:"next-"+ratings, question:"Q"+ratings} }; }
    throw Error(args.join(" "));
  }};
  const host = w.document.createElement("div");
  w.document.body.append(host);
  const root = createRoot(host);
  function Owner({blocked}:{blocked:boolean}){
    renders++;useKeys(platform==="mac" && blocked,keys);
    const first = useSkillOpening({id:"skills"},blocked);
    useLayoutEffect(()=>{commits++});
    return createElement("div", null, first?.question ?? "none");
  }
  const draw = (blocked:boolean)=>act(async()=>{root.render(createElement(Owner,{blocked}))});
  await draw(false);
  assert.equal(host.textContent,"Q0");
  await draw(true);
  renders=commits=adds=removes=0;
  let changed=0;
  const prev=host.innerHTML, before=calls;
  const start=performance.now(); for(let i=0;i<50;i++) {
    await act(async()=>{await ore("review","sample-"+i,"--rating=3")});
    if(prev!==host.innerHTML) changed++;
  }
  const covered = {msPerRating:(performance.now()-start)/50,platform,adds,removes,renders,commits,changed,reads:calls-before,ratings};
  await draw(false);
  console.log({fix,covered,readsOnReturn:calls-before,visible:host.textContent});
  assert.equal(host.textContent,"Q50");
  assert.equal(calls,2);
  assert.equal(changed,0);
  assert.equal(covered.adds,fix?0:50);assert.equal(covered.removes,covered.adds);
  if(fix) assert.equal(covered.commits,0);
  await act(async()=>{root.unmount()});
  host.remove();
}
await w.happyDOM.close();
