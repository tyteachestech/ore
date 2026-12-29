import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// Tyler, 2026-12-29: "all skill mentions should have colored icon". Home, search and the end screen each wrote the name as
// bare text, so the icon was missing wherever a screen forgot it. A skill's name on screen goes through SkillSaid or
// SkillChip. This reads for the way it was written wrong: a name joined into text, or put in a tag, by the screen itself.
const src = join(import.meta.dir, "../src");
const BARE = [
  /(?<![$=])\{[^{}<>`"]*\b\w*[sS]kill(\([^()]*\))?\)?\??\.name\}/, // <h2>What next for {skill.name}?</h2>
  /\{skills\.map\(\(\w+\) => \w+\.name\)\.join/, // <h3>{skills.map((s) => s.name).join(" · ")}</h3>
];
/** The skill's own page and its editors, where the name is the title beside its big icon. */
const OWN = new Set(["Skills.tsx"]);

test("no screen writes a skill's name without its icon", () => {
  const files = (readdirSync(src, { recursive: true }) as string[]).filter((f) => f.endsWith(".tsx") && !OWN.has(f));
  const bare = files.flatMap((f) =>
    readFileSync(join(src, f), "utf8").split("\n").flatMap((l, i) => (BARE.some((r) => r.test(l)) ? [`${f}:${i + 1} ${l.trim().slice(0, 120)}`] : [])));
  expect(bare).toEqual([]);
});
