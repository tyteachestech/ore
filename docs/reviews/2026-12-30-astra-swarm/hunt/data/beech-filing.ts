import {rmSync as removeScratch} from "node:fs";
import { basename, dirname, join } from "node:path";
import { mkdtempSync, readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { createItem, readItemDir, updateItemMeta } from "../../packages/core/src/items.ts";
import { writeNewCard, readCardFile } from "../../packages/core/src/cards.ts";
import { ensureTopic, readTopic } from "../../packages/core/src/topics.ts";
import { acceptSuggestedSkill, defaultSkillsYaml, loadSkills, removeSkill, restoreSkill } from "../../packages/core/src/skills.ts";
process.env.ORE_NO_ENRICH = "1";
const root = mkdtempSync(join(import.meta.dir, "beech-filing-"));
process.on("exit", () => removeScratch(root, {recursive:true, force:true}));
process.env.ORE_LIBRARY = root;
let seed = 24823;
const rand = (n: number) => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) >>> 8) % n;
const counts = { "accept-topic": 0, "accept-exercise": 0, "delete": 0 };
for (const action of Object.keys(counts) as (keyof typeof counts)[]) for (let n = 0; n < 5; n++) {
  const lib = {root: mkdtempSync(join(root, action))};
  const yaml = join(lib.root, "skills.yaml");
  writeFileSync(yaml, defaultSkillsYaml([{ id: "reading", name: "Reading", priority: "P1" }]));
  const skills = ["reading"];
  const item = await createItem(lib, {type:"snippet", title:"Book", body:"Spacing helps recall.", skills});
  const topic = ensureTopic(lib, {slug:"memory", name:"Memory", status:"active", skills}).topic;
  await updateItemMeta(lib, item.meta.id, m => ({...m, topics:[topic.slug], suggested_skill: {name:"Practice"}}));
  const cards = Array.from({length:2+rand(4)}, (_,i) => writeNewCard(lib, {item:item.meta.id, skills, kind:"card", topics:[topic.slug], content_type:"fact", question:"Why? "+i, answer:"Spacing", rubric:[]}));
  const file = action === "delete" ? yaml : action === "accept-topic" ? topic.path : cards[rand(cards.length)]!.path;
  const text = readFileSync(file,"utf8");
  const placeholder = join(dirname(file), "." + basename(file) + ".icloud");
  const snapshot = () => [yaml,item.docPath,topic.path,...cards.map(c=>c.path)].map(p=>readFileSync(p,"utf8"));
  const original = snapshot();
  // A hand edit cut a topic short, or Finder still has a placeholder beside the readable file.
  if (action==="accept-topic") writeFileSync(file, "---\nid: memory\n");
  else writeFileSync(placeholder, "");
  const save = () => action === "delete" ? removeSkill(lib, "reading", {archive:true}) : acceptSuggestedSkill(lib, item.meta.id);
  const failure = await save().then(()=>"", e=>e.message);
  if (action==="accept-topic") writeFileSync(file, text);
  else unlinkSync(placeholder);
  const changed = snapshot().flatMap((s,i)=>s!==original[i]?[["skills","source","topic"][i]??"exercise"]:[]);
  const state = {skills:loadSkills(lib).skills.map(s=>s.id), suggestion:readItemDir(item.dir).meta.suggested_skill ?? null,
    archived:!!readItemDir(item.dir).meta.archived_at, topic:readTopic(lib,topic.slug)?.meta.skills, exercises:cards.map(c=>readCardFile(c.path).meta.skills)};
  const retry = await save().then(async r => {
    if ("removed" in r) {
      await restoreSkill(lib,r.removed);
      return {undoItems:r.removed.items.length, restoredSourceSkills:readItemDir(item.dir).meta.skills, stillArchived:!!readItemDir(item.dir).meta.archived_at};
    }
    return "ok";
  }, e=>e.message);
  if (failure && changed.length) counts[action]++;
  if(!n) console.log(JSON.stringify({action, failure,changed,state,retry}));
}
console.log("Seed 24823, failed saves with partial changes /5",counts);
if (Object.values(counts).some(Boolean)) process.exitCode = 1;
