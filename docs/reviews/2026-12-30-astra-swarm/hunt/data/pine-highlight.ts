// bun codex-out/data/pine-highlight.ts
import {mkdtempSync, readFileSync, writeFileSync, rmSync} from "node:fs";
import {join} from "node:path";
import {createItem, findItem} from "../../packages/core/src/items.ts";
import {addHighlight, anchorAnnotations, reanchorItem, readAnnotations, reviseAnnotation, annotationRevs,findAnnotation} from "../../packages/core/src/annotations.ts";
import {defaultSkillsYaml} from "../../packages/core/src/skills.ts";
import {paths} from "../../packages/core/src/library.ts";
import {withLock} from "../../packages/core/src/lock.ts";
import {sha256} from "../../packages/core/src/fsutil.ts";
process.env.ORE_NO_ENRICH = "1";
let seed=0x2fd0;
const draw=(n:number)=>(seed=(Math.imul(48271, seed) + 67) >>> 0)%n;
for (const test of ["selection","same","doctor"]) {
  const failures: object[]=[];
  const n=8;
  for (let i=0;i<n;i++) {
    const root=mkdtempSync(join(import.meta.dir,"pine-highlight-"));
    const lib={root};
    process.env.ORE_LIBRARY=root;
    try {
      writeFileSync(paths.skills(lib),defaultSkillsYaml());
      const oldQuote="Spacing";
      const newQuote=["Testing","Writing","Reading","Drawing"][draw(4)]!;
      const introduction="# Lesson " + draw(100) + "\n\n";
      const paragraph="Spacing practice helps students remember material for longer.\n";
      const item=await createItem(lib,{type:"markdown",title:"Study techniques",body:introduction+paragraph});
      const id=item.meta.id;
      const mark=(exact:string,note?:string)=>withLock(paths.lock(lib),()=>addHighlight(findItem(lib,id),{exact,note,intent:"keep"},lib));
      const original=await mark(oldQuote,"Try a longer delay");
      const extra=newQuote+" can also improve what students recall.\n\n";
      writeFileSync(item.docPath,readFileSync(item.docPath,"utf8").replace(paragraph,extra+paragraph));
      const edited=findItem(lib,id);
      const actualStart=edited.body.indexOf(oldQuote);
      const visible=anchorAnnotations(edited)[0]!;
      if (visible.anchor?.start!==actualStart) throw Error("The initial visible anchor did not move to Spacing");
      if(test==="selection") {
        const saved=await mark(newQuote,"Add this to lesson two");
        const after=readAnnotations(edited);
        if (saved.id===original.id || after.length!==2 || !after.some(a=>a.id===original.id && a.note===original.note))
          failures.push({newQuote,returned:saved.exact,visible:after.map(a=>[a.exact,a.note])});
      } else if (test==="same") {
        const saved=await mark(oldQuote);
        const after=readAnnotations(edited);
        if(saved.id!==original.id || after.length!==1) failures.push({returned:saved.exact,visible:anchorAnnotations(edited).map(a=>[a.exact,a.anchor?.start])});
      } else {
        // Interleave the repair called by doctor --fix between an annotate command's
        // locked read and write. No timers, subprocesses or stubs.
        let pending!:ReturnType<typeof reanchorItem>;
        let underLock=0;
        await withLock(paths.lock(lib),()=>{
          const current=findAnnotation(lib,original.id);
          pending=reanchorItem(lib,edited);
          underLock=readAnnotations(edited)[0]!.rev;
          reviseAnnotation(current.item,current.annotation,{note:"Try a full week"});
        });
        await pending;
        const after=findItem(lib,id);
        const latest=readAnnotations(after)[0]!;
        if(underLock!==1 || latest.start!==actualStart || latest.note!=="Try a full week")
          failures.push({underLock,revs:annotationRevs(edited.dir).map(a=>a.rev),latestStart:latest.start,actualStart,hashMarkedCurrent:after.meta.text_sha256===sha256(after.body)});
      }
    } finally { rmSync(root,{recursive:true,force:true}); }
  }
  console.log(test,failures.length,"of",n,"failed",JSON.stringify(failures.slice(0,2)));
  if(failures.length) process.exitCode=1;
}
