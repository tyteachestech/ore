import {rmSync as removeScratch} from "node:fs";
import {mkdtempSync,mkdirSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import assert from "node:assert/strict";
import {initLibrary} from "../../packages/core/src/init.ts";
import {addText} from "../../packages/core/src/ingest/index.ts";
import {addHighlight, readAnnotations} from "../../packages/core/src/annotations.ts";
import {findItem} from "../../packages/core/src/items.ts";
import {cutText,restoreCut} from "../../packages/core/src/cut.ts";

process.env.ORE_NO_ENRICH="1";
const root=process.env.ORE_LIBRARY=mkdtempSync(join(import.meta.dir,"maple-cut-"));
process.on("exit", () => removeScratch(root, {recursive:true, force:true}));
const lib=await initLibrary(root);
let seed=122630;
const random=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0);
let control=0, rejected=0, failedButDeleted=0;
for(let i=0;i<8;i++) {
  const center="Write down the key takeaway for this lesson.";
  const part=["Read the chapter and underline the most surprising idea in your own copy.",center,"Pair up with another person and share the idea you want to use this week."].join("\n\n");
  for(const mode of ["control","repeat","broken"]) {
    const count=mode==="repeat"?2+random()%4:1;
    const text=["# Practice "+random(), ...Array.from({length:count},(_,n)=>"## Lesson "+(n+1)+"\n\n"+part)].join("\n\n")+"\n";
    const item=await addText(lib,text);
    const id=item.meta.id;
    const at=Array.from(item.body.matchAll(/Write down the key/g))[random()%count]!.index!;
    const own=addHighlight(item,{start:at,exact:center,intent:"keep",note:"Personal note "+random()});
    assert.equal(own.start,at);
    if(mode==="broken") {
      // Damaged private Undo storage. No failure writing doc.md or annotations.
      mkdirSync(join(root,".ore","cuts"),{recursive:true});
      writeFileSync(join(root,".ore","cuts",id),"not a directory");
    }
    const intact=()=>findItem(lib,id).body===item.body && readAnnotations(item).some(a=>a.id===own.id && a.note===own.note);
    let cut;
    try {cut=await cutText(lib,id,at,at+5);}
    catch(e) {
      if(mode!=="broken")throw e;
      if(!intact())failedButDeleted++;
      if(!i)console.log({mode,error:(e as any).code,remaining:readAnnotations(item).length,stillInBody:findItem(lib,id).body.includes(center)});
      continue;
    }
    assert.equal(cut.removed[0]!.id,own.id);
    try {await restoreCut(lib,id,cut.id);}
    catch(e) {
      if(mode!=="repeat")throw e;
      if(!i)console.log({mode,count,at,error:String(e),remaining:readAnnotations(item).length});
      rejected++;
      continue;
    }
    assert(intact());
    if(mode==="control")control++;
  }
}
console.log({seed:122630,attemptsPerCase:8,control,rejected,failedButDeleted});
assert.deepEqual({control,rejected,failedButDeleted},{control:8,rejected:0,failedButDeleted:0});
