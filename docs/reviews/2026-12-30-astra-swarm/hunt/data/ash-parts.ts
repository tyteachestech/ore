// A copy interrupted before the final rename leaves the actual scratch names from
// items.ts:277 and audiobook.ts:258 on disk. A writeAtomic remnant is the control.
import { join } from "node:path";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { strict as assert } from "node:assert";
import { folderFiles } from "../../packages/core/src/sync/folder.ts";
import { sync,emptyState,type Entry,type Remote } from "../../packages/core/src/sync/client.ts";
import { keysFrom,newLibraryKey,open } from "../../packages/core/src/sync/crypto.ts";
process.env.ORE_NO_ENRICH = "1";
const root = mkdtempSync(join(import.meta.dir,"ash-parts-"));
process.env.ORE_LIBRARY = root;
try {
  const keys = await keysFrom(newLibraryKey());
  let seq=0, seed=1230;
  const sent:Record<string,number>={};
  const remote:Remote={
    async changes(){return {seq,entries:[] as Entry[]};},
    async blob(){throw new Error("unexpected read");},
    async put(id,base,sealed,size) {
      assert(sealed);
      const {path,bytes}=await open(keys,id,sealed);
      sent[path]=bytes.byteLength;
      return {ok:true,entry:{id,blob:"b"+(++seq),seq,version:base+1,size}};
    },
  };
  writeFileSync(join(root,"skills.yaml"),"skills: []\n");
  for (let i=0;i<6;i++){
    const folder=join(root,"items","2026","lesson-"+i);
    mkdirSync(folder,{recursive:true});
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    const partial=new Uint8Array(16+seed%4096).fill(3);
    writeFileSync(join(folder,".doc.md.123.1000.tmp"),partial);
    writeFileSync(join(folder,i%2?"source.mp4.part":"incoming-audiobook-01.mp3.part"),partial);
    if(i%2===0) writeFileSync(join(folder,"doc.md"),"The completed book.");
  }
  await sync({keys,remote,state:emptyState(),files:folderFiles({root})});
  console.log(sent);
  assert.equal(Object.keys(sent).filter(p=>p.endsWith(".tmp")).length,0);
  assert.equal(Object.keys(sent).filter(p=>p.endsWith(".part")).length,0,"Unfinished source and recording copies should never be uploaded");
} finally {rmSync(root,{recursive:true,force:true});}
