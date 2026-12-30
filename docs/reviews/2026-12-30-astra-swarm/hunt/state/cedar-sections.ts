// The phone records the selected part's lines. Both skill pages read the same history.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { defaultSkillsYaml } from "../../packages/core/src/skills";
import { setNotes, getNotes } from "../../packages/core/src/notes";
import { noteParts, readPartRecalls } from "../../packages/core/src/parts";
import { recallPart } from "../../packages/core/src/ai/part-recall";
import { pickPart } from "../../apps/desktop/src/ten-minutes";

const root = mkdtempSync(join(import.meta.dir, "cedar-sections-"));
try {
  process.env.ORE_LIBRARY = root;
  process.env.ORE_NO_ENRICH = "1";
  const ref = { skill: "math" };
  writeFileSync(join(root, "skills.yaml"), defaultSkillsYaml([{ id: ref.skill, name: "Math", priority: "P2" }]));
  const note = "## Examples\n\nA square has four sides.\n\n## Examples\n\nA triangle has three sides.";
  await setNotes({ root }, ref, note);
  const fresh = () => noteParts(getNotes({ root }, ref).text);
  const seen: number[] = [];
  for (let round = 0; round < 4; round++) {
    const parts = fresh();
    const next = pickPart(parts, readPartRecalls({ root }, ref.skill))!;
    seen.push(next);
    const p = parts[next]!;
    await recallPart({ root }, ref.skill, p.heading, p.lines.join(" "), next, { lines: p.lines, left_out: [] });
  }
  const disk = readPartRecalls({ root }, ref.skill).map((r) => r.lines);
  console.log({ seen, disk, expectedSecond: fresh()[1]!.lines });
  if (seen[0] !== 0 || seen[1] !== 1) throw new Error("Ten minutes repeated a part before the untouched one with the same heading [D442]");
} finally {
  rmSync(root, { recursive: true, force: true });
}
