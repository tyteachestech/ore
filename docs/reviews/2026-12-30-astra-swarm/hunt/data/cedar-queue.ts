// ORE_NO_ENRICH=1 bun codex-out/data/cedar-queue.ts
import assert from "node:assert/strict";
import { join } from "node:path";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createItem } from "../../packages/core/src/items.ts";
import { writeNewCard } from "../../packages/core/src/cards.ts";
import { defaultSkillsYaml } from "../../packages/core/src/skills.ts";
import { startSession, endSession } from "../../packages/core/src/sessions.ts";
import { readReviews, reviewLogFiles } from "../../packages/core/src/reviews.ts";
import { dueQueue, gradeReview, recordReview } from "../../packages/core/src/study.ts";
import { today, reviewOpening } from "../../packages/core/src/today.ts";
import { replay } from "../../packages/core/src/scheduler.ts";
import { calibration } from "../../packages/core/src/stats.ts";
import { doctor } from "../../packages/core/src/doctor.ts";

const root = mkdtempSync(join(import.meta.dir, "cedar-queue-"));
process.env.ORE_NO_ENRICH = "1";
process.env.ORE_LIBRARY = root;
process.env.ORE_DEVICE = "cedar";
let seed = 73026;
const random = (n:number) => Math.floor(n * ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0)/2**32));
const ai = { vendor:"claude", model:"fixture", prompt_version:"grade@1" };
async function scratch(name:string) {
  const lib = {root:join(root,name)};
  for (const d of ["items","cards","reviews","sessions","topics",".ore",".index","inbox"]) mkdirSync(join(lib.root,d),{recursive:true});
  writeFileSync(join(lib.root,"skills.yaml"),defaultSkillsYaml([{id:"learning",name:"Learning",priority:"P1"}]));
  const item = await createItem(lib,{title:"Spacing",type:"snippet",body:"Recall takes effort after a delay.",skills:["learning"]});
  const make = (kind:"prompt"|"card", i=1) => writeNewCard(lib,{kind,skills:["learning"],item:item.meta.id,topics:[],content_type:kind==="card"?"fact":"concept",
    question:kind==="card"?"What kind of practice? Case "+i:"Why space reviews? Case "+i, answer:kind==="card"?"Spaced retrieval practice":"Recall takes effort after a delay.",rubric:kind==="card"?[]:["Delay","Effort"]}).meta.id;
  return {lib,make};
}
try {
  const zones=["America/Los_Angeles","America/New_York","Asia/Kolkata","Pacific/Kiritimati"];
  const failed:unknown[]=[];
  for(let i=0; i<12; i++) {
    process.env.TZ = zones[i%zones.length];
    const {lib,make} = await scratch("midnight"+i);
    const card = make("prompt");
    const day = 1+random(28), minBefore = 1+random(8), minAfter = 1+random(8);
    const at = (m:number) => new Date(2028,0,day,0,m,0);
    const s = await startSession(lib,at(-10));
    const miss = await recordReview(lib,card,{rating:1, now:at(-minBefore), elapsed_ms:60000});
    assert.equal(readReviews(lib).at(-1)?.ts,miss.ts);
    assert.equal(dueQueue(lib,at(0))[0]?.relearn,true);
    const second = await recordReview(lib,card,{rating:1, now:at(minAfter), elapsed_ms:60000});
    assert.equal(dueQueue(lib,at(9)).length,0);
    const end = await endSession(lib,at(10),"check",s.id);
    assert.equal(end.caught_up,true);
    const home=today(lib,at(11));
    const opening=reviewOpening(lib,at(11),{start:true});
    if(home.due || opening.queue.some(e=>e.relearn)) failed.push({zone:process.env.TZ,day,minBefore,minAfter,secondDue:second.due_next,receiptCaughtUp:end.caught_up,homeCaughtUp:home.caught_up,homeMet:home.met,thirdTry:opening.queue[0]?.relearn});
  }
  console.log("D21 second miss across midnight asked again on closing the session",failed.length,"/12",failed[0]??"");
  if(failed.length) process.exitCode=1;
  process.env.TZ = "UTC";
  const {lib,make}=await scratch("calibration");
  const facts = new Set<string>();
  const now = new Date("2026-12-29T12:00:00.000Z");
  // D388 reworded Facts get AI grades on Mac. A learner chooses Sure and gives their own rating.
  // Add the 20 answers in one week, with each rating different from the grade it gets.
  for(let i=0;i<20;i++) {
    const id=make("card",i); facts.add(id);
    const rating = (random(2)?2:3) as 2|3;
    const r=await recordReview(lib,id,{rating,confidence:3,answer:"Practicing recall at intervals.",ai_rating:4,ai,now:new Date(+now-(21-i)*3600000)});
    assert.equal(readReviews(lib).at(-1)?.rating,rating);
    assert.equal(replay(readReviews(lib).filter(e=>e.card===id),0.92)?.due,r.due_next);
  }
  const read=()=>calibration(readReviews(lib),now);
  const onlyFacts=read();
  const explains=new Set<string>();
  for(let i=0;i<20;i++){
    const id=make("prompt",i); explains.add(id);
    const r=await recordReview(lib,id,{rating:2,confidence:3,answer:"It is easier.",now:new Date(+now-(21-i)*60000)});
    await gradeReview(lib,id,r.ts,1,ai);
    const seen=readReviews(lib).filter(e=>e.card===id);
    assert.equal(seen[0]?.rating,2);
    assert.equal(seen[0]?.ai_rating,1);
    assert.equal(replay(seen,0.92)?.due,r.due_next);
  }
  const expected=calibration(readReviews(lib).filter(e=>explains.has(e.card)),now);
  assert.equal(expected.sure_n,20); assert.equal(expected.sure_right,0);
  console.log("D69 D165 calibration", {facts:facts.size, explains:explains.size,onlyFacts:[onlyFacts.sure_n,onlyFacts.sure_right],mixed:[read().sure_n,read().sure_right],expectedMixed:[expected.sure_n,expected.sure_right],aiOverrodeLearner:0});
  if (onlyFacts.sure_n || read().sure_right!==expected.sure_right) process.exitCode=1;
  const damage:unknown[]=[];
  for(let i=0;i<4;i++){
    const {lib,make}=await scratch("damage"+i);
    const a=make("prompt"), b=make("prompt",2);
    await recordReview(lib,a,{rating:3,now:new Date("2026-01-01T09:00:00Z")});
    await recordReview(lib,b,{rating:3,now:new Date("2026-01-01T09:05:00Z")});
    const file=reviewLogFiles(lib)[0]!;
    const original = readFileSync(file,"utf8");
    assert.equal(today(lib,now).due,2);
    // One corrupted digit in the first line only. The second, unrelated exercise is healthy and due.
    const badMonth=String(13+random(7));
    writeFileSync(file,original.replace('"ts":"2026-01-', '"ts":"2026-'+badMonth+'-'));
    const observe = (call:()=>unknown) => {try{return call()}catch(e){return String(e)}};
    const home=observe(()=>today(lib,now).due);
    const review=observe(()=>dueQueue(lib,now).some(e=>e.id===b));
    const report = await doctor(lib);
    const named=report.issues.some(e=>e.path.startsWith("reviews/") && e.message.includes("line 1"));
    writeFileSync(file,original);
    assert.equal(today(lib,now).due,2);
    if (typeof home!=="number" || review!==true || !named) damage.push({badMonth,home,review,named,issues:report.issues.slice(0,2)});
  }
  console.log("Bad review timestamps blocking the library or going unnamed",damage.length,"/4", JSON.stringify(damage[0]??{}));
  if(damage.length) process.exitCode=1;
} finally {rmSync(root,{recursive:true,force:true});}
