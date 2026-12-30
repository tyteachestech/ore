// Run with bun from the repo root on a case-insensitive Mac volume, first with --base then without.
import { mkdtempSync, renameSync, statSync, readdirSync } from "node:fs";
import { join, basename } from "node:path";
import { strict as assert } from "node:assert";
import { execFileSync } from "node:child_process";
const base = process.argv.includes("--base");
const revision = "4e4f32f9b";
const root = mkdtempSync(join(import.meta.dir, "filing-"));
Object.assign(process.env, { ORE_LIBRARY: root, ORE_NO_ENRICH: "1" });
if (base) {
  Bun.plugin({
    name: "old-source-cards",
    setup(b) {
      b.onLoad({ filter: /\/packages\/core\/src\/cards\.ts$/ }, () => ({
        loader: "ts",
        contents: execFileSync("git", ["show", revision + ":packages/core/src/cards.ts"], { encoding: "utf8" })
      }));
    }
  });
}
const { writeNewCard, listCards } = await import("../../../packages/core/src/cards.ts");
const { createItem, findItem } = await import("../../../packages/core/src/items.ts");
const { fileItemSkills, defaultSkillsYaml, TYLER_SKILLS } = await import("../../../packages/core/src/skills.ts");
const { writeAtomic } = await import("../../../packages/core/src/fsutil.ts");
const lib = { root };
writeAtomic(join(root, "skills.yaml"), defaultSkillsYaml(TYLER_SKILLS));
const { meta: { id } } = await createItem(lib, { type: "article", title: "Oak", body: "An oak is a tree." });
const c = writeNewCard(lib, { item: id, kind: "card", skills: [], topics: [], content_type: "fact", question: "An oak is a ...?", answer: "Tree", rubric: [] });
const lower = join(root, "cards", basename(c.path).toLowerCase());
renameSync(c.path, lower);
assert.equal(statSync(lower).ino, statSync(c.path).ino, "requires a case-insensitive volume");
assert.equal(listCards(lib).length, 1);
assert.equal(listCards.toString().includes("readOnly"), !base, "wrong revision loaded");
console.log({ cards: base ? revision : "HEAD", files: readdirSync(join(root, "cards")), id: c.meta.id });
for (let i = 0; i < 2; i++) {
  const attempt = await fileItemSkills(lib, id, ["learning"]).then(() => "ok", e => e.message);
  console.log(i ? "warm" : "cold", attempt);
}
const actual = [findItem(lib, id).meta.skills, listCards(lib)[0]!.meta.skills];
console.log({ sourceAndExerciseSkills: actual });
assert.deepEqual(actual, [["learning"], ["learning"]]);
