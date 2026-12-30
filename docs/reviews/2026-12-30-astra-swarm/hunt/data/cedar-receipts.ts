// ORE_NO_ENRICH=1 bun codex-out/data/cedar-receipts.ts
// A split retry shouldn't become a six-month comparison. Forecasts should follow the merged schedule.
import assert from "node:assert/strict";
import { basename, join } from "node:path";
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createItem } from "../../packages/core/src/items.ts";
import { writeNewCard } from "../../packages/core/src/cards.ts";
import { defaultSkillsYaml } from "../../packages/core/src/skills.ts";
import { startSession, endSession, sessionAhead } from "../../packages/core/src/sessions.ts";
import { readReviews, reviewLogFiles } from "../../packages/core/src/reviews.ts";
import { dueQueue, recordReview, skillReport } from "../../packages/core/src/study.ts";
import { localDay } from "../../packages/core/src/ids.ts";
import { replay } from "../../packages/core/src/scheduler.ts";

process.env.ORE_NO_ENRICH = "1";
const root = mkdtempSync(join(import.meta.dir, "cedar-receipts-"));
process.env.ORE_LIBRARY = root;
let seed = 68123;
const random = (n: number) => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) % n);
const day = 86400000;
const at = (d: number) => new Date(2028, 0, 12 + d, 12, 0, 0);
async function scratch(name: string) {
  process.env.ORE_DEVICE = "mac";
  const lib = { root: join(root, name) };
  for (const dir of ["items", "cards", "reviews", "sessions", "topics", ".ore", ".index", "inbox"]) mkdirSync(join(lib.root, dir), {recursive:true});
  writeFileSync(join(lib.root, "skills.yaml"), defaultSkillsYaml([{id:"learning",name:"Learning",priority:"P1"}]));
  const item = await createItem(lib, { title: "Spacing", type:"snippet", body:"Recall needs practice over time.", skills:["learning"] });
  const card = writeNewCard(lib, {kind:"prompt", skills:["learning"], item:item.meta.id, topics:[], content_type:"concept",
    question:"Why space reviews?", answer:"Recall takes effort after a delay.", rubric:["Delay","Effort"]}).meta.id;
  return {lib,card};
}

const trials = 6;
try {
  const failures: unknown[] = [];
  for (let i=0;i<trials;i++) {
    const {lib,card} = await scratch("retry"+i);
    const days = 181+random(150), delay = 2+random(15);
    const now = (min:number) => new Date(+at(0) + min*60000);
    await recordReview(lib, card, {rating:3,answer:"It takes time.",now:at(-days)});
    const a = await startSession(lib, now(-1));
    await recordReview(lib, card, {rating:1,answer:"I forget.",now:now(0)});
    assert.equal((await endSession(lib, now(1),"check",a.id)).then_now, undefined);
    const b = await startSession(lib, now(delay));
    const queued = dueQueue(lib, now(delay), {start:true});
    assert.equal(queued[0]?.id,card);
    assert.equal(queued[0]?.relearn,true);
    await recordReview(lib, card, {rating:3, answer:"Recall takes effort after a delay.",now:now(delay+1)});
    const end = await endSession(lib, now(delay+2), "check", b.id);
    const skill = skillReport(lib, "learning", now(delay+2))!;
    assert.equal(skill.then_now,undefined);
    assert.equal(end.explained,0);
    assert.equal(skill.shown.explained,0);
    const next = await startSession(lib,at(8));
    await recordReview(lib, card, {rating:3,answer:"Delay makes me work to retrieve it.",now:new Date(+at(8)+60000)});
    const nextEnd = await endSession(lib,new Date(+at(8)+120000),"check",next.id);
    if (end.then_now || !nextEnd.then_now) failures.push({days,minutesToRetry:delay+1,relearn:queued[0].relearn,skillPair:!!skill.then_now,endPair:end.then_now?.now,eligibleNextWeekPair:!!nextEnd.then_now});
  }
  console.log("D483 false retry comparisons or missed real comparisons",failures.length,"/",trials, failures[0] ?? "");
  const forecasts: unknown[] = [];
  for (let i=0;i<trials;i++) {
    const {lib,card} = await scratch("mac"+i);
    const phone = {root:join(root,"phone"+i)};
    cpSync(lib.root,phone.root,{recursive:true});
    process.env.ORE_DEVICE = "iphone";
    const gap = 10+random(15);
    await recordReview(phone,card,{rating:3, now:at(-gap)});
    process.env.ORE_DEVICE = "mac";
    const s = await startSession(lib,new Date(+at(0)-60000));
    const saved = await recordReview(lib,card,{rating:3,now:at(0)});
    assert.equal(sessionAhead(lib,s.id)[0]?.due,saved.due_next);
    // The phone sends its older rating before the Mac session ends.
    for (const file of reviewLogFiles(phone)) copyFileSync(file,join(lib.root,"reviews",basename(file)));
    assert.equal(readReviews(lib).length,2);
    const expected = replay(readReviews(lib),0.92)!.due;
    await endSession(lib,new Date(+at(0)+60000),"check",s.id);
    const ahead = sessionAhead(lib,s.id)[0]!.due;
    const queue = dueQueue(lib,new Date(+at(0)+365*day));
    assert.equal(queue[0]?.due,expected);
    const dueOnShownDate = dueQueue(lib,new Date(ahead)).some(e => e.id === card);
    if (localDay(ahead)!==localDay(expected)) forecasts.push({gap,macSaved:saved.due_next,ahead,queue:queue[0]?.due,dueOnShownDate});
  }
  console.log("D467 forecasts disagreeing with merged schedule",forecasts.length,"/",trials,forecasts[0] ?? "");
  if (forecasts.length || failures.length) process.exitCode = 1;
} finally { rmSync(root,{recursive:true,force:true}); }
