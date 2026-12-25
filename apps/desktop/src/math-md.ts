import type ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import renderA11yString from "katex/contrib/render-a11y-string";
import "katex/dist/katex.min.css";
import { inProse } from "../../../packages/core/src/markers";
import { passageText } from "../../../packages/core/src/text-map";

type Props = Parameters<typeof ReactMarkdown>[0];

// Markdown with formulas drawn by KaTeX, as the reader draws a source's (D96) and a note keeps them (D38):
// `$$…$$` inline or on its own line, a single `$` staying a dollar, so a price never reads as math.
export const remarkPlugins = [remarkGfm, [remarkMath, { singleDollarTextMath: false }]] as NonNullable<Props["remarkPlugins"]>;

type MdNode = { type: string; value?: string; data?: object; children?: MdNode[] };
/** A formula alone in its paragraph is shown on its own line, full size, as ChatGPT and Claude show one:
 *  an AI writes `$$x$$` on one line where a document writes a `$$` block. In a list or a quote too; a table
 *  cell holds no paragraph, so a formula there stays inline. */
const loneDisplay = () => (tree: MdNode) => {
  const walk = (parent: MdNode) =>
    parent.children?.forEach((n, i) => {
      const m = n.type === "paragraph" && n.children?.length === 1 ? n.children[0]! : null;
      if (m?.type !== "inlineMath") return walk(n);
      const code = { type: "element", tagName: "code", properties: { className: ["language-math", "math-display"] }, children: [{ type: "text", value: m.value }] };
      parent.children![i] = { type: "math", value: m.value, data: { hName: "pre", hChildren: [code] } };
    });
  walk(tree);
};
const replyRemark = [...remarkPlugins, loneDisplay] as NonNullable<Props["remarkPlugins"]>;
export const rehypeMath = [rehypeKatex, { output: "htmlAndMathml", throwOnError: false }] as NonNullable<Props["rehypePlugins"]>[number];
/** What a tutor or Ask reply is drawn with: its formulas too (F320). */
export const reply = { remarkPlugins: replyRemark, rehypePlugins: [rehypeMath] as NonNullable<Props["rehypePlugins"]> };

// A single-dollar formula, read as Pandoc reads one (no space inside either `$`, no digit right after the
// closing one) and more strictly: nothing of a word or a path (a letter, digit, _ or /) against either `$`
// from outside, and no / at its own edges, so "$5 and $10", `$HOME/$USER/bin` and "$A and $B" stay as written.
const SINGLE = /(?<![$\\\p{L}\p{N}_/])\$(?![$\s/])([^$\n]*?[^\s$\\/])\$(?![$\p{L}\p{N}_/])/gu;

/** An AI's own ways of writing a formula, `$x$`, `\(x\)` and `\[x\]`, written as `$$x$$` (on its own line for
 *  `\[x\]`), in its prose only: never in code (a block still being written included) or a `$$` formula. */
export function aiMath(text: string): string {
  return inProse(text, (prose) =>
    prose
      .replace(/\\\[([\s\S]+?)\\\]/g, (_, x: string) => `\n\n$$${x.trim()}$$\n\n`)
      .replace(/\\\((.+?)\\\)/g, (_, x: string) => `$$${x.trim()}$$`)
      .replace(SINGLE, (_, x: string) => `$$${x}$$`),
  );
}

/** Where a reply being typed out may stop (D321): never inside a formula, which would show as
 *  its TeX letter by letter. Cut inside one the whole of `full` holds, it runs on to the formula's end, so the
 *  formula appears drawn; cut after an opening `$$`, `\[` or `\(` whose close hasn't come, it stops before it. */
export function wholeFormulas(shown: string, full: string): string {
  const at = shown.length;
  for (const m of full.matchAll(/\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\(.+?\\\)/g)) if (m.index < at && at < m.index + m[0].length) return full.slice(0, m.index + m[0].length);
  for (const m of full.matchAll(SINGLE)) if (m.index < at && at < m.index + m[0].length) return full.slice(0, m.index + m[0].length);
  const open = Math.max(shown.split("$$").length % 2 === 0 ? shown.lastIndexOf("$$") : -1, shown.lastIndexOf("\\[") > shown.lastIndexOf("\\]") ? shown.lastIndexOf("\\[") : -1, shown.lastIndexOf("\\(") > shown.lastIndexOf("\\)") ? shown.lastIndexOf("\\(") : -1);
  return open >= 0 ? shown.slice(0, open) : shown;
}

/** An exercise's words for VoiceOver, where they are said and not drawn (a label, an announcement): its formulas in
 *  words, or as their TeX where KaTeX has no words for them, and its blank and Markdown as they sound. */
export const spoken = (text: string): string =>
  passageText(aiMath(text.replace(/_{4,}/g, "blank")), true).replace(/\$\$([\s\S]+?)\$\$/g, (_, tex: string) => {
    try {
      return renderA11yString(tex);
    } catch {
      return tex.trim();
    }
  });
