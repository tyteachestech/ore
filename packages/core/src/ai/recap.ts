import { z } from "zod";
import { findItem } from "../items.ts";
import type { Library } from "../library.ts";
import { runAgent } from "./adapter.ts";

export const RecapOutput = z.strictObject({ recap: z.string().min(1) });

/** How much he read last, in words, that the recap is written from. */
export const RECAP_WORDS = 900;

/** The last stretch he read before body offset `to`: about `words` words, starting at a paragraph when one
 *  begins in the first half of it, so the recap doesn't open mid-sentence. */
export function lastRead(body: string, to: number, words = RECAP_WORDS): string {
  const text = body.slice(0, Math.max(0, Math.min(body.length, to)));
  const starts = [...text.matchAll(/\S+/g)].map((m) => m.index);
  if (!starts.length) return "";
  let from = starts[Math.max(0, starts.length - words)]!;
  const para = from > 0 && text[from - 1] !== "\n" ? text.indexOf("\n\n", from) : -1;
  if (para >= 0 && para < from + (text.length - from) / 2) from = para + 2;
  return text.slice(from).trim();
}

/** Coming back (BookOrbit's "where you stopped", 2026-12-09): after a break, a few sentences on what the
 *  last pages he read said, written from those pages alone, after he has tried to recall it himself.
 *  Reading support, like Explain: nothing is written. */
export async function recapAt(lib: Library, ref: string, to: number) {
  const item = findItem(lib, ref);
  // `to` is the end of the last block that was in view, often only its first lines: it stops before that block.
  const gap = item.body.lastIndexOf("\n\n", to - 1);
  const pages = lastRead(item.body, gap > 0 ? gap : to);
  if (!pages) throw new Error("nothing read yet to recap");
  const { data, ai } = await runAgent(lib, { prompt: "recap", cwd: lib.root, schema: RecapOutput, input: { source: item.meta.title, pages } });
  return { ...data, ai };
}
