// Run each in its own process: VITE_PHONE=1 bun codex-out/newbugs/links.ts 4e4f32f9b   (then HEAD)
// The navigation shell is real, leaf screens supply only the requested callbacks.
import assert from "node:assert/strict";
import { mock } from "bun:test";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
const rev = process.argv[2] === "4e4f32f9b" ? "4e4f32f9b" : "HEAD";
const requireApp = createRequire(new URL("../../apps/desktop/package.json", import.meta.url));
const { Window } = requireApp("happy-dom");
const w = new Window({width:390,height:844});
w.document.write("<!doctype html><html><body></body></html>");
for (const name of "window document localStorage navigator CSS Event MouseEvent CustomEvent KeyboardEvent PointerEvent HTMLElement Element HTMLButtonElement HTMLInputElement HTMLTextAreaElement Node NodeFilter Range MutationObserver ResizeObserver IntersectionObserver getComputedStyle requestAnimationFrame cancelAnimationFrame matchMedia addEventListener removeEventListener dispatchEvent innerHeight innerWidth".split(" ")) {
  const v = w[name];
  if (v !== undefined) Object.defineProperty(globalThis, name, {configurable:true,writable:true,value:/^[a-z]/.test(name) && typeof v==="function" ? v.bind(w) : v});
}
w.HTMLElement.prototype.animate=undefined;globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const {act,createElement:h}=requireApp("react");
const {createRoot}=requireApp("react-dom/client");
const items=["passage","reference"].map((id,i)=>({id,title:id,type:"article",skills:["botany"],status:"reading",captured_at:"2026-01-01"}));
const skills=[{id:"botany",name:"Botany",priority:"P1"}];
mock.module("../../apps/desktop/src/phone/core",()=>({
  shareOpen:async()=>null,shareSkills(){},fill:async()=>{},rereadLocal:async()=>{},pull:async()=>false,
  run:async ([cmd])=> cmd==="ls" ? {items,unavailable:[]} : cmd==="skills"?skills:[],
}));
let review,reader,page;
mock.module("../../apps/desktop/src/Review",()=>({Review:(props)=>{review=props;return h("div",{className:"review"},"Review")},EditCard:()=>null,editDrafts:{},sameText:()=>false}));
mock.module("../../apps/desktop/src/Reader",()=>({Reader:(props)=>{reader=props;return h("div",{className:"reader"},props.id)}}));
mock.module("../../apps/desktop/src/SkillPage",()=>({SkillPage:(props)=>{page=props;return h("div",{},props.skill.name+" "+props.sub)}}));
let loaded = false;
Bun.plugin({name:"pick-phone-revision",setup(build){
  build.onLoad({filter:/\/phone\/PhoneApp\.tsx$/},()=>{
    loaded=true;
    return {contents:execFileSync("git",["show",rev+":apps/desktop/src/phone/PhoneApp.tsx"],{encoding:"utf8"}),loader:"tsx"};
  });
}});
const {HintProvider}=await import("../../apps/desktop/src/Hint");
const {PhoneApp,PLACE}=await import("../../apps/desktop/src/phone/PhoneApp");
assert(loaded);
localStorage.setItem(PLACE,JSON.stringify({tab:"sources",review:{pick:null},openId:null,skill:null}));
const root=createRoot(document.body.appendChild(document.createElement("div")));
const top=()=>[...document.querySelectorAll(".phone-app > .phone-full")].at(-1);
const doIt=async(fn)=>{await act(async()=>{fn()});console.log(rev,top()?.innerText,localStorage.getItem(PLACE));};
try {
  await doIt(()=>root.render(h(HintProvider,null,h(PhoneApp))));
  await doIt(()=>review.onOpenSource("passage","ann:abc","checked"));
  await doIt(()=>reader.onShowSide("note"));
  await doIt(()=>reader.onOpenLink({kind:"skill",id:"botany"}));
  assert(top()?.querySelector(".phone-skill"));
  await doIt(()=>page.onSub("note"));
  await doIt(()=>page.onOpen({kind:"item",id:"reference"}));
  assert.equal(reader.id,"reference");
  await doIt(()=>top().querySelector(".phone-back").click());
  assert(top()?.querySelector(".phone-skill") && page.sub==="note" && !page.blocked,"Back from the reference should reveal the Botany note where I opened it [F1001]");
}finally{
  await act(async()=>root.unmount());
  await w.happyDOM.abort();
}
