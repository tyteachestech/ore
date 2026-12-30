// Run from the repository root with bun codex-out/check-waste/jasper/covered.ts.
// The skill overview stays mounted with blocked=true during Review (App.tsx:1517,2531,2544;
// phone/PhoneApp.tsx:1641, SkillPage.tsx:266). A real hook in a minimal React host counts
// commits caused by 50 separately settled ratings. No native calls or files.
import assert from "node:assert/strict";
const dep = (name: string) => import(Bun.resolveSync(name, process.cwd() + "/apps/desktop"));
const { Window } = await dep("happy-dom");
const w = new Window();
for (const k of ["window","document","HTMLElement","Element","Node","MutationObserver","navigator","localStorage","addEventListener","removeEventListener","requestAnimationFrame","cancelAnimationFrame","Event","CustomEvent","getComputedStyle","matchMedia"]) {
  const v = w[k];
  Object.defineProperty(globalThis, k, { configurable: true, writable: true, value: typeof v === "function" && /^[a-z]/.test(k) ? v.bind(w) : v });
}
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT:true });
const { createRoot } = await dep("react-dom/client");
const { act, createElement, useLayoutEffect, useEffect, useRef, useState } = await dep("react");
const { store } = await import("../../../apps/desktop/src/store");
const { askAhead, dropAhead } = await import("../../../apps/desktop/src/ahead");
const { useLibraryChanges } = await import("../../../apps/desktop/src/util");
const { ReviewSession, openingArgs, pickArgs } = await import("../../../apps/desktop/src/review-session");
const { setPlayer } = await import("../../../apps/desktop/src/sfx");
setPlayer(() => {});
const code = await Bun.file("apps/desktop/src/skill/SkillHome.tsx").text();
const body = code.slice(code.indexOf("export function useSkillOpening"),code.indexOf("export type SkillHomeProps")).replace("export function","function");
assert(body.includes('store.follow(key, () => setAgain((n) => n + 1))'));
const trial = body.replace('store.follow(key, () => setAgain((n) => n + 1))',
  'store.follow(key, () => { read.current = ""; if (!blocked) setAgain((n) => n + 1); })')
  .replace("}, []);", "}, [blocked]);");
const env = { useEffect, useRef, useState, useLibraryChanges, store, askAhead, openingArgs, pickArgs };
const ts = new Bun.Transpiler({loader:"ts"});
const skill = {id:"science",name:"Science"};
const card = (j:number) => ({ id:"E"+j, question:"Question "+j, item:"book", kind:"card", answer:"A", rubric:[],state:"live" });
async function run(src:string) {
  dropAhead();
  const useSkillOpening = new Function(...Object.keys(env), ts.transformSync(src+"\n globalThis.__hook = useSkillOpening;"))(...Object.values(env)) || globalThis.__hook;
  let ratings = 0, reads = 0, commits = 0;
  w.__TAURI_INTERNALS__ = { invoke:async (_:string,{args:[cmd,sub]}:any)=>{
    if(cmd==="session") return {id:"S"};
    if(cmd==="review") return {ts:"t"+ ++ratings};
    if(cmd==="due"){
      reads++;
      return {first:card(ratings),queue:Array.from({length:60-ratings},(_,i)=>({id:"E"+(ratings+i),skills:[skill.id],state:"live",due:"2026-10-01T00:00:00Z",relearn:false,retrievability:0.8})),
        today:{goal_minutes:10, goal_ms:600000, active_ms:0, counts:true, met:false, due:60-ratings, exercises:60, new_waiting:0,skills:[]}};
    }
    if(cmd==="card") return card(ratings);
    return null;
  }};
  function Page({blocked}:{blocked:boolean}){
    const first=useSkillOpening(skill,blocked);
    useLayoutEffect(()=>{commits++});
    return createElement("span",null,first?.question);
  }
  const slot=document.body.appendChild(document.createElement("div"));
  const root=createRoot(slot);
  const draw=async(blocked:boolean)=>await act(async()=>root.render(createElement(Page,{blocked})));
  await draw(false);
  assert.equal(slot.textContent,"Question 0");
  await draw(true);
  const session = new ReviewSession();
  session.pick = [skill.id];
  session.screen = {notify:()=>Object.assign(()=>{}, {undo(){},hold(){}}), onClose(){}, onLogged(){}, shown:()=>null, unrated(){}, putOff(){}, press(){}};
  const stop=session.begin();
  await Bun.sleep(0);
  assert.equal(session.queue?.length,60);
  const at=commits, beforeReads=reads;
  let changes=0;
  for(let i=0;i<50;i++){
    assert.equal(session.queue?.[0]?.id,"E"+i);
    const before=slot.innerHTML;
    await act(async()=>session.rate({card:card(i),rating:3,answer:"",grade:null,inHead:false,noteSeen:true}));
    if(before!==slot.innerHTML)changes++;
  }
  const hiddenCommits=commits-at, hiddenReads=reads-beforeReads;
  assert.equal(ratings,50);assert.equal(session.reviewed,50);
  stop();
  session.gone();
  await draw(false);
  assert.equal(slot.textContent,"Question 50");
  const refreshes=reads-beforeReads;
  assert.equal(refreshes,1);
  await act(async()=>root.unmount());
  slot.remove();
  return {ratings,hiddenCommits,changes,hiddenReads,refreshes};
}
try {
  for(let i=0;i<2;i++){
    const before=await run(body), after=await run(trial);
    console.log({before,after});
    assert.equal(before.changes+after.changes,0);
    assert.equal(before.hiddenCommits,50);
    assert.equal(after.hiddenCommits,0);
  }
}finally{await w.happyDOM.close()}
