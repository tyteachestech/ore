import { z } from "zod";
import { paths, type Library } from "../library.ts";
import { withLock } from "../lock.ts";
import { getNotes } from "../notes.ts";
import { keepPartRecall, noteParts, type PartRecall } from "../parts.ts";
import { loadSkills } from "../skills.ts";
import { runAgent } from "./adapter.ts";

export const PartRecallOutput = z.strictObject({
  came: z.array(z.number().int()),
  left_out: z.array(z.number().int()).max(2),
});

/** He wrote one part (`at`: its place among the parts, from 0) of his skill note from memory (D440): the AI marks which of the part's lines came
 *  and at most two central ones he left out; kept with the AI that read it. Never a grade (D21). */
export async function recallPart(lib: Library, skill: string, heading: string, text: string, at?: number): Promise<PartRecall> {
  const t = text.trim();
  if (!t) throw new Error("write what you remember first");
  const s = loadSkills(lib).skills.find((x) => x.id === skill);
  if (!s) throw new Error(`unknown skill "${skill}"`);
  // By its place when given: two parts may share a name (an "Examples" under each).
  const parts = noteParts(getNotes(lib, { skill }).text);
  const part = at === undefined ? parts.find((p) => p.heading === heading.trim()) : parts[at]?.heading === heading.trim() ? parts[at] : undefined;
  if (!part) throw new Error(at === undefined ? `the note has no part "${heading.trim()}"` : `the note's part ${at + 1} is no longer "${heading.trim()}"`);
  if (!part.lines.length) throw new Error(`"${part.heading}" has nothing under it to compare with`);
  const { data, ai } = await runAgent(lib, {
    prompt: "part-recall",
    cwd: lib.root,
    schema: PartRecallOutput,
    input: { skill: s.name, goal: s.goal ?? null, part: part.heading, lines: part.lines.map((text, i) => ({ n: i + 1, text })), text: t },
    check: (o) => {
      const all = [...o.came, ...o.left_out];
      const bad = all.filter((n, i) => n < 1 || n > part.lines.length || all.indexOf(n) !== i);
      return bad.length ? `came and left_out must be different line numbers from 1 to ${part.lines.length}, a line in one of them only; got ${bad.join(", ")}` : null;
    },
  });
  return withLock(paths.lock(lib), () => keepPartRecall(lib, skill, { part: part.heading, text: t, lines: part.lines, came: data.came, left_out: data.left_out, ai }));
}
