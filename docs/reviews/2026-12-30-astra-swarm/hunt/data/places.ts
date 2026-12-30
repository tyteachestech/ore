// Restored devices can share their predecessor's log name. Replay the real compacted files.
import assert from "node:assert/strict";
import {mkdtempSync,rmSync,readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {savePlace,readPlaces} from "../../packages/core/src/places.ts";
import {merge,appendOnly} from "../../packages/core/src/sync/merge.ts";
process.env.ORE_DEVICE="reader";process.env.ORE_NO_ENRICH="1";
const lib={root:process.env.ORE_LIBRARY=mkdtempSync(join(import.meta.dir,"where-"))};
const path="reading/places.reader.jsonl",file=join(lib.root,path);
let seed=468;const rnd=(n:number)=>Math.floor(n*((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32));
const at=(i:number)=>new Date(1731010000000+i*60000).toISOString();
try{
 assert(appendOnly(path));
 for(let i=0;i<112;i++)await savePlace(lib,{id:"item"+i,pos:rnd(100)/100,at:at(i)});
 assert.equal(readPlaces(lib).length,100);
 const base=readFileSync(file);
 for(let i=0;i<30;i++){
  const id="item"+(12+rnd(100));
  const early={id,pos:rnd(100)/100,at:at(151+rnd(40))};
  const last={id,pos:rnd(100)/100,at:at(201+rnd(40))};
  writeFileSync(file,base);await savePlace(lib,early);const a=readFileSync(file);
  writeFileSync(file,base);await savePlace(lib,last);const b=readFileSync(file);
  const result=rnd(2)?merge(path,base,a,b):merge(path,base,b,a);assert(!result.conflict);
  writeFileSync(file,result.bytes!);
  assert.deepEqual(readPlaces(lib)[0],last);
  await savePlace(lib,early);assert.deepEqual(readPlaces(lib)[0],last);
  assert.equal(readPlaces(lib).length,100);
 }
 console.log({latestPlaceHeld:30,retained:100});
}finally{rmSync(lib.root,{recursive:true,force:true})}
