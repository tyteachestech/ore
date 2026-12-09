import { z } from "zod";
import { locate } from "../anchoring.ts";
import { findItem } from "../items.ts";
import { mentions, sections } from "../mentions.ts";
import type { Library } from "../library.ts";
import { runAgent } from "./adapter.ts";

export const ExplainOutput = z.strictObject({
  here: z.string().min(1),
  general: z.string().min(1),
  earlier: z.string().min(1).nullable(),
});

/** The source's own earlier words on a term (BookOrbit's reading help, 2026-12-09): the passages before the
 *  paragraph he is reading where it came up, the first one and the latest few, in reading order, and where
 *  the first one is, so he can go back to it. Null when this paragraph is the first place it comes up.
 *  Only text before his spot: nothing from further on is told. */
export function earlierIn(body: string, at: number, term: string, latest = 3): { first: number; section: string | null; passages: string[] } | null {
  const para = body.lastIndexOf("\n\n", at);
  const before = mentions(body.slice(0, para < 0 ? 0 : para), term);
  if (!before.length) return null;
  // One passage per paragraph: a paragraph that names the term three times is read once.
  const starts = new Map<number, number>();
  for (const i of before) {
    const p = body.lastIndexOf("\n\n", i);
    if (!starts.has(p)) starts.set(p, i);
  }
  const picks = [...starts.values()];
  const chosen = picks.length <= latest + 1 ? picks : [picks[0]!, ...picks.slice(-latest)];
  return { first: before[0]!, section: sections(body)(before[0]!), passages: chosen.map((i) => paragraphAt(body, i, 800)) };
}

/** The paragraph of `body` around offset `at`, trimmed to a readable length, as context for the AI. */
export function paragraphAt(body: string, at: number, max = 1200): string {
  const from = body.lastIndexOf("\n\n", at);
  const to = body.indexOf("\n\n", at);
  const p = body.slice(from < 0 ? 0 : from + 2, to < 0 ? body.length : to).trim();
  if (p.length <= max) return p;
  const local = Math.max(0, at - (from < 0 ? 0 : from + 2));
  const start = Math.max(0, Math.min(local - max / 2, p.length - max));
  return `…${p.slice(start, start + max).trim()}…`;
}

/** Explain (side quests): a term he doesn't know, in this paragraph and in general, so he can keep
 *  reading. Reading support, like the dictionary: nothing is written, and it is never his answer (D75). */
export async function explainTerm(lib: Library, ref: string, term: string, start?: number) {
  const item = findItem(lib, ref);
  const t = term.replace(/\s+/g, " ").trim();
  if (!t) throw new Error("nothing to explain");
  const at = locate(item.body, t, start ?? 0)?.start ?? start ?? 0;
  const before = earlierIn(item.body, at, t);
  const { data, ai } = await runAgent(lib, {
    prompt: "explain",
    cwd: lib.root,
    schema: ExplainOutput,
    input: { term: t, paragraph: paragraphAt(item.body, at), source: item.meta.title, ...(before ? { earlier: before.passages } : {}) },
  });
  // Where it first came up, for the way back to it; only beside what the AI said the source said there.
  const earlier = before && data.earlier ? data.earlier : null;
  return { ...data, earlier, first: earlier && before ? { at: before.first, section: before.section } : null, ai };
}
