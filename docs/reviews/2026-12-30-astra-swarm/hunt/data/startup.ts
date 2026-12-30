import {mkdtempSync,renameSync,rmSync,readFileSync} from "node:fs";
import {join} from "node:path";
import assert from "node:assert/strict";
import {initLibrary} from "../../packages/core/src/init.ts";
import {setNotes,getNotes} from "../../packages/core/src/notes.ts";
import {openLibrary,paths} from "../../packages/core/src/library.ts";
import {loadSkills} from "../../packages/core/src/skills.ts";
import {createItem} from "../../packages/core/src/items.ts";
process.env.ORE_NO_ENRICH="1";
let seed=1762, emptied=0, refused=0;
for(let i=0;i<12;i++){
 const root=process.env.ORE_LIBRARY=mkdtempSync(join(import.meta.dir,"startup-"));
 try{
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const id="study-"+seed;
  const lib=await initLibrary(root,[{id,name:"Study",priority:"P1"}]);
  const notes=await setNotes(lib,{skill:id},"Remember this "+seed);
  if(i%2)await createItem(lib,{type:"markdown",body:"This is a control.",title:"Control"});
  renameSync(paths.skills(lib),join(root,"skills 2.yaml"));
  let inits=0;
  const {firstRun}=await import("../../apps/desktop/src/ore.ts?startup="+i);
  const load=()=>firstRun(async()=>loadSkills(openLibrary(root)).skills,()=>{inits++;return initLibrary(root)},{opened:false});
  if(i%2){await assert.rejects(load(),/skills.yaml is missing/);assert.equal(inits,0);refused++}
  else{
    const list=await load().catch((e)=>{assert.match(String(e),/skills.yaml is missing/);return null});
    if(inits && !list?.length){
      assert.equal(readFileSync(join(root,notes.path),"utf8"),notes.text);
      assert.throws(()=>getNotes(lib,{skill:id}),/unknown skill/);emptied++;
    }
  }
 }finally{rmSync(root,{recursive:true,force:true})}
}
console.log({reinitializedWithNoteOnly:emptied,protectedWithSource:refused});
assert.equal(emptied,0);
