// Count actual annotation file reads, independent of machine load. No clock benchmark.
import {mock} from "bun:test";
import * as fs from "node:fs";
import {join} from "node:path";
import assert from "node:assert/strict";
const read=fs.readFileSync;
const counts=new Map<string,number>();
let bytes=0;
mock.module("node:fs",()=>({...fs,readFileSync(path:string,...args:any[]){
 const content=read(path,...args);
 if(/\/annotations[^/]*\.jsonl$/.test(path)){counts.set(path,1+(counts.get(path)??0));bytes+=Buffer.byteLength(content)}
 return content;
}}));
const {createItem}=await import("../../packages/core/src/items.ts");
const {addHighlight}=await import("../../packages/core/src/annotations.ts");
const {writeNewCard}=await import("../../packages/core/src/cards.ts");
const {defaultSkillsYaml}=await import("../../packages/core/src/skills.ts");
const {paths}=await import("../../packages/core/src/library.ts");
const {today,reviewOpening}=await import("../../packages/core/src/today.ts");
const {LibraryIndex}=await import("../../packages/core/src/db.ts");
const lib={root:process.env.ORE_LIBRARY=fs.mkdtempSync(join(import.meta.dir,"opening-"))};
process.env.ORE_NO_ENRICH="1";
let seed=945,unfiled=0,unfiledTries=0;
const rnd=(n:number)=>Math.floor(n*((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32));
try{
 fs.writeFileSync(paths.skills(lib),defaultSkillsYaml([{id:"study",name:"Study",priority:"P2"}]));
 const n=600;
 for(let i=0;i<n;i++){
  const skills=rnd(2)?["study"]:[];
  const item=await createItem(lib,{type:"markdown",title:"Chapter "+i,body:"Recall the material without looking. Test an example.",skills});
  const intent=rnd(3)?"keep":"apply";
  if(!skills.length){unfiled++; if(intent==="apply")unfiledTries++}
  addHighlight(item,{exact:"Test an example",intent,note:"Use it "+i});
  for(let j=0;j<4;j++)writeNewCard(lib,{kind:"card",skills,item:item.meta.id,topics:[],content_type:"fact",question:"Case "+i+"-"+j,answer:"Recall",rubric:[]});
 }
 const now=new Date();
 const measure=(f:()=>any)=>{
   counts.clear();bytes=0;const data=f();
   return {data,cost:{files:counts.size,reads:[...counts.values()].reduce((a,b)=>a+b,0),bytes}};
 };
 today(lib,now);
 const a=measure(()=>today(lib,now));
 const start=measure(()=>reviewOpening(lib,now,{start:true}));
 assert.equal(a.data.due,start.data.queue.length);
 const items=LibraryIndex.prototype.items;
 // Simulate skipping annotation scans for sources with no skill to group them under.
 // Only filter for shownTries. Never affect the ordinary item listing.
 LibraryIndex.prototype.items=function(){
  const all=items.call(this);
  if(new Error().stack?.includes("shownTries"))return all.filter(x=>x.skills.length>0);
  return all;
 };
 const b=measure(()=>today(lib,now));
 LibraryIndex.prototype.items=items;
 assert.deepEqual(a.data,b.data);
 console.log({sources:n,exercises:4*n,unfiled,unfiledTries,opening:start.cost,today:a.cost,skipUnfiledInShownTries:b.cost,sameData:true});
 assert.equal(a.cost.reads,b.cost.reads,"unfiled sources should not be scanned to group uses by skill");
}finally{fs.rmSync(lib.root,{recursive:true,force:true})}
