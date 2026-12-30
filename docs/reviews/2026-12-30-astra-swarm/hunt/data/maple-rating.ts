import {rmSync as removeScratch} from "node:fs";
// Real rating callbacks and core log. As in review-session.test.ts, no display or sound.
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { History } from "../../apps/desktop/src/history.ts";
import { initLibrary } from "../../packages/core/src/init.ts";
import { TYLER_SKILLS } from "../../packages/core/src/skills.ts";
import { addSnippet } from "../../packages/core/src/ingest/index.ts";
import { writeNewCard } from "../../packages/core/src/cards.ts";
import { undoReview, gradeReview, recordReview } from "../../packages/core/src/study.ts";
import { readReviews } from "../../packages/core/src/reviews.ts";
process.env.ORE_NO_ENRICH = "1";
const root = process.env.ORE_LIBRARY = mkdtempSync(join(import.meta.dir,"maple-rate-"));
process.on("exit", () => removeScratch(root, {recursive:true, force:true}));
(globalThis as any).localStorage ??= {getItem:()=>null,setItem(){},removeItem(){}};
const { ReviewSession } = await import("../../apps/desktop/src/review-session.ts");
(await import("../../apps/desktop/src/sfx.ts")).setPlayer(()=>{});
const lib = await initLibrary(root, TYLER_SKILLS);
const {item} = await addSnippet(lib,{text:"Practice helps recall."});
const pause = () => new Promise<void>(r=>setTimeout(r,0));
let seed = 123404;
const next = () => (seed=(Math.imul(seed,1664525)+1013904223)>>>0);
const stats = {control:0, duplicateRating:0, lostGrade:0};
for (let i=0;i<6;i++) for (const mode of ["normal","stale","late"]) {
  const card = writeNewCard(lib,{kind:"prompt",item:item.meta.id,topics:[],skills:["learning"],content_type:"concept",question:"How can I learn?",answer:"Recall",rubric:["Practice"]});
  const id = card.meta.id;
  const mine = 2+next()%3;
  const ai = {vendor:"claude",model:"m",prompt_version:"grade@5"};
  const answer = "My answer "+next();
  const errors:string[] = [];
  let release!:()=>void;
  const hold = new Promise<void>(ok=>release=ok);
  let land!: (g:any)=>void;
  const late = new Promise<any>(ok=>land=ok);
  let written=0;
  const calls:string[]=[];
  const run = async (...args:string[]) => {
    if (args[0]==="session") return {id:"S1"};
    if (args[0]==="due") return {queue:[id,"other"].map(id=>({id,skills:[],state:"live"})),today:{counts:false,active_ms:0,goal_ms:600000}};
    if (args[0]!=="review") return null;
    calls.push(args.slice(2).join(" "));
    const get=(k:string)=>args.find(a=>a.startsWith("--"+k+"="))?.slice(k.length+3);
    if (get("undo")) {
      if (mode==="stale") await hold;
      return await undoReview(lib,id,get("undo")!);
    }
    if (get("grade")) return gradeReview(lib,id,get("grade")!,Number(get("ai-rating")),ai);
    const saved=await recordReview(lib,id,{rating:Number(get("rating")) as 3,answer:get("answer"),...(get("ai-rating") ? {ai_rating:Number(get("ai-rating")),ai}:{} )});
    if (++written===2 && mode==="late") await hold; // a delayed Redo response
    return saved;
  };
  const session = new ReviewSession(false,run as never);
  const h = new History((_s,e) => errors.push(String(e)));
  session.screen = {
    notify:(message,kind,undo,redo) => {
      if (!undo) throw Error(message);
      const step={message,undo,redo};
      h.push(step);
      return Object.assign(()=>h.forget(step),{undo:()=>h.take(step),hold(){}});
    },onClose(){},shown:()=>null,press(){},unrated(){}
  };
  const stop=session.begin();
  await pause();
  await session.rate({card:{...card.meta,...card} as never,rating:mine,answer,grade:null,late:mode==="stale"?undefined:late,inHead:false,noteSeen:true});
  assert.equal(written,1);
  assert.equal(session.queue?.[0]?.id,"other");
  assert.equal(readReviews(lib).filter(r=>r.card===id)[0]?.rating,mine);
  session.leave();stop();session.gone();
  const rows=()=>readReviews(lib).filter(r=>r.card===id);
  if (mode==="stale") {
    await new Promise(r=>setTimeout(r,3));
    await recordReview(lib,id,{rating:1,answer:"Later in another window"});
  }
  const first=h.undo()!;
  if (mode==="stale") {
    assert(h.again(first)); // Mac's Redo button, Toast.tsx:225,434, while Undo still out
    release();
  } else {
    await pause();
    assert.equal(rows().length,0);
    if (mode==="late") assert(h.redo());
    land({rating:1,ai});
    await pause();
    if (mode==="normal") assert(h.redo());
    release();
  }
  for (let t=0;t<10;t++) await pause();
  const log=rows();
  if (!i) console.log(mode,{calls,errors,log:log.map(r=>[r.answer,r.rating,r.ai_rating])});
  if (mode==="normal") {
    assert.equal(log.length,1);
    assert.equal(log[0]!.ai_rating,1);
    stats.control++;
  } else if (mode==="stale") {
    assert.match(errors.join(" "),/rated again after that/);
    if(log.filter(r=>r.answer===answer).length>1) stats.duplicateRating++;
  } else {
    assert.equal(log.length,1);
    assert.equal(log[0]!.rating,mine);
    if (log[0]!.ai_rating!==1) stats.lostGrade++;
  }
}
console.log({seed:123404,attemptsPerCase:6,stats});
assert.deepEqual(stats,{control:6,duplicateRating:0,lostGrade:0});
