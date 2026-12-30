// No child process or real provider, exercise canned replies and failure recovery.
import assert from "node:assert/strict";
import {mkdtempSync,rmSync,readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {addHighlight} from "../../packages/core/src/annotations.ts";
import {defaultSkillsYaml} from "../../packages/core/src/skills.ts";
import {createItem,findItem} from "../../packages/core/src/items.ts";
import {listCards} from "../../packages/core/src/cards.ts";
import {enrichItem} from "../../packages/core/src/ai/enrich.ts";
import {gradeAnswer} from "../../packages/core/src/ai/grade.ts";
import {readReviews} from "../../packages/core/src/reviews.ts";
import {recordReview} from "../../packages/core/src/study.ts";
import {startSession,endSession} from "../../packages/core/src/sessions.ts";
import {withLock} from "../../packages/core/src/lock.ts";
import {paths} from "../../packages/core/src/library.ts";
process.env.ORE_NO_ENRICH="1";process.env.ORE_AI="claude";
let seed=237;
const r=(n:number)=>Math.floor(n*((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32));
const lib={root:process.env.ORE_LIBRARY=mkdtempSync(join(import.meta.dir,"answers-"))};
const native=[Bun.which,Bun.spawn]; let replies:any[]=[];
try{
 writeFileSync(paths.skills(lib),defaultSkillsYaml([{name:"Study",id:"study",priority:"P1"}]));
 Bun.which=(()=>"/fake/claude") as any;
 Bun.spawn=((args:string[])=>{
   assert.equal(args[0],"/fake/claude");assert(replies.length);
   const output=replies.shift();
   return {stdout:output?JSON.stringify({type:"result",subtype:"success",structured_output:output}):"",stderr:output?"":"Fixture unavailable",exited:Promise.resolve(output?0:1)};
 }) as any;
 assert.equal(Bun.which("claude"),"/fake/claude");
 const session=await startSession(lib);
 for(let i=0;i<10;i++){
   const thing=String(100+r(900)),body="At site "+thing+" the colony moved west. Weather explained the change.";
   const item=await createItem(lib,{type:"markdown",title:"Field study "+i,body,skills:["study"]});
   const mark=await withLock(paths.lock(lib),()=>addHighlight(item,{intent:"card",exact:"the colony moved west"},lib));
   const id=item.meta.id;
   const before=readFileSync(item.docPath,"utf8");
   replies=[null,null]; await assert.rejects(enrichItem(lib,id));assert.equal(readFileSync(item.docPath,"utf8"),before);
   const good={kind:"prompt",annotation:mark.id,from_notes:false,prequestion:null,content_type:"concept",topics:["field"],question:"What changed at site "+thing+" and why?",answer:"The colony moved west because of the weather.",rubric:["West","Weather"]};
   const bad={...good,question:["","Q\n---\nanswer"," "][r(3)]};
   const fixture={prequestions:["Why did the colony move?","What direction?"],topics:[{slug:"field",name:"Field observations",summary:"Weather."}],skills:["study"],suggested_skill:null,drafts:r(2)?[good,bad]:[bad,good]};
   replies=[fixture,fixture,{drafts:[]}]; await enrichItem(lib,id);
   const cards=listCards(lib,id);assert.equal(cards.length,1);
   const c=cards[0];assert.equal(c.question,good.question);assert.deepEqual(c.rubric,good.rubric);assert(c.meta.ai?.model && c.meta.ai.prompt_version);
   const text="West "+thing;
   const rating=(2+r(3)) as 2|3|4;
   const grade={evidence:["West","something never said"],covered:[true,true],gaps:[],rating:4,feedback:"Check."};
   replies=[{...grade,covered:[true]},grade];
   const result=await gradeAnswer(lib,c.meta.id,text); assert.deepEqual(result.evidence,["West",""]);
   assert.equal(readReviews(lib).length,i);
   replies=[null,null]; await assert.rejects(gradeAnswer(lib,c.meta.id,text));
   await recordReview(lib,c.meta.id,{rating,answer:text,session:session.id});
   const row=readReviews(lib).find(x=>x.card===c.meta.id);
   assert.equal(row?.rating,rating);assert.equal(row?.answer,text);assert.equal(findItem(lib,id).body.trim(),body);
 }
 const end=await endSession(lib,new Date(),"check",session.id);
 assert.equal(end.reviews,10);
 console.log("10 canned draft and grade cases with malformed replies and simulated outages, 10 ratings and session end saved");
} finally { [Bun.which,Bun.spawn]=native as any; rmSync(lib.root,{recursive:true,force:true}) }
