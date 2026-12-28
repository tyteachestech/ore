import { fromMarkdown } from "mdast-util-from-markdown";
import { codeOf, passageText } from "../../../packages/core/src/text-map";
import { VIDEO_END } from "./transcript";

type Heading = { start: number; level: number; title: string };

/** Headings in the source's Markdown, including in slices of a book the Reader hasn't drawn yet.
 *  Offsets, like the highlights', are in the original text so repeated titles stay separate.
 *  `math`: a title's formulas marked for a screen that draws them (`passageText`'s `drawn`), else their TeX. */
export function sourceHeadings(body: string, math = false) {
  const headings: Heading[] = [];
  // The text map also understands fences in lists and distinguishes a run of backticks
  // on one line from the start of a block. Keep the common case of a prose book cheap.
  const code = body.includes("```") || body.includes("~~~") ? codeOf(body) : undefined;
  let from = 0;
  for (const m of body.matchAll(/^ {0,3}(?:(#{1,6})[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*|(-+|=+)[ \t]*|(`{3,}|~{3,}).*|[ \t]*)\r?$/gm)) {
    const inCode = code?.[m.index + m[0].search(/\S/)];
    if (m[4] && inCode !== 2) continue; // Inline code can start an underlined title.
    if (!inCode && m[1]) {
      headings.push({ start: m.index, level: m[1].length, title: passageText(m[2]!, math).trim() });
    } else if (!inCode && m[3] && from < m.index) {
      // Only parse the block before a possible Setext underline. The Reader's Markdown
      // parser distinguishes a multiline heading from a list or a horizontal rule.
      const block = body.slice(from, m.index + m[0].length);
      const node = fromMarkdown(block).children.at(-1);
      if (node?.type === "heading" && node.position?.start.offset !== undefined) {
        const start = from + node.position.start.offset;
        headings.push({ start, level: node.depth, title: passageText(body.slice(start, m.index), math).trim() });
      }
    }
    from = m.index + m[0].length + 1;
  }
  return headings;
}

/** The nearest preceding heading, including a mark on the heading itself. In a page with its video, a heading in the
 *  transcript isn't over the page's own text below it. */
export function headingAt(headings: Heading[], start: number, body = ""): Heading | undefined {
  let lo = 0, hi = headings.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (headings[mid]!.start <= start) lo = mid + 1;
    else hi = mid;
  }
  const head = headings[lo - 1];
  return head && body.slice(head.start, start).includes(VIDEO_END) ? undefined : head;
}
