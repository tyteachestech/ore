import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { z } from "zod";
import { writeAtomic } from "./fsutil.ts";
import { nowIso, ulid } from "./ids.ts";
import { AiStamp } from "./items.ts";
import type { Library } from "./library.ts";
import { markSkillDir, skillDir } from "./skill-path.ts";
export { noteParts, type NotePart } from "./note-parts.ts";

/** One part written from memory and checked against the note (D440): kept with the part's lines as they
 *  stood, which came and which central ones he left out. Never a grade, never an exercise, outside FSRS. */
export const PartRecall = z.object({
  id: z.string(),
  at: z.string(),
  part: z.string(),
  text: z.string(),
  lines: z.array(z.string()),
  came: z.array(z.number().int()),
  left_out: z.array(z.number().int()),
  ai: AiStamp.optional(),
});
export type PartRecall = z.infer<typeof PartRecall>;

const recallsPath = (lib: Library, skill: string) => join(skillDir(lib, skill), "part-recalls.json");

export function readPartRecalls(lib: Library, skill: string): PartRecall[] {
  const path = recallsPath(lib, skill);
  if (!existsSync(path)) return [];
  const all = z.array(PartRecall).safeParse(JSON.parse(readFileSync(path, "utf8")));
  if (!all.success) throw new Error(`${path} is not a list of part recalls: ${all.error.issues[0]?.message}`);
  return all.data;
}

/** Called under the library lock. */
export function keepPartRecall(lib: Library, skill: string, r: Omit<PartRecall, "id" | "at">, now = new Date()): PartRecall {
  const kept: PartRecall = { id: ulid(now.getTime()), at: nowIso(now), ...r };
  const path = recallsPath(lib, skill);
  writeAtomic(path, `${JSON.stringify([...readPartRecalls(lib, skill), kept], null, 2)}\n`);
  markSkillDir(dirname(path), skill);
  return kept;
}
