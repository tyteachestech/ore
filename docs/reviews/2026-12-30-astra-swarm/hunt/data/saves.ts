// Force short writes in the same process. A partial temp file survives the exception.
import { mock } from "bun:test";
import * as fs from "node:fs";
import {join} from "node:path";
import assert from "node:assert/strict";
let seed=521, target="", interrupted=0;
const rnd=(n:number)=>Math.floor(n*((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32));
const write=fs.writeFileSync;
mock.module("node:fs",()=>({...fs,writeFileSync(path:string,bytes:any,...args:any[]){
 if(target && bytes===target){
   assert(path.endsWith(".tmp")); interrupted++;
   write(path,target.slice(0,1+rnd(target.length-1)));throw Error("short write");
 }
 return write(path,bytes,...args);
}}));
const {initLibrary}=await import("../../packages/core/src/init.ts");
const {setNotes,getNotes}=await import("../../packages/core/src/notes.ts");
const {snapshot,historyPaused}=await import("../../packages/core/src/history.ts");
const {paths}=await import("../../packages/core/src/library.ts");
const {withLock}=await import("../../packages/core/src/lock.ts");
const {createItem}=await import("../../packages/core/src/items.ts");
const root=process.env.ORE_LIBRARY=fs.mkdtempSync(join(import.meta.dir,"save-"));
process.env.ORE_NO_ENRICH="1";
let unreported=0;
try{
 const lib=await initLibrary(root);
 const item=await createItem(lib,{type:"markdown",title:"Recall",body:"Memory and attention."});
 const id=item.meta.id, snap=()=>snapshot(lib,{force:true}).committed;
 for(let i=0;i<8;i++){
   const original="First "+rnd(10000), next="A complete note "+rnd(10000)+" careful words ".repeat(3+rnd(100));
   await setNotes(lib,id,original);assert(snap());
   target=next;await assert.rejects(setNotes(lib,id,next),/short write/);target="";
   assert.equal(getNotes(lib,id).text,original);assert(!snap());
   await setNotes(lib,id,next);assert.equal(getNotes(lib,id).text,next);assert(snap());assert(!snap());
   const external="Another edit "+rnd(10000);
   await setNotes(lib,id,external);
   // A writer has the lock. Mirror cmd-study.ts:471-473 before a restore.
   const result=await withLock(paths.lock(lib),()=>({committed:snap(),paused:historyPaused(lib)}));
   assert.equal(getNotes(lib,id).text,external);
   if(!result.committed && !result.paused) unreported++;
   assert(snap(),"The changes were still pending, with no other edit");
 }
 console.log({interrupted,oldOrNewAndRetry:8,unreported});assert.equal(unreported,0);
}finally{fs.rmSync(root,{recursive:true,force:true})}
