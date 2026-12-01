/** A heading's words as a `#` link names them. The same rule writes a book's links at import
 *  (`headingSlug`, packages/core/src/ingest/markdown.ts). */
export const slug = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");

/** Which heading a `#` link means, by its place in `texts`, or -1: the first whose words it spells,
 *  or for `#summary-2` with no heading spelled that way, the third "Summary" (a book has one a chapter, F1028). */
export function headingFor(texts: string[], id: string): number {
  const slugs = texts.map(slug);
  const want = slug(id);
  const whole = slugs.indexOf(want);
  if (whole >= 0 || !want) return whole;
  const m = /^(.+)-(\d+)$/.exec(want);
  if (!m) return -1;
  let n = Number(m[2]);
  return slugs.findIndex((s) => s === m[1] && n-- === 0);
}
