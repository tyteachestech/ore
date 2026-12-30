// Run from checkout root with bun codex-out/check-waste/calcite/end.ts
// Only the locked receipt step in ore session end. No git snapshot, cli or app.
import {mock} from "bun:test";
import * as fs from "node:fs";
import {join,resolve} from "node:path";
import assert from "node:assert/strict";
const root = fs.mkdtempSync(join(import.meta.dir,"end-"));
process.env.ORE_LIBRARY=root;
process.env.ORE_NO_ENRICH="1";
process.env.ORE_DEVICE="probe";
const lib={root}, core=resolve(import.meta.dir,"../../../packages/core/src")+"/";
const io={...fs};
const empty=()=>({exerciseReads:0,exerciseBytes:0,sessionReads:0,sessionBytes:0,sessionLinesParsed:0,sessionAppends:0});
let counts=empty(), active=false;
const path=(f:string,d:string)=>typeof f==="string" && f.startsWith(root+"/"+d+"/");
mock.module("node:fs",()=>({...io,
  readFileSync(f,...args){
    const value=io.readFileSync(f,...args);
    if(active && path(f,"cards") && f.endsWith(".md")) {counts.exerciseReads++; counts.exerciseBytes+=Buffer.byteLength(value);}
    if(active && path(f,"sessions") && f.endsWith(".jsonl")) {counts.sessionReads++; counts.sessionBytes+=Buffer.byteLength(value);}
    return value;
  },
  appendFileSync(f,...args){
    if(active && path(f,"sessions")) counts.sessionAppends++;
    return io.appendFileSync(f,...args);
  }
}));
try {
  const {paths}=await import(core+"library.ts");
  const {writeAtomic,deviceLog,appendJsonl}=await import(core+"fsutil.ts");
  const {defaultSkillsYaml}=await import(core+"skills.ts");
  const {createItem}=await import(core+"items.ts");
  const {writeNewCard}=await import(core+"cards.ts");
  const {startSession,endSession}=await import(core+"sessions.ts");
  const {recordReview}=await import(core+"study.ts");
  const {openIndex}=await import(core+"db.ts");
  // One end, one view of the session events (including reopened receipts
  // in nextEndingTime), one lookup of each readable exercise.
  const study=io.readFileSync(core+"study.ts","utf8")
    .replace("function sessionQueue(lib: Library, now: Date)", "function sessionQueue(lib: Library, now: Date, receipts=readSessions(lib))")
    .replace("items } = selectDue(index, now, reviews, readSessions(lib))","items } = selectDue(index, now, reviews, receipts)")
    .replaceAll('from "./','from "'+core);
  io.writeFileSync(join(root,"study.ts"),study);
  let session=io.readFileSync(core+"sessions.ts","utf8")
    .replace("function readSessions(lib: Library)", "function readSessions(lib: Library, events=sessionEvents(lib))")
    .replace("for (const r of sessionEvents(lib))","for (const r of events)")
    .replace("function nextEndingTime(lib: Library, id: string, now: Date)", "function nextEndingTime(lib: Library, id: string, now: Date, events=sessionEvents(lib))")
    .replace("const last = sessionEvents(lib).filter","const last = events.filter")
    .replace("const checked = caughtUp", "const events = sessionEvents(lib), receipts = readSessions(lib, events); const checked = caughtUp")
    .replace("sessionQueue(lib, now) :", "sessionQueue(lib, now, receipts) :")
    .replace("which ?? openSessionId(lib), checked.items", "which ?? openSessionIds(lib, receipts).at(-1) ?? null, events, receipts, checked.items")
    .replace('from "./study.ts"', 'from "' + join(root,"study.ts") + '"')
    .replaceAll('from "./','from "'+core);
  const marker=session.indexOf("function receipt(");
  assert.ok(marker>0);
  session=session.slice(0,marker)+session.slice(marker)
    .replace("id: string | null, items?", "id: string | null, events: SessionEvent[], receipts: SessionReceipt[], items?")
    .replaceAll("readSessions(lib)", "receipts")
    .replace("nextEndingTime(lib, id, now)", "nextEndingTime(lib, id, now, events)")
    .replace("openSessionIds(lib)", "openSessionIds(lib, receipts)")
    .replaceAll("findCard(lib, ", "lookup(")
    .replace("const w = loadParams(lib);",`
      const seen = new Map<string,ReturnType<typeof findCard>>();
      const lookup = (key:string) => {
        let c = seen.get(key);
        if (!c) { c=findCard(lib,key); seen.set(key,c); }
        return c;
      };
      const w = loadParams(lib);
    `);
  io.writeFileSync(join(root,"sessions.ts"),session);
  const patch=await import(join(root,"sessions.ts"));
  writeAtomic(paths.skills(lib),defaultSkillsYaml([{id:"s",name:"Study",priority:"P2"},{id:"t",name:"Teach",priority:"P2"}]));
  const item=await createItem(lib,{type:"markdown",title:"A chapter",body:"Good questions demand retrieval.",skills:["s","t"]});
  const cards=Array.from({length:50},(_,i)=>writeNewCard(lib,{kind:"card",skills:i%2 ? ["s","t"] : ["s"],item:item.meta.id,topics:[],content_type:"fact",question:"Case "+i,answer:"Recall",rubric:[]}));
  for(let m=0;m<24;m++) {
    const file=deviceLog(paths.sessionLog(lib,new Date(Date.UTC(2025,m,1,12))));
    const rows=[];
    for(let d=1;d<=28;d++) {
      const id="past-"+m+"-"+d;
      rows.push({type:"start",id,ts:new Date(Date.UTC(2025,m,d,12)).toISOString()});
      rows.push({type:"end",id,ts:new Date(Date.UTC(2025,m,d,12,15)).toISOString(),reviews:0,kept:0,rescued:0});
    }
    writeAtomic(file,rows.map(r=>JSON.stringify(r)).join("\n")+"\n");
  }
  const at=new Date("2026-12-29T16:00:00Z");
  const {id}=await startSession(lib,at);
  for(const [i,c] of cards.entries()) await recordReview(lib,c.meta.id,{rating:i%10===0 ? 1 : 3,session:id,now:new Date(+at+(i+1)*20000)});
  openIndex(lib).close();
  const log=deviceLog(paths.sessionLog(lib,at)), markerPath=paths.openSession(lib);
  const now=new Date(+at+1200000);
  const parse=JSON.parse;
  JSON.parse=function(text,...rest) {
    const v=parse(text,...rest);
    if(active && v && typeof v.id==="string" && ["start","end","reopen"].includes(v.type)) counts.sessionLinesParsed++;
    return v;
  };
  for(const reopened of [false,true]) {
    if(reopened) {
      appendJsonl(log,{type:"end",id,ts:new Date(+now+1000).toISOString(),reviews:50,kept:45,rescued:0});
      appendJsonl(log,{type:"reopen",id,ts:new Date(+now+2000).toISOString()});
    }
    const base=io.readFileSync(log), open=io.readFileSync(markerPath);
    const read=async(fn:typeof endSession)=>{
      counts=empty();
      active=true;
      try {
        const r=await fn(lib,now,"check",id);
        active=false;
        assert.equal(io.existsSync(markerPath),false);
        return {r,cost:counts,bytes:io.readFileSync(log,"utf8")};
      } finally {
        active=false;
        writeAtomic(log,base);
        writeAtomic(markerPath,open);
      }
    };
    const a=await read(endSession),b=await read(patch.endSession);
    assert.deepEqual(a.r,b.r);
    assert.equal(a.bytes,b.bytes);
    assert.equal(a.r.ts,new Date(+now+(reopened ? 2001 : 0)).toISOString());
    assert.equal(a.r.kept,45);
    assert.equal(a.r.missed_count,5);
    assert.deepEqual(a.r.other_skills,["t"]);
    assert.equal(a.cost.sessionAppends,1);
    assert.equal(b.cost.sessionAppends,1);
    assert.equal(b.cost.exerciseReads,50);
    assert.equal(b.cost.sessionReads,24);
    console.log(JSON.stringify({reopened,before:a.cost,after:b.cost,sameReceipt:true,sameSavedBytes:true}));
  }
} finally {
  io.rmSync(root,{recursive:true,force:true});
}
