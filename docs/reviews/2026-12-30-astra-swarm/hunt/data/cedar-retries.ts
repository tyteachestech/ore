// ORE_NO_ENRICH=1 bun codex-out/data/cedar-retries.ts
import assert from "node:assert/strict";
import { join } from "node:path";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createItem } from "../../packages/core/src/items.ts";
import { writeNewCard } from "../../packages/core/src/cards.ts";
import { defaultSkillsYaml } from "../../packages/core/src/skills.ts";
import { startSession, endSession } from "../../packages/core/src/sessions.ts";
import { dueQueue, recordReview, skillReport } from "../../packages/core/src/study.ts";
import { today } from "../../packages/core/src/today.ts";
const root=mkdtempSync(join(import.meta.dir,"cedar-retries-"));
process.env.ORE_NO_ENRICH="1";
process.env.ORE_LIBRARY=root;
process.env.ORE_DEVICE="cedar";
process.env.TZ="America/New_York";
let seed=48119;
const random=(n:number)=>Math.floor(n*((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32));
async function scratch(name:string,n:number) {
  const lib={root:join(root,name)};
  for (const d of ["items","cards","reviews","sessions","topics",".ore",".index","inbox"]) mkdirSync(join(lib.root,d),{recursive:true});
  writeFileSync(join(lib.root,"skills.yaml"),defaultSkillsYaml([{id:"learning",name:"Learning",priority:"P1"}]));
  const item=await createItem(lib,{title:"Spacing",type:"snippet",body:"Recall takes effort after a delay.",skills:["learning"]});
  const ids=Array.from({length:n},(_,i)=>writeNewCard(lib,{kind:"prompt",skills:["learning"],item:item.meta.id,topics:["topic"+i],content_type:"concept",
    question:"Why space reviews? Case "+i,answer:"Recall takes effort after a delay.",rubric:["Delay","Effort"]}).meta.id);
  return {lib,ids};
}
try {
  const falseProofs:unknown[]=[];
  for(let i=0;i<6;i++){
    const {lib,ids:[card]}=await scratch("memory"+i,1);
    const at=(m:number)=>new Date(2028,0,15,0,m);
    const min=-15-random(30), latest=1+random(90);
    const a=await startSession(lib,at(min-1));
    await recordReview(lib,card!,{rating:1,answer:"I forget",now:at(min)});
    assert.equal(dueQueue(lib,at(min+3))[0]?.relearn,true);
    const retry=await recordReview(lib,card!,{rating:2,answer:"Delay increases effort",now:at(min+5)});
    const first=await endSession(lib,at(min+6),"check",a.id);
    assert.equal(first.explained,0);
    const b=await startSession(lib,at(latest));
    const current=dueQueue(lib,at(latest),{start:true})[0]!;
    assert.equal(current.id,card); assert.equal(current.relearn,false);
    await recordReview(lib,card!,{rating:3,answer:"Delay increases effort",now:at(latest+1)});
    const second=await endSession(lib,at(latest+2),"check",b.id);
    const home=today(lib,at(latest+3)).skills[0]!.shown.explained;
    const skill=skillReport(lib,"learning",at(latest+3))!.shown.explained;
    if(home || skill || second.explained) falseProofs.push({miss:at(min),retry:at(min+5),due:retry.due_next,thirdAnswer:at(latest+1),minutesSinceMiss:latest+1-min,home,skill,session:second.explained});
  }
  console.log("D480 proof inside 6 h of a miss after passing the retry before midnight",falseProofs.length,"/6",falseProofs[0]??"");
  if(falseProofs.length) process.exitCode=1;
  const late:unknown[]=[];
  for(let i=0;i<9;i++){
    const {lib,ids}=await scratch("commute"+i,12+random(5));
    const day=1+random(20), at=(m:number)=>new Date(2028,1,day,12,m);
    for(const [j,id] of ids.entries()) await recordReview(lib,id,{rating:3,now:new Date(+at(j)-7*864e5)});
    const a=await startSession(lib,at(0));
    const n=2+i%3;
    const misses=dueQueue(lib,at(0),{start:true}).slice(0,n);
    for(const [j,e] of misses.entries()) await recordReview(lib,e.id,{rating:1,now:at(j+1)});
    await endSession(lib,at(n+1),"check",a.id);
    const resume=at(10+random(20));
    await startSession(lib,resume);
    const q=dueQueue(lib,resume,{start:true});
    const gaps=misses.map((e,j)=>q.findIndex(x=>x.relearn&&x.id===e.id)+n-1-j);
    assert.equal(q.filter(x=>x.relearn).length,n);
    if(gaps.some(g=>g>3)) late.push({misses:n,gaps,restart:q.map(e=>e.relearn?"R":"D").join("")});
  }
  console.log("D144 multiple misses on restart, gap > 3",late.length,"/9",late.slice(0,3));
  if(late.length) process.exitCode=1;
} finally {rmSync(root,{recursive:true,force:true});}
