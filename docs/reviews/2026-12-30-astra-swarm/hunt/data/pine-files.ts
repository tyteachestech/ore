// bun codex-out/data/pine-files.ts [delete|accept|manual|two]
import { mkdtempSync, readFileSync, rmSync, writeFileSync, unlinkSync } from "node:fs";
import { dirname, basename, join } from "node:path";
import { createItem, findItem, updateItemMeta, setItemAuthor, renameItem } from "../../packages/core/src/items.ts";
import { findCard, writeCardContent, writeNewCard } from "../../packages/core/src/cards.ts";
import { acceptSuggestedSkill, defaultSkillsYaml, fileItemSkills, removeSkill, restoreSkill } from "../../packages/core/src/skills.ts";
import { ensureTopic } from "../../packages/core/src/topics.ts";
import { paths } from "../../packages/core/src/library.ts";
import { withLock } from "../../packages/core/src/lock.ts";
import { parseFrontmatter } from "../../packages/core/src/frontmatter.ts";
process.env.ORE_NO_ENRICH = "1";
let seed = 481;
const draw = (n: number) => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) % n;
const read = (p: string) => readFileSync(p, "utf8");
const placeholder = (p: string) => join(dirname(p), "." + basename(p) + ".icloud");
const message = (e: unknown) => String(e).split("\n")[0];
const modes = process.argv[2] ? [process.argv[2]] : ["delete", "accept", "manual", "two"];
for (const mode of modes) {
  const failures: object[] = [];
  const n = 8;
  for (let i = 0; i < n; i++) {
    const root = mkdtempSync(join(import.meta.dir, "pine-files-"));
    const lib = { root };
    process.env.ORE_LIBRARY = root;
    try {
      const skill = ["drawing", "spacing", "reading"][draw(3)]!;
      const yaml = paths.skills(lib);
      writeFileSync(yaml, defaultSkillsYaml([{id: skill, name: skill, priority: "P1"}, {id:"teaching", name:"Teaching", priority:"P2"}]));
      const skills = mode === "accept" ? [] : [skill];
      const item = await createItem(lib, { type: "snippet", title: "Spacing", body: "Spaced recall helps retention.\n", skills });
      const id = item.meta.id;
      const {topic, card} = await withLock(paths.lock(lib), () => {
        const {topic} = ensureTopic(lib, { slug: "retrieval", name: "Retrieval", status: "active", skills });
        const card = writeNewCard(lib, { kind: "card", item: id, skills, topics:[topic.slug], content_type: "fact", question: "What helps retention?", answer: "Spaced recall", rubric: [] });
        return { topic, card };
      });
      await updateItemMeta(lib, id, m => ({ ...m, topics:[topic.slug], ...(mode === "accept" && {suggested_skill:{name:"Memory"}}) }));
      const states = () => [yaml, item.docPath, card.path, topic.path].map(read);
      const changed = (before: string[]) => states().flatMap((v,j) => v !== before[j] ? [["skills", "source", "exercise", "topic"][j]] : []);
      if (mode === "delete") {
        const before = states();
        // Finder may leave a placeholder alongside a readable file, blocking writes only.
        writeFileSync(placeholder(yaml), "");
        const remove = () => removeSkill(lib, skill, {archive:true});
        const error = await remove().then(() => "", message);
        unlinkSync(placeholder(yaml));
        const onFailure = changed(before);
        if (!error) throw Error("Delete unexpectedly succeeded despite placeholder");
        const {removed} = await remove();
        await restoreSkill(lib, removed);
        const afterUndo = findItem(lib, id).meta;
        if (onFailure.length || afterUndo.archived_at || !afterUndo.skills.includes(skill)) failures.push({skill,error,onFailure,retryItems:removed.items.length,afterUndo:afterUndo.skills,archived:!!afterUndo.archived_at});
      } else if (mode === "accept") {
        const original = read(topic.path);
        writeFileSync(topic.path, "---\nname: Retrieval\n");
        const before = states();
        const accept = () => acceptSuggestedSkill(lib, id);
        const error = await accept().then(() => "", message);
        const onFailure = changed(before);
        writeFileSync(topic.path, original);
        const retry = await accept().then(() => "", message);
        if (onFailure.length || retry) failures.push({error,onFailure,retry});
      } else if (mode === "manual") {
        const key = "read_next";
        const extra = "Chapter " + (1 + draw(20));
        for (const p of [item.docPath,card.path,topic.path]) writeFileSync(p,read(p).replace(/^---\n/, "---\n" + key + ": " + extra + "\n"));
        const action = i % 2 ? "edit" : "file";
        if (action === "file") await fileItemSkills(lib,id,[skill, "teaching"]);
        else await withLock(paths.lock(lib), () => writeCardContent(findCard(lib, card.meta.id), {answer:"Spaced practice"}));
        const lost = [item.docPath,card.path,topic.path].flatMap((p,j) => parseFrontmatter(read(p)).data[key] !== extra ? [["source","exercise","topic"][j]] : []);
        if (lost.length) failures.push({extra,action,lost});
      } else if (mode === "two") {
        const title = "Spacing " + draw(100);
        const author = "Teacher " + draw(100);
        const saves = [() => renameItem(lib,id,title), () => setItemAuthor(lib,id,author)];
        if (draw(2)) saves.reverse();
        await withLock(paths.lock(lib), () => { /* Verify the fixture has released the lock. */ });
        await Promise.all(saves.map(save => save()));
        const now = findItem(lib,id).meta;
        if (now.title !== title || now.author !== author) failures.push({title,author,seen:[now.title,now.author]});
      } else throw Error("Unknown mode");
    } finally { rmSync(root, {recursive:true,force:true}); }
  }
  console.log(mode, failures.length, "of", n, "failed", JSON.stringify(failures.slice(0,2)));
  if (failures.length) process.exitCode = 1;
}
