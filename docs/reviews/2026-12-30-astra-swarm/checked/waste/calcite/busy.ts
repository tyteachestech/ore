// From repo root, bun codex-out/check-waste/calcite/skill.ts
// Deterministic work counts in the core functions behind Today and stats --skill.
// No app or CLI launch. Everything written goes to a fresh, disposable sibling.
import { mock } from "bun:test";
import * as fs from "node:fs";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";

const root = fs.mkdtempSync(join(import.meta.dir, "skill-"));
process.env.ORE_LIBRARY = root;
process.env.ORE_NO_ENRICH = "1";
process.env.ORE_DEVICE = "probe";
delete process.env.ORE_SEARCH_LATER;
const core = resolve(import.meta.dir, "../../../packages/core/src") + "/";
const original = { ...fs };
const fresh = () => ({ sourceDirLists:0, annotationStats:0, noteStats:0, noteExists:0, diagramExists:0,
  noteReads:0, highlightReads:0, highlightBytes:0, itemQueries:0, itemRows:0, itemJSON:0, highlightJSON:0, writes:0 });
let busy=""; let count = fresh(), active = false;
const hit = (p:unknown) => active && typeof p==="string" && p.startsWith(root + "/items/");
const log = /\/annotations[^/]*\.jsonl$/;
mock.module("node:fs", () => ({ ...original,
  readdirSync(p,...a) {
    if (hit(p) && /-[A-Z0-9]{26}$/.test(p)) count.sourceDirLists++;
    return original.readdirSync(p,...a);
  },
  statSync(p,...a) {
    if(busy && p===busy)throw Object.assign(new Error("unrelated note busy"),{code:"EBUSY"});
    if (hit(p)) {
      if (log.test(p)) count.annotationStats++;
      if (p.endsWith("/notes.md")) count.noteStats++;
    }
    return original.statSync(p,...a);
  },
  existsSync(p) {
    if (hit(p)) {
      if (p.endsWith("/notes.md")) count.noteExists++;
      if (p.endsWith("/diagrams")) count.diagramExists++;
    }
    return original.existsSync(p);
  },
  readFileSync(p,...a) {
    const value = original.readFileSync(p,...a);
    if (hit(p)) {
      if (log.test(p)) { count.highlightReads++; count.highlightBytes += Buffer.byteLength(value); }
      if (p.endsWith("/notes.md")) count.noteReads++;
    }
    return value;
  },
  writeFileSync(p,...a) {
    if (hit(p)) count.writes++;
    return original.writeFileSync(p,...a);
  },
}));
try {
  const { createItem } = await import(core+"items.ts");
  const { addHighlight } = await import(core+"annotations.ts");
  const { markTried } = await import(core+"tries.ts");
  const { writeNewCard } = await import(core+"cards.ts");
  const { defaultSkillsYaml } = await import(core+"skills.ts");
  const { paths } = await import(core+"library.ts");
  const { notesPath } = await import(core+"notes.ts");
  const { writeAtomic } = await import(core+"fsutil.ts");
  const { openIndex, LibraryIndex, withReviewIndex } = await import(core+"db.ts");
  const { skillReport, recordReview } = await import(core+"study.ts");
  const { today } = await import(core+"today.ts");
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
  const patchedHome = await import(join(root,"today.ts"));
  const lib = {root};
  writeAtomic(paths.skills(lib), defaultSkillsYaml([{id:"study",name:"Study",priority:"P2"},{id:"other",name:"Other",priority:"P2"}]));
  const notes:string[] = [];
  const n=600;
  let tried:string|undefined, rated:string|undefined;
  for(let i=0;i<n;i++) {
    const skills = i%5===0 ? ["study"] : ["other"];
    const item = await createItem(lib,{type:"markdown",title:"Chapter "+i,body:"Recall the material without looking. Test an example.",skills});
    const a = addHighlight(item,{exact:"Test an example",intent:i%3===0 ? "apply" : "keep",note:"Use it "+i});
    if (!i) tried=a.id;
    for(let j=0;j<4;j++) {
      const c = writeNewCard(lib,{kind:"card",skills,item:item.meta.id,annotation:j===0 ? a.id : undefined,topics:[],content_type:"fact",question:"Case "+i+"-"+j,answer:"Recall",rubric:[]});
      if(!i && !j) rated = c.meta.id;
    }
    const note = notesPath(item);
    writeAtomic(note, "A note about chapter "+i);
    if(i%5!==0 && notes.length<30) notes.push(note);
  }
  await markTried(lib,tried!,{reflection:"It worked"});
  const now=new Date();
  await recordReview(lib,rated!,{rating:3, now:new Date(+now-3600000)});
  openIndex(lib).close();
  // Count SELECT output and real JSON.parse calls in LibraryIndex.items (one SELECT per call).
  const items = LibraryIndex.prototype.items, parse = JSON.parse;
  let inside = false;
  JSON.parse = function(s,...rest) {
    if(active && inside) count.itemJSON++;
    if(active && typeof s === "string" && s.includes('"intent"') && s.includes('"exact"')) count.highlightJSON++;
    return parse(s,...rest);
  };
  LibraryIndex.prototype.items = function () {
    if(active) count.itemQueries++;
    inside=true;
    try {
      const rows=items.call(this);
      if(active) count.itemRows += rows.length;
      return rows;
    } finally { inside=false; }
  };
  const read = (f:()=>any) => {
    count=fresh();
    active=true;
    try { return {result:f(),cost:count}; } finally { active=false; }
  };
  const regular = (fn:typeof skillReport) => {
    const index = openIndex(lib);
    try { return fn(lib,"study",now,index); } finally { index.close(); }
  };
  const narrow = (fn:typeof skillReport) => withReviewIndex(lib,undefined,index=>fn(lib,"study",now,index));
  const check = (s:string) => {
    const index=openIndex(lib);
    try { assert.equal(index.search(s,100).filter(h=>h.kind==="notes").length, notes.length); }
    finally { index.close(); }
  };
  console.log(JSON.stringify({sources:n,exercises:4*n,studied:120,unrelatedChanged:notes.length,allFiled:true}));
  for (let rep=1;rep<=2;rep++) {
    const home = read(()=>today(lib,now));
    const homeAfter = read(()=>patchedHome.today(lib,now));
    assert.deepEqual(home.result,homeAfter.result);
    assert.equal(home.result.skills.find(x=>x.skill==="study").shown.used,1);
    const before = read(()=>regular(skillReport));
    const scopeOnly = read(()=>narrow(skillReport));
    const reuseOnly = read(()=>regular(patched.skillReport));
    const after = read(()=>narrow(patched.skillReport));
    assert.equal(before.result.shown.used,1);
    assert.equal(before.result.reviews,1);
    assert.equal(before.result.strength.new,479);
    for(const x of [scopeOnly,reuseOnly,after]) assert.deepEqual(before.result,x.result);
    assert.equal(before.cost.itemQueries,2);
    assert.equal(home.cost.itemQueries,2);
    assert.equal(after.cost.itemQueries,1);
    assert.equal(homeAfter.cost.itemQueries,1);
    assert.equal(after.cost.noteStats,0);
    assert.equal(before.cost.noteStats,n);
    assert.equal(after.cost.highlightReads,120);
    const changed = [];
    for (const [token,f] of [["sodalite",()=>regular(skillReport)],["feldspathic",()=>narrow(skillReport)]] as const) {
      for (const note of notes) writeAtomic(note, token + " for example "+rep);
      const c=read(f);
      assert.deepEqual(before.result,c.result);
      check(token);
      changed.push(c.cost);
    }
    assert.equal(changed[0].noteReads,notes.length);
    assert.equal(changed[1].noteReads,0);
    console.log(JSON.stringify({rep,home:home.cost,homeAfter:homeAfter.cost,before:before.cost,scopeOnly:scopeOnly.cost,reuseOnly:reuseOnly.cost,after:after.cost,changedBefore:changed[0],changedScopeOnly:changed[1],sameAnswers:true,laterSearchFoundAll:true}));
  }
  const expected=regular(skillReport)
  busy=notes[0]
  let error;
  try { regular(skillReport) } catch(e) { error=e.message }
  assert.deepEqual(narrow(skillReport),expected)
  console.log(JSON.stringify({regular:error??"ok",narrow:"identical to healthy"}))
} finally {
  original.rmSync(root, {force:true,recursive:true});
}
