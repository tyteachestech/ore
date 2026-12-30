// bun codex-out/check-waste/feldspar/skill-index.ts
// Core entry points reached by "stats --skill" and by "search".
import * as fs from "node:fs";
import { mock } from "bun:test";
import { resolve,join } from "node:path";
import assert from "node:assert/strict";
const core=resolve(import.meta.dir,"../../../packages/core/src");
const scratch=fs.mkdtempSync(join(import.meta.dir,"index-"));
const lib={root:process.env.ORE_LIBRARY=join(scratch,"generated")};
process.env.ORE_NO_ENRICH="1";
process.env.ORE_DEVICE="trial";
delete process.env.ORE_SEARCH_LATER;
const zero=()=>({read:0,write:0,stat:0,exists:0,list:0,articleLists:0,yaml:0,yamlBytes:0});
let counts=zero();
const local=(p:any)=>typeof p==="string"&&p.startsWith(lib.root+"/");
const {readFileSync,writeFileSync,appendFileSync,readdirSync,existsSync,statSync}=fs;
mock.module("node:fs",()=>({...fs,
  readFileSync(p:any,...args:any[]){
    const b=readFileSync(p,...args);
    if(local(p)) {
      counts.read++;
      if(p.endsWith("/skills.yaml")){counts.yaml++;counts.yamlBytes+=Buffer.byteLength(b);}
    }
    return b;
  },
  writeFileSync(p:any,...args:any[]){if(local(p))counts.write++;return writeFileSync(p,...args);},
  appendFileSync(p:any,...args:any[]){if(local(p))counts.write++;return appendFileSync(p,...args);},
  statSync(p:any,...args:any[]){if(local(p))counts.stat++;return statSync(p,...args);},
  existsSync(p:any){if(local(p))counts.exists++;return existsSync(p);},
  readdirSync(p:any,...args:any[]){
    if(local(p)){counts.list++;if(/\/items\/\d{4}\/[^/]+$/.test(p))counts.articleLists++;}
    return readdirSync(p,...args);
  }
}));
const {createItem}=await import("../../../packages/core/src/items.ts");
const {defaultSkillsYaml,setSkillLook}=await import("../../../packages/core/src/skills.ts");
const {writeNewCard}=await import("../../../packages/core/src/cards.ts");
const {setNotes}=await import("../../../packages/core/src/notes.ts");
const {addHighlight}=await import("../../../packages/core/src/annotations.ts");
const {openIndex}=await import("../../../packages/core/src/db.ts");
const {skillReport}=await import("../../../packages/core/src/study.ts");
const {writeAtomic}=await import("../../../packages/core/src/fsutil.ts");
const now=new Date("2027-01-21T14:00:00Z");
const measured=(work:()=>any)=>{counts=zero();const data=work();return {data,counts}};
try{
  // Scratch copy of db.ts. Reuse the same skill definitions only for the name lookup
  // pass of one FTS update. The scanner and recomputeStates keep their separate reads.
  let src=readFileSync(join(core,"db.ts"),"utf8").replaceAll('from "./','from "'+core+'/');
  const swap=(a:string,b:string)=>{assert(src.includes(a),a);src=src.replace(a,b)};
  swap("function openForReview(lib:", "export function openForReview(lib:");
  swap("function indexFile(db:", "function readNames(lib: Library){let file:ReturnType<typeof loadSkills> | undefined; return () => (file ??= loadSkills(lib)).skills;}\nfunction indexFile(db:");
  swap("doc?: ReturnType<typeof readItemDir>): void", "doc?: ReturnType<typeof readItemDir>, names=readNames(lib)): void");
  swap("const name = loadSkills(lib).skills.find", "const name = names().find");
  swap("function buildSearch(db: Database, lib: Library): void {","function buildSearch(db: Database, lib: Library): void { const names=readNames(lib);");
  swap('join(lib.root, f.path) }, "search");','join(lib.root, f.path) }, "search",undefined,names);');
  swap("const nowOf = (dir: string)", "const names=readNames(lib); const nowOf = (dir: string)");
  swap("indexFile(db, lib, f, part, doc);","indexFile(db, lib, f, part, doc,names);");
  const copy=join(scratch,"db.ts");
  writeFileSync(copy,src);
  const trial=await import(copy);
  const n=960,K=48;
  const skills=Array.from({length:K},(_,i)=>({id:"skill"+i,name:"Skill "+i,priority:"P2" as const}));
  fs.mkdirSync(lib.root);
  const file=join(lib.root,"skills.yaml");
  writeAtomic(file,defaultSkillsYaml(skills));
  for(let skill of skills)await setNotes(lib,{skill:skill.id},"Projectionneedle "+skill.id);
  let first;
  for(let i=0;i<n;i++){
    const skills=["skill"+i%K];
    const item=await createItem(lib,{type:"markdown",title:"Article "+i,body:"Recall the idea. Apply your example.",skills});
    first??=item;
    if(i%8===0)writeAtomic(join(item.dir,"notes.md"),"My source note "+i);
    if(i%5===0)addHighlight(item,{exact:"Apply your example.",intent:"apply",note:"Read again "+i});
    for(let j=0;j<2;j++)writeNewCard(lib,{kind:"card",skills,item:item.meta.id,topics:[],content_type:"fact",question:"Question "+i+" / "+j+"?",answer:"A",rubric:[]});
  }
  console.log({sources:n,exercises:n*2,skillNotes:K,sourceNotes:n/8,tries:n/5});
  const run=(open:typeof openIndex,search=false)=>measured(()=>{
    const index=open(lib);
    try{return search?index.search("Projectionneedle",100):skillReport(lib,"skill0",now,index);}
    finally{index.close();}
  });
  // Warm all rows, including searchable notes, then compare the same one-skill answer.
  const initial=run(openIndex).data;
  assert(initial);
  for(let i=0;i<3;i++){
    const a=run(openIndex), b=run(trial.openForReview);
    assert.deepEqual(a.data,initial);assert.deepEqual(a.data,b.data);
    assert(a.counts.articleLists-b.counts.articleLists>=n);
    console.log("skill",i+1,JSON.stringify({before:a.counts,after:b.counts}));
  }
  // The ordinary search must still pick up a note change after the lighter skill read.
  writeAtomic(join(first!.dir,"notes.md"),"Newwordfound");
  run(trial.openForReview);
  const check=openIndex(lib);
  try{assert.equal(check.search("Newwordfound")[0]?.kind,"notes");} finally{check.close();}
  // A rename forces a full pass over the skill notes so their searchable titles follow it.
  for(let i=0;i<3;i++){
    const name="Renamed "+i;
    await setSkillLook(lib,"skill0",{name});
    const a=run(openIndex,true);
    writeAtomic(file,readFileSync(file,"utf8")); // same data with a new stamp
    const b=run(trial.openIndex,true);
    assert.equal(a.data.length,K);
    assert(a.data.some((h:any)=>h.title.includes(name)));
    assert.deepEqual(a.data,b.data);
    assert.equal(a.counts.yaml-b.counts.yaml,K-1);
    console.log("search",i+1,JSON.stringify({before:a.counts,after:b.counts}));
  }
  console.log("Equal answers and fresh search after edited note.");
}finally{fs.rmSync(scratch,{recursive:true,force:true});}
