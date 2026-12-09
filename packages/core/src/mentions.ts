// Where a term he looked up comes up in a source's text (Explain, D97): whole words only, case and a plural
// "s" or "es" ignored. Plain code with no Node in it, so the app's Reader uses the same matcher.

/** Each offset in `body` where `term` stands as a whole word or phrase, from `from` on, in order. */
export function mentions(body: string, term: string, from = 0): number[] {
  const t = term.replace(/\s+/g, " ").trim().toLowerCase();
  if (!t) return [];
  const text = body.toLowerCase();
  const word = (c: string | undefined) => !!c && /[\p{L}\p{N}]/u.test(c);
  const out: number[] = [];
  for (let i = text.indexOf(t, from); i >= 0; i = text.indexOf(t, i + t.length)) {
    let end = i + t.length;
    if (text[end] === "s") end++;
    else if (text.startsWith("es", end)) end += 2;
    if (!word(text[i - 1]) && !word(text[end])) out.push(i);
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
