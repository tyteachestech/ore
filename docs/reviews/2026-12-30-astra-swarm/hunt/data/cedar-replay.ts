// ORE_NO_ENRICH=1 bun codex-out/data/cedar-replay.ts
import assert from "node:assert/strict";
import { join } from "node:path";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createItem } from "../../packages/core/src/items.ts";
import { writeNewCard } from "../../packages/core/src/cards.ts";
import { defaultSkillsYaml } from "../../packages/core/src/skills.ts";
import { startSession, endSession } from "../../packages/core/src/sessions.ts";
import { readReviews } from "../../packages/core/src/reviews.ts";
import { dueQueue, recordReview, skillReport } from "../../packages/core/src/study.ts";
import { today } from "../../packages/core/src/today.ts";
import { orderQueue } from "../../packages/core/src/queue.ts";
import { localDay } from "../../packages/core/src/ids.ts";
import { replay } from "../../packages/core/src/scheduler.ts";
import { reviewChecks } from "../../apps/desktop/src/review-checks.ts";

const root = mkdtempSync(join(import.meta.dir, "cedar-replay-"));
process.env.ORE_NO_ENRICH = "1";
process.env.ORE_LIBRARY = root;
process.env.ORE_DEVICE = "cedar";
let seed = 821990;
const random = (n:number) => Math.floor(n * ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0)/2**32));
async function scratch(name:string,n:number) {
  const lib = {root:join(root,name)};
  for (const d of ["items","cards","reviews","sessions","topics",".ore",".index","inbox"]) mkdirSync(join(lib.root,d),{recursive:true});
  writeFileSync(join(lib.root,"skills.yaml"),defaultSkillsYaml([{id:"learning",name:"Learning",priority:"P1"}]));
  const item = await createItem(lib,{title:"Spacing",type:"snippet",body:"Recall takes effort after a delay.",skills:["learning"]});
  const ids = Array.from({length:n},(_,i)=>writeNewCard(lib,{kind:"prompt",skills:["learning"],item:item.meta.id,topics:["topic"+random(6)],content_type:"concept",
    question:"Why space reviews? Case "+i,answer:"Recall takes effort after a delay.",rubric:["Delay","Effort"]}).meta.id);
  return {lib,ids};
}
try {
  process.env.TZ = "America/New_York";
  const {lib,ids} = await scratch("travel",8);
  const a=new Date(2028,0,10,22,random(45)), b=new Date(2028,0,11,8,random(45));
  const evening=await startSession(lib,a);
  for (const [i,id] of ids.entries()) await recordReview(lib,id,{rating:1,answer:"Not sure",now:new Date(+a+(i+1)*60000)});
  await endSession(lib,new Date(+a+10*60000),"check",evening.id);
  const morning=await startSession(lib,b);
  assert.equal(dueQueue(lib,b,{start:true}).length,8);
  for (const [i,id] of ids.entries()) await recordReview(lib,id,{rating:random(2)?3:4,answer:"It makes recall harder",now:new Date(+b+(i+1)*60000)});
  const end=await endSession(lib,new Date(+b+10*60000),"check",morning.id);
  assert.equal(end.explained,8);
  const zones=["America/New_York","Europe/London","Asia/Kolkata","America/New_York"];
  const evidence=zones.map(zone=>{
    process.env.TZ=zone;
    const now = new Date(2028,1,2,12);
    return {zone,home:today(lib,now).skills[0]!.shown.explained,skill:skillReport(lib,"learning",now)!.shown.explained,recorded:end.explained};
  });
  console.log("D480 unchanged log after a trip", {a,b,evidence});
  if (evidence.some(r=>r.home!==r.recorded||r.skill!==r.recorded)) process.exitCode=1;

  process.env.TZ="America/Los_Angeles";
  const {lib:l,ids:all}=await scratch("weeks",54);
  const time=(d:number,minute:number)=>new Date(2028,1,1+d,12,minute);
  // Make a real mixed backlog with a recent review, so the 14-day exception does not apply yet.
  for (const [i,id] of all.slice(0,32).entries()) await recordReview(l,id,{rating:random(2)?2:3,now:time(i===31?-2:-7-random(25),i)});
  let ratings=0,sessions=0,failedChecks=0,backlog=0,mixed=0,returns=0;
  const checks=reviewChecks(()=>{});
  const seen=new Set<string>();
  for(let d=0;d<56;d++){
    if((d>=15&&d<=30)||(d!==0&&d!==31&&random(8)===0)) continue;
    const now=time(d,0);
    const before=today(l,now);
    const q=dueQueue(l,now,{start:true});
    assert.equal(before.due,q.length);
    assert.equal(new Set(q.map(e=>e.id)).size,q.length);
    if(!q.length) continue;
    const ordered=orderQueue(q.filter(e=>e.due&&!e.relearn));
    if(before.returning){
      returns++;
      assert.equal(before.away,true);
      assert.deepEqual(q.slice(0,Math.min(8,ordered.length)).map(e=>e.retrievability),ordered.map(e=>e.retrievability).sort((x,y)=>y-x).slice(0,8));
    }else if(ordered.length){
      if(ordered.length>=10) backlog++;
      assert.equal(q[0]!.retrievability,Math.max(...ordered.slice(0,10).map(e=>e.retrievability)));
    }
    const rest=q.slice(before.returning?Math.min(8,ordered.length):0);
    for(let i=0;i<rest.length;i++){
      if(rest[i]!.due && i%5===4) assert.ok(!rest.slice(i+1).some(e=>!e.due));
      if(!rest[i]!.due && rest.slice(i+1).some(e=>e.due)){
        assert.equal(i%5,4); mixed++;
      }
    }
    const s=await startSession(l,now);
    const budget=8+random(5);
    const first=new Map<string,number>();
    for(let i=0;i<Math.min(budget,q.length);i++){
      const e=q[i]!;
      if(random(6)===0){
        const result=await checks.explain(2,async()=>{throw new Error("Offline")});
        assert.ok(result?.error); failedChecks++;
      }
      const rating=random(5)===0?1:random(3)===0?4:3;
      const answer="A delayed recall takes effort "+i;
      const r=await recordReview(l,e.id,{rating,answer,elapsed_ms:30000,now:time(d,i+1)});
      const log=readReviews(l);
      assert.equal(log.at(-1)?.answer,answer);
      assert.equal(log.at(-1)?.rating,rating);
      assert.equal(log.at(-1)?.session,s.id);
      assert.equal(replay(log.filter(x=>x.card===e.id).reverse(),0.92)?.due,r.due_next);
      first.set(e.id,rating); seen.add(e.id); ratings++;
    }
    const receipt=await endSession(l,time(d,15),"check",s.id);
    assert.equal(receipt.reviews,first.size);
    const owed=dueQueue(l,time(d,16),{start:true}).filter(e=>e.relearn);
    assert.deepEqual(owed.map(e=>e.id).sort(),[...first.keys()].filter(id=>first.get(id)===1).sort());
    sessions++;
  }
  const log=readReviews(l);
  let replays=0;
  for(const zone of [...new Set([...zones,"Pacific/Kiritimati","UTC","America/Los_Angeles"])]){
    process.env.TZ=zone;
    for(const card of all){
      const own=log.filter(r=>r.card===card);
      const saved=own.at(-1)!.state_after;
      for(let i=own.length-1;i>0;i--){const j=random(i+1); [own[i],own[j]]=[own[j]!,own[i]!]}
      assert.equal(replay(own,0.92)?.due,saved.due);
      replays++;
    }
  }
  console.log("56 days including a 16-day break; order, exact rating, session, retry set and FSRS replay held",{sessions,ratings,failedChecks,backlog,mixed,returns,seen:seen.size,total:all.length,replays});
} finally {rmSync(root,{recursive:true,force:true});}
