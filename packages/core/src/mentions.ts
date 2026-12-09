// Where a term he looked up comes up in a source's text (Explain, D97): whole words only, case and a plural
// "s" or "es" ignored. Plain code with no Node in it, so the app's Reader uses the same matcher.

/** Each offset in `body` where `term` stands as a whole word or phrase, from `from` on, in order. */
export function mentions(body: string, term: string, from = 0): number[] {
  const t = term.replace(/\s+/g, " ").trim();
  if (!t) return [];
  // Matched in the text as it is: a lower-cased copy can be longer ("İ" is two), which would shift every offset after it.
  const re = new RegExp(`${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+")}(?:es|s)?`, "giu");
  re.lastIndex = from;
  const word = (c: string | undefined) => !!c && /[\p{L}\p{N}]/u.test(c);
  const out: number[] = [];
  for (let m = re.exec(body); m; m = re.exec(body)) {
    const end = m.index + m[0].length;
    // "es" or "s" taken by the pattern that is really the start of a longer word: the bare term may still stand.
    const bare = m.index + m[0].replace(/(?:es|s)$/iu, "").length;
    if (!word(body[m.index - 1]) && (!word(body[end]) || !word(body[bare]))) out.push(m.index);
  }
  return out;
}

const HEADING = /^#{1,6}\s+(.+?)\s*#*\s*$/;

/** The heading of the section each offset of `body` falls in: `at(i)` is its name, or null before the first. */
export function sections(body: string): (i: number) => string | null {
  const heads: { at: number; name: string }[] = [];
  let at = 0;
  for (const line of body.split("\n")) {
    const m = line.match(HEADING);
    if (m) heads.push({ at, name: m[1]!.replace(/[*_`]/g, "").trim() });
    at += line.length + 1;
  }
  return (i) => heads.filter((h) => h.at <= i).at(-1)?.name ?? null;
}
