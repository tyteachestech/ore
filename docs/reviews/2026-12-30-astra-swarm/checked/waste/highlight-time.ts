import * as original from "node:fs"
import {join,resolve,dirname} from "node:path"
import {paired} from "./paired"
import assert from "node:assert/strict"
import {openIndex} from "../../packages/core/src/db"
import {skillReport} from "../../packages/core/src/study"
import {readAnnotations} from "../../packages/core/src/annotations"
import {hasMark} from "../../packages/core/src/marks"
const lib={root:process.env.ORE_LIBRARY!}
const root=resolve(lib.root,"..")
assert(root.startsWith(import.meta.dir+"/bench-"))
const core=resolve("packages/core/src")+"/"
  const patch = (file:string, replacements:[string,string][]) => {
    let src = original.readFileSync(core+file, "utf8");
    for (const [before,after] of replacements) {
      assert.ok(src.includes(before), before);
      src = src.replace(before, after);
    }
    original.writeFileSync(join(root,file),src.replaceAll('from "./','from "'+core));
  };
  // Pass the existing source rows and, for skill statistics, latest revisions
  // already parsed to separate answers with and without the learner's own words.
  patch("today.ts", [
    ["only?: string): Map<string, Annotation[]>", "only?: string, items: Iterable<import('./db.ts').ItemRow> = index.items(), seen?: Map<string, Annotation[]>): Map<string, Annotation[]>"],
    ["for (const item of index.items())", "for (const item of items)"],
    ['tries = logNames(dir, "apply") ? readAnnotations({ dir })', 'const rows = seen?.get(dir); tries = rows || logNames(dir, "apply") ? readAnnotations({ dir }, rows)'],
    ["const tries = shownTries(index);", "const tries = shownTries(index, undefined, inputs.selected.items.values());"]
  ]);
  patch("study.ts", [
    ['from "./today.ts"', 'from "' + join(root,"today.ts") + '"'],
    ["annotationNotes(dirs: string[])", "annotationNotes(dirs: string[], seen?: Map<string, ReturnType<typeof annotationRevs>>)"],
    ["for (const dir of dirs) for (const a of latestRevs(annotationRevs(dir))) out.set(a.id, visibleWords(a).trim());",
     "for (const dir of dirs) { const rows = latestRevs(annotationRevs(dir)); seen?.set(dir, rows); for (const a of rows) out.set(a.id, visibleWords(a).trim()); }"],
    ["const notes = annotationNotes(only ?", "const seen = only ? new Map<string, ReturnType<typeof annotationRevs>>() : undefined; const notes = annotationNotes(only ?"],
    ["i.path))) : itemDirs(lib));", "i.path))) : itemDirs(lib), seen);"],
    ["return { skills, total, cards, reviews, w, peak:", "return { skills, total, cards, reviews, w, items, seen, peak:"],
    ["[row], cards, reviews, w, peak }", "[row], cards, reviews, w, items, seen, peak }"],
    ["shownTries(index, skill)", "shownTries(index, skill, items, seen)"]
  ]);
  const patched = await import(join(root,"study.ts"));
const now=new Date(),index=openIndex(lib)
const all=index.items(),cards=index.cards()
for(const scenario of ["seed","marked","every"]){
 const ids=new Map()
 for(const item of all.filter(x=>x.skills.includes("learning"))){
  const marks=readAnnotations({dir:dirname(join(lib.root,item.path))})
  const mark=scenario==="every"?marks[0]:marks.find(a=>hasMark(a,"card"))
  if(scenario!=="seed"&&mark)ids.set(item.id,mark.id)
 }
 const sample=cards.map(c=>ids.has(c.item)?{...c,annotation:ids.get(c.item)}:c)
 const eligible=sample.filter(c=>c.skills.includes("learning")&&c.annotation)
 console.log({scenario,linked:eligible.length,sources:new Set(eligible.map(c=>c.item)).size})
 // Isolate reuse with a pre-opened index and the same exercise array for both calls
 index.cards=()=>sample
 paired("12 "+scenario,()=>skillReport(lib,"learning",now,index),()=>patched.skillReport(lib,"learning",now,index),15)
}
index.close()
