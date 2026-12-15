import { passageText } from "../../../packages/core/src/text-map";

type Heading = { start: number; level: number; title: string };

/** Headings in the source's Markdown, including in slices of a book the Reader hasn't drawn yet.
 *  Offsets, like the highlights', are in the original text so repeated titles stay separate. */
export function sourceHeadings(body: string) {
  const headings: Heading[] = [];
  let fence: string | undefined;
  for (const m of body.matchAll(/^ {0,3}(?:(#{1,6})[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*|(`{3,}|~{3,})(.*))$/gm)) {
    if (m[3]) {
      if (!fence) fence = m[3];
      else if (m[3].startsWith(fence) && !m[4]?.trim()) fence = undefined;
    }
    else if (!fence) headings.push({ start: m.index!, level: m[1]!.length, title: passageText(m[2]!).trim() });
  }
  return headings;
}

/** The nearest preceding heading, including a mark on the heading itself. */
export function headingAt(headings: Heading[], start: number): Heading | undefined {
  let lo = 0, hi = headings.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (headings[mid]!.start <= start) lo = mid + 1;
    else hi = mid;
  }
  return headings[lo - 1];
}
