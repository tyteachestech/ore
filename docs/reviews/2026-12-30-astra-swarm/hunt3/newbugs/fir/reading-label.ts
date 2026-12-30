// bun codex-out/newbugs/fir/reading-label.ts [base]
// Real PhoneApp Reading rows and core FTS4, with the skill shell and driver stubbed.
import { mock } from "bun:test";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, relative } from "node:path";
import assert from "node:assert/strict";
const base = process.argv[2] === "base";
process.env.VITE_PHONE="1";
process.env.ORE_LIBRARY=import.meta.dir;
process.env.ORE_NO_ENRICH="1";
const loaded:string[]=[];
if(base) Bun.plugin({name:"base-reading",setup(b){
  b.onLoad({filter:/\/(apps\/desktop\/src\/phone\/(PhoneApp\.tsx|sqlite\.ts)|packages\/core\/src\/db\.ts)$/},({path})=>{
    const file=relative(process.cwd(),path);
    loaded.push(file);
    return {contents:execFileSync("git",["show","4e4f32f9b:"+file],{encoding:"utf8"}),loader:path.endsWith(".tsx")?"tsx":"ts"};
  });
}});
const desk = join(process.cwd(),"apps/desktop");
const {Window}=await import(Bun.resolveSync("happy-dom",desk));
const {act,createElement:el}=await import(Bun.resolveSync("react",desk));
const w=new Window({width:390,height:844});
w.document.write("<!doctype html><html><body></body></html>");
for (const k of ["window","document","HTMLElement","HTMLInputElement","Node","Element","Range","NodeFilter","MutationObserver","ResizeObserver","getComputedStyle","navigator","CustomEvent","requestAnimationFrame","cancelAnimationFrame","dispatchEvent","addEventListener","removeEventListener","Event","CSS","localStorage","matchMedia","innerWidth","innerHeight"]){
  const v=w[k];
  Object.defineProperty(globalThis,k,{configurable:true,writable:true,value:typeof v==="function" && /^[a-z]/.test(k) ? v.bind(w):v});
}
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const {createRoot}=await import(Bun.resolveSync("react-dom/client",desk));
const host=document.body.appendChild(document.createElement("div"));
const root=createRoot(host);
const {LibraryIndex}=await import("../../../packages/core/src/db");
const {Database,ready}=await import("../../../apps/desktop/src/phone/sqlite");
await ready(Bun.resolveSync("sql.js/dist/sql-wasm.wasm",desk));
const db=new Database("reading-label");
const index=new LibraryIndex(db,{root:import.meta.dir});
const core=readFileSync("packages/core/src/db.ts","utf8");
for(const re of [/create table meta[^;]*;/,/create virtual table fts using fts5\([^)]*\);/,/create table sources\([^;]*;/,/create table cards\([^;]*;/])db.exec(core.match(re)![0]);
const sample = {type:"article",skills:["botany"],status:"done",captured_at:"2026-01-01"};
const items=[{...sample,id:"a",title:"Wildlife"},{...sample,id:"b",title:"Habitats"},{...sample,id:"c",title:"Notes from home"}];
const add="insert into fts (kind, ref, item, title, body) values (?, ?, ?, ?, ?)";
for(const i of items){
  db.run(add,["item",i.id,i.id,i.title,"Birds migrate."]);
  db.run(add,["notes",i.id,i.id,"My notes: "+i.title,"South for the winter."]);
}
// The annotation ID is newer than the source's own ID.
db.run(add,["annotation","z","b","keep: Habitats","Birds migrate. Field notes from Spain."]);
const calls=[];
mock.module("../../../apps/desktop/src/phone/core",()=>({
  shareOpen:async()=>null,shareSkills:()=>{},fill:async()=>{},
  run:async(args,input)=>{
    if(args[0]==="ls")return {items,unavailable:[]};
    if(args[0]==="skills")return [{id:"botany",name:"Botany",priority:"P1"}];
    if(args[0]!=="search")return [];
    calls.push({args,input});
    return index.search(args[1].slice(8),Infinity,args.includes("--sources"),input.split("\n"),undefined,{fold:args.includes("--fold")});
  }
}));
let search;
mock.module("../../../apps/desktop/src/SkillPage",()=>({SkillPage:(p)=>{search=p.search.set;return p.children;}}));
mock.module("../../../apps/desktop/src/Reader",()=>({Reader:({jumpTo})=>el("output",null,jumpTo)}));
const {PhoneApp,PLACE}=await import("../../../apps/desktop/src/phone/PhoneApp");
const {HintProvider}=await import("../../../apps/desktop/src/Hint");
localStorage.setItem(PLACE,JSON.stringify({tab:"skills",skill:"botany"}));
try{
  await act(async()=>root.render(el(HintProvider,null,el(PhoneApp))));
  await act(async()=>search("notes"));
  await act(async()=>{await Bun.sleep(210)});
  const sheet=host.querySelector(".phone-skill .phone-sources")!;
  const rows=[...sheet.querySelectorAll(".phone-title")].map(node=>node.textContent);
  const habitats=[...sheet.querySelectorAll<HTMLButtonElement>("li button")].find(b=>b.textContent?.includes("Habitats"));
  if(habitats)await act(async()=>habitats.click());
  const landing=host.querySelector("output")?.textContent;
  console.log({base,loaded,calls,rows,landing,foldedControl:base ? undefined:index.search("notes",500,false,["a","b"],undefined,{fold:true})});
  if(base)assert(loaded.some(s=>s.endsWith("/PhoneApp.tsx")));
  assert(rows.some(s=>s.includes("Notes from home")));
  assert(!rows.some(s=>s.includes("Wildlife")),"Reading returned Wildlife solely because its note is indexed under the generated title 'My notes'");
  if(habitats)assert.equal(landing,"ann:z","the only matching words in Habitats are in the highlight");
}finally{
  await act(async()=>root.unmount());
  await w.happyDOM.close();
}
