import {rmSync as removeScratch} from "node:fs";
import { join } from "node:path";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createItem, findItem, readItemDir } from "../../packages/core/src/items.ts";
import { paths } from "../../packages/core/src/library.ts";
import { withLock } from "../../packages/core/src/lock.ts";
import { addHighlight, anchorAnnotations, annotationRevs, reanchorItem, reviseAnnotation } from "../../packages/core/src/annotations.ts";
process.env.ORE_NO_ENRICH="1";
const root=mkdtempSync(join(import.meta.dir,"beech-anchors-"));
process.on("exit", () => removeScratch(root, {recursive:true, force:true}));
process.env.ORE_LIBRARY=root;
let seed=1389;
const random=(n:number)=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)>>>8)%n;
let lost=0, competing=0;
const pairs=[["water","vapor"],["evaporation","condensation"],["atoms","cells"],["trees","plants"],["speed","force"]];
for(let i=0;i<12;i++) {
  const lib={root:mkdtempSync(join(root,"lib-"))};
  const [original,fresh]=pairs[random(pairs.length)]!;
  const body=original+" is the word to remember.\n";
  const item=await createItem(lib,{type:"markdown",title:"Systems "+i,body});
  const mark=(exact:string,note:string) => withLock(paths.lock(lib),()=>addHighlight(findItem(lib,item.meta.id),{exact,start:0,intent:"keep",note},lib));
  const first=await mark(original!,"First note");
  const changed=fresh+" is the next term.\n\n"+body;
  writeFileSync(item.docPath,readFileSync(item.docPath,"utf8").replace(body,changed));
  const edited=readItemDir(item.dir);
  const displayed=anchorAnnotations(edited)[0]!.anchor;
  if(displayed?.start!==changed.indexOf(original!)) throw Error("the first quote did not move as intended");
  const second=await mark(fresh!,"Second note");
  const marks=anchorAnnotations(readItemDir(item.dir)).map(a=>[a.exact,a.note]);
  if(second.id===first.id || !marks.some(([exact,note])=>exact===original&&note==="First note")) lost++;
  if(i<2) console.log("new selection", {original,fresh,displayed,distinctIds:first.id!==second.id,marks});
}
for(let i=0;i<6;i++) {
  const lib={root:mkdtempSync(join(root,"lib-"))};
  const body="Practice retrieval before looking.\n";
  const item=await createItem(lib,{type:"markdown",title:"Lesson "+i,body});
  await withLock(paths.lock(lib),()=>addHighlight(item,{exact:"retrieval",intent:"keep",note:"First note"},lib));
  writeFileSync(item.docPath,readFileSync(item.docPath,"utf8").replace(body,"Lesson "+random(100)+".\n\n"+body));
  const edited=readItemDir(item.dir);
  let doctor!:ReturnType<typeof reanchorItem>;
  let writesWhileLocked=0;
  await withLock(paths.lock(lib),()=>{
    const before=annotationRevs(item.dir)[0]!;
    // An editor owns the lock and has just read the note. Doctor --fix starts now.
    doctor=reanchorItem(lib,edited);
    writesWhileLocked=annotationRevs(item.dir).length-1;
    reviseAnnotation(edited,before,{note:"Second note"});
  });
  await doctor;
  const revisions=annotationRevs(item.dir).map(a=>[a.rev,a.start,a.note]);
  if(writesWhileLocked || new Set(revisions.map(a=>a[0])).size!==revisions.length) competing++;
  if(!i) console.log("repair", {writesWhileLocked,revisions});
}
console.log({seed:1389,lost,totalSelections:12,competing,totalRepairs:6});
if(lost||competing)process.exitCode=1;
