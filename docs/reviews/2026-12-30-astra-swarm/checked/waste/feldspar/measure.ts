// bun codex-out/check-waste/feldspar/measure.ts
// Scratch-only. Targeted counters, not clock times. Every source is filed.
import { mock } from "bun:test";
import * as fs from "node:fs";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";
const core = resolve(import.meta.dir, "../../../packages/core/src");
const scratch = fs.mkdtempSync(join(import.meta.dir, "trial-"));
const lib = {root: process.env.ORE_LIBRARY = join(scratch, "library")};
process.env.ORE_NO_ENRICH = "1";
process.env.ORE_DEVICE = "trial";
const fresh = () => ({
  reads:0,writes:0,annotations:0,itemsQueries:0,itemsRows:0,itemsParses:0,
  unreadableQueries:0,unreadableRows:0,standingCardVisits:0,standingRatingVisits:0,
  groupingCardVisits:0,groupingRatingVisits:0,forecasts:0,
});
let count = globalThis.c = fresh();
const {readFileSync,writeFileSync,appendFileSync} = fs;
const mine = (p:unknown) => typeof p === "string" && p.startsWith(lib.root+"/");
mock.module("node:fs", () => ({...fs,
  readFileSync(p:any,...args:any[]) {
    const b = readFileSync(p,...args);
    if(mine(p)) {count.reads++; if(/\/annotations[^/]*\.jsonl$/.test(p)) count.annotations++;}
    return b;
  },
  writeFileSync(p:any,...args:any[]) {if(mine(p))count.writes++; return writeFileSync(p,...args);},
  appendFileSync(p:any,...args:any[]) {if(mine(p))count.writes++; return appendFileSync(p,...args);},
}));
const {createItem} = await import("../../../packages/core/src/items.ts");
const {defaultSkillsYaml} = await import("../../../packages/core/src/skills.ts");
const {writeNewCard} = await import("../../../packages/core/src/cards.ts");
const {addHighlight} = await import("../../../packages/core/src/annotations.ts");
const {emptyState,nextState} = await import("../../../packages/core/src/scheduler.ts");
const {appendReview} = await import("../../../packages/core/src/reviews.ts");
const {LibraryIndex} = await import("../../../packages/core/src/db.ts");
const {today,reviewOpening} = await import("../../../packages/core/src/today.ts");
const {cardHistory,skillReport} = await import("../../../packages/core/src/study.ts");
const oldItems = LibraryIndex.prototype.items, oldUnreadable = LibraryIndex.prototype.unindexedDocs;
const rawParse = JSON.parse;
let patched = false;
// Count .all() executions, actual returned rows, and only JSON.parse inside items().
function traced(index:any, which:"items"|"unreadable"){
  return {lib:index.lib,db:{query(sql:string){
    const query = index.db.query(sql);
    return {all(){
      const rows = query.all();
      count[which+"Queries"]++;count[which+"Rows"]+=rows.length;
      return rows;
    }};
  }}};
}
LibraryIndex.prototype.items = function(){
  JSON.parse = (...args)=>{count.itemsParses++;return rawParse(...args)};
  try{return oldItems.call(traced(this,"items"));} finally {JSON.parse=rawParse;}
};
// Return only the missing paths through the JS bridge. Preserve file order and include previews in the exclusion.
function onlyMissing(this:any){
  return this.db.query("select path from files where kind = 'doc' and path not in (select path || '/doc.md' from sources where indexed = 1 and path is not null)")
    .all().map((r:any)=>join(this.lib.root,r.path));
}
LibraryIndex.prototype.unindexedDocs = function(){
  return (patched ? onlyMissing : oldUnreadable).call(traced(this,"unreadable"));
};
function edit(src:string,from:string,to:string){
  assert(src.includes(from),from);return src.replace(from,to);
}
async function copy(trial:boolean){
  let t = readFileSync(join(core,"today.ts"),"utf8");
  let s = readFileSync(join(core,"study.ts"),"utf8");
  const begin = t.indexOf("function skillStanding("), end = t.indexOf("export function strength(",begin);
  const standing = t.slice(begin,end).replaceAll("cards.filter((c) => ", "cards.filter((c) => ++globalThis.c.standingCardVisits && ")
    .replace("for (const r of reviews) {","for (const r of reviews) { ++globalThis.c.standingRatingVisits;");
  t = t.slice(0,begin)+standing+t.slice(end);
  s = edit(s,"const after = (rating: Rating) => nextState(before, at, rating, retention, w, zoneOf(now));",
    "const after = (rating: Rating) => (++globalThis.c.forecasts, nextState(before, at, rating, retention, w, zoneOf(now)));");
  if(trial){
    // Reuse rows only within this one read. No cache survives the command.
    t = edit(t,"shownTries(index: LibraryIndex, only?: string)", "shownTries(index: LibraryIndex, only?: string, items: Iterable<ReturnType<LibraryIndex['items']>[number]> = index.items())");
    t = edit(t,"for (const item of index.items())","for (const item of items)");
    t = edit(t,"const tries = shownTries(index);","const tries = shownTries(index, undefined, inputs.selected.items.values());");
    s = edit(s,"[row], cards, reviews, w, peak","[row], cards, reviews, w, peak, items");
    s = edit(s,"skills, total, cards, reviews, w, peak:","skills, total, cards, reviews, w, items, peak:");
    s = edit(s,"shownTries(index, skill).get","shownTries(index, skill, items).get");
    // Same grouping as summarize() before skillStanding. Deduplicate repeated skill ids if hand-edited.
    const split=String.raw`
  const bySkill = new Map(), ids = new Map(), logs = new Map();
  for(const c of inputs.selected.cards){
    ++globalThis.c.groupingCardVisits;
    const skills = new Set(c.skills);
    ids.set(c.id,skills);
    for(const id of skills) bySkill.get(id)?.push(c) ?? bySkill.set(id,[c]);
  }
  for(const r of history){
    ++globalThis.c.groupingRatingVisits;
    for(const id of ids.get(r.card) ?? []) logs.get(id)?.push(r) ?? logs.set(id,[r]);
  }
  `;
    t = edit(t,"const skills = inputs.selected.skills.map",split+"const skills = inputs.selected.skills.map");
    t = edit(t,"skillStanding(inputs.selected.cards, history,", "skillStanding(bySkill.get(k.id) ?? [], logs.get(k.id) ?? [],");
    // Just share the four immediate forecasts. No changes to the schedule or to the later 'near' predictions.
    s = edit(s,"const after = (rating: Rating) => (++globalThis.c.forecasts,",
      "const results: Partial<Record<Rating,FsrsState>> = {}; const after = (rating: Rating) => results[rating] ??= (++globalThis.c.forecasts,");
  }
  const tPath = join(scratch,"today"+Number(trial)+".ts"), sPath=join(scratch,"study"+Number(trial)+".ts");
  const link=(src:string)=>src.replaceAll('from "./','from "'+core+'/');
  writeFileSync(tPath,link(t));
  writeFileSync(sPath,link(s).replace(core+"/today.ts",tPath));
  return {...await import(tPath),...await import(sPath)};
}
try {
  const baseline=await copy(false), changed=await copy(true);
  const n=960, K=24, per=4;
  const now = new Date("2027-01-21T14:00:00Z");
  const allSkills=Array.from({length:K},(_,i)=>({id:"skill"+i,name:"Skill "+i,priority:"P2" as const}));
  fs.mkdirSync(lib.root);
  writeFileSync(join(lib.root,"skills.yaml"),defaultSkillsYaml(allSkills));
  const sample=[];
  for(let i=0;i<n;i++){
    const skills=["skill"+i%K];
    if(i%10===0)skills.push("skill"+(i+1)%K);
    const item = await createItem(lib,{type:"markdown",title:"Source "+i,body:"Apply what you learn. Then explain why.",skills});
    if(i%4===0)addHighlight(item,{exact:"Apply what you learn.",intent:"apply",note:"Try this "+i});
    for(let j=0;j<per;j++){
      const c=writeNewCard(lib,{kind:"card",skills,item:item.meta.id,topics:[],content_type:"fact",question:"Case "+i+"-"+j+"?",answer:"Example",rubric:[]});
      if(j===0&&sample.length<50) sample.push(c);
      const at=new Date(+now - 120*86400000 + (i*per+j)*1000);
      const before=emptyState(at), after=nextState(before,at,3,0.88,undefined,0);
      appendReview(lib,{card:c.meta.id,ts:at.toISOString(),rating:3,state_before:before,state_after:after,tz:0});
    }
  }
  const read = (m:any)=>({
    today:()=>m.today(lib,now),
    skill:()=>m.skillReport(lib,"skill0",now),
    start:()=>m.reviewOpening(lib,now,{start:true}),
    histories:()=>sample.map(c=>m.cardHistory(lib,c,now)),
  });
  const real = read({today,reviewOpening,skillReport,cardHistory}), a=read(baseline), b=read(changed);
  // Warm the full index, including the search part used by stats.
  real.skill();
  const run=(f:()=>any,after=false)=>{
    count=globalThis.c=fresh();patched=after;
    const result=f();
    return {result,counts:Object.fromEntries(Object.entries(count).filter(([,v])=>v!==0))};
  };
  console.log({sources:n,skills:K,exercises:n*per,ratings:n*per,historySample:sample.length});
  for(const name of Object.keys(a)){
    const reference=run(real[name]).result;
    if(name==="start") assert.equal(reference.today.skills.length,K);
    if(name==="today") assert.equal(reference.due,n*per);
    let first=undefined;
    for(let rep=0;rep<3;rep++){
      const x=run(a[name]), y=run(b[name],true);
      assert.deepEqual(x.result,reference);assert.deepEqual(y.result,reference);
      const counts={before:x.counts,after:y.counts};
      if(first)assert.deepEqual(counts,first);
      first=counts;
    }
    console.log(name,JSON.stringify(first),"3/3 equal to original");
  }
  // The missing-path query must still let Home report a broken source.
  const bad=await createItem(lib,{type:"markdown",title:"Malformed",body:"Text",skills:["skill0"]});
  writeFileSync(bad.docPath,"---\nkey: [\n---\nText");
  const u=run(real.today).result, v=run(b.today,true).result;
  assert.equal(u.unreadable.length,1);assert.deepEqual(u,v);
  console.log("1 broken source still reported");
} finally {
  LibraryIndex.prototype.items=oldItems;LibraryIndex.prototype.unindexedDocs=oldUnreadable;JSON.parse=rawParse;
  fs.rmSync(scratch,{recursive:true,force:true});
}
