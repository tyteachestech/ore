import { z } from "zod";
import { paths, type Library } from "../library.ts";
import { withLock } from "../lock.ts";
import { getNotes } from "../notes.ts";
import { keepPartRecall, noteParts, type PartRecall } from "../parts.ts";
import { loadSkills } from "../skills.ts";
import { runAgent } from "./adapter.ts";
import { retrieve, type Passage } from "./ask.ts";
import { findItem, listItems } from "../items.ts";
import { isQuestionOnly } from "../annotations.ts";

export const PartRecallOutput = z.strictObject({
  came: z.array(z.number().int()),
  left_out: z.array(z.number().int()).max(2),
});

/** The CLI names unique lines by their words. The phone sends the lines as shown and the places it marked. */
export const PartMarks = z.union([z.array(z.string()), z.strictObject({
  lines: z.array(z.string()).min(1),
  left_out: z.array(z.number().int().positive()),
})]);

/** He wrote one part (`at`: its place among the parts, from 0) of his skill note from memory (D440): the AI marks which of the part's lines came
 *  and at most two central ones he left out; kept with the AI that read it. Never a grade (D21). `mine`: the lines he
 *  marked as left out himself, by their words, where no AI runs (the iPhone): kept as marked, the AI not asked. By words,
 *  not number: a line added to the part since he marked (a sync from the Mac) would move a number onto another line. */
export async function recallPart(lib: Library, skill: string, heading: string, text: string, at?: number, mine?: z.infer<typeof PartMarks>): Promise<PartRecall> {
  const t = text.trim();
  if (!t) throw new Error("write what you remember first");
  const s = loadSkills(lib).skills.find((x) => x.id === skill);
  if (!s) throw new Error(`unknown skill "${skill}"`);
  const readPart = () => {
    // By its place when given: two parts may share a name (an "Examples" under each).
    const parts = noteParts(getNotes(lib, { skill }).text);
    const part = at === undefined ? parts.find((p) => p.heading === heading.trim()) : parts[at]?.heading === heading.trim() ? parts[at] : undefined;
    if (!part) throw new Error(at === undefined ? `the note has no part "${heading.trim()}"` : `the note's part ${at + 1} is no longer "${heading.trim()}"`);
    if (!part.lines.length) throw new Error(`"${part.heading}" has nothing under it to compare with`);
    return part;
  };
  if (mine) return withLock(paths.lock(lib), () => {
    const part = readPart();
    const changed = new Error(`"${part.heading}" changed since you marked it: mark it again`);
    let places: number[], shown: number[];
    if (Array.isArray(mine)) {
      shown = part.lines.map((_, i) => i + 1);
      places = mine.map((line) => {
        const i = part.lines.indexOf(line);
        if (i < 0 || i !== part.lines.lastIndexOf(line)) throw changed;
        return i + 1;
      });
    } else {
      // A sync may have inserted other lines. The ones he saw must still occur in the same order, including repeats.
      const seen = new Set(mine.lines);
      shown = part.lines.flatMap((line, i) => seen.has(line) ? [i + 1] : []);
      if (shown.length !== mine.lines.length || shown.some((n, i) => part.lines[n - 1] !== mine.lines[i])) throw changed;
      if (mine.left_out.some((n) => n < 1 || n > shown.length)) throw changed;
      places = mine.left_out.map((n) => shown[n - 1]!);
    }
    const out = [...new Set(places)].sort((a, b) => a - b);
    const came = shown.filter((x) => !out.includes(x));
    return keepPartRecall(lib, skill, { part: part.heading, text: t, lines: part.lines, came, left_out: out });
  });
  const part = readPart();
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

/** Where his sources say a line he left out (D441, read what you missed): the skill's sources' passages
 *  that match it best, at most `max`, his own notes left out (the line came from his note). No AI: a search. */
export function missedPassages(lib: Library, skill: string, line: string, max = 1): Passage[] {
  // A try or a question he typed is a snippet of his own words, not a source to read (isQuestionOnly).
  const ids = listItems(lib).filter((i) => i.meta.skills.includes(skill) && !i.meta.archived_at && !isQuestionOnly(i)).map((i) => i.meta.id);
  if (!ids.length) return [];
  // His notes and highlights on those sources come back too, uncapped: ask for every match, then keep the sources' own text.
  return retrieve(lib, line, Infinity, ids).filter((p) => !p.from).slice(0, max).map((p) => ({ ...p, heading: chapterTitle(findItem(lib, p.item).body, p) ?? p.heading }));
}

const MONTH = "(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\\b\\.?";
const DATED = new RegExp(`\\b(?:${MONTH}\\s+\\d{1,2}|\\d{1,2}\\s+${MONTH}),?\\s+\\d{4}[.\\s]*$`);
/** The title over a passage's own heading, when that heading is only the date line right under it. */
function chapterTitle(body: string, p: Passage): string | undefined {
  const [over, own] = [...body.slice(0, p.start).matchAll(/^(#{1,6})[ \t]+(.+)$/gm)].slice(-2);
  if (!over || !own || over[1]!.length >= own[1]!.length || !DATED.test(own[2]!) || body.slice(over.index + over[0].length, own.index).trim()) return undefined;
  const title = over[2]!.replace(/\\/g, "").trim();
  return title === p.title ? undefined : title;
}
