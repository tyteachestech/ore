import type ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkParse from "remark-parse";
import { unified, type PluggableList } from "unified";
import rehypeKatex from "rehype-katex";
import renderA11yString from "katex/contrib/render-a11y-string";
import "katex/dist/katex.min.css";
import { inProse } from "../../../packages/core/src/markers";
import { FORMULA, passageText } from "../../../packages/core/src/text-map";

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

type Hast = { type: string; tagName?: string; value?: string; properties?: { className?: unknown }; children?: Hast[] };
const has = (n: Hast, name: string) => Array.isArray(n.properties?.className) && n.properties.className.includes(name);
const box = (className: string, children: Hast[]): Hast => ({ type: "element", tagName: "span", properties: { className: [className] }, children });
const lettersOf = (n: Hast): number => n.value?.length ?? n.children?.reduce((sum, c) => sum + lettersOf(c), 0) ?? 0;

/** A formula written as one group, `{u=1+x+…}`, without its braces: KaTeX breaks a line at a formula's own + and =,
 *  never inside a group, so a book that writes every formula so pushed the page wider than the iPhone.
 *  Its number (`\tag`) and its numbered lines (`align*`) KaTeX draws only on a line of their own: in one of text, an
 *  exercise's quote, the whole formula was red code. */
export function ungrouped(tex: string): string {
  const t = tex.trim()
    .replace(/\\tag(\*?)\s*\{((?:[^{}]|\{[^{}]*\})*)\}/g, (_, star: string, n: string) => `\\qquad\\text{${star ? n : `(${n})`}}`)
    .replace(/\\(begin|end)\{(align|gather)\*?\}/g, "\\$1{$2ed}");
  if (!t.startsWith("{")) return t;
  let depth = 0;
  for (const m of t.matchAll(/\\[\s\S]|[{}]/g)) {
    if (m[0] === "{") depth++;
    else if (m[0] === "}" && !--depth) return m.index === t.length - 1 ? ungrouped(t.slice(1, -1)) : t;
  }
  return t;
}
/** The punctuation that touches a formula's end: it stays on the formula's line (`.math-end`). */
export const TOUCHING = /^[\p{Pe}\p{Pf}\p{Po}]+/u;
/** And what opens right before it, a bracket or a quote. */
export const OPENING = /[\p{Ps}\p{Pi}"']+$/u;
/** A piece shorter than this many characters is narrower than any column. */
const LONG = 16;

/** KaTeX's drawing, laid out to be read in a line of text. */
const drawMath = rehypeKatex({ output: "htmlAndMathml" }) as unknown as (tree: Hast, file: unknown) => void;
export const rehypeMath = () => (tree: Hast, file: unknown) => {
  const each = (n: Hast, f: (n: Hast) => void) => (f(n), n.children?.forEach((c) => each(c, f)));
  each(tree, (n) => { if (has(n, "math-inline") && n.children?.[0]?.value) n.children[0].value = ungrouped(n.children[0].value); });
  drawMath(tree, file);
  const settle = (n: Hast) => {
    // A piece KaTeX can't break (a long fraction, a root) scrolls on its own when it is wider than the column.
    if (has(n, "katex-html")) n.children = n.children!.map((c) => (has(c, "katex-base") && lettersOf(c) >= LONG ? box("math-fit", [c]) : c));
    else n.children?.forEach((c) => !has(c, "katex-display") && settle(c));
    for (let i = 0; i < (n.children?.length ?? 0); i++) {
      const [before, math, after] = [n.children![i - 1], n.children![i]!, n.children![i + 1]];
      if (!has(math, "katex") && math.tagName !== "img") continue; // some publishers send a small formula as a picture
      const open = (before?.type === "text" && OPENING.exec(before.value!)?.[0]) || "";
      const end = (after?.type === "text" && TOUCHING.exec(after.value!)?.[0]) || "";
      if (!open && !end) continue;
      if (open) before!.value = before!.value!.slice(0, -open.length);
      if (end) after!.value = after!.value!.slice(end.length);
      const text = (value: string): Hast[] => (value ? [{ type: "text", value }] : []);
      n.children![i] = box("math-end", [...text(open), math, ...text(end)]);
    }
  };
  settle(tree);
};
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

/** A formula in words, or its TeX where KaTeX has no words for it. */
const sayTex = (tex: string) => {
  try {
    return renderA11yString(ungrouped(tex));
  } catch {
    return tex.trim();
  }
};
const markdown = unified().use(remarkParse).use(remarkPlugins as PluggableList);
const say = (n: MdNode & { alt?: string }): string =>
  n.type === "math" || n.type === "inlineMath" ? sayTex(n.value ?? "")
  : n.type === "image" ? n.alt ?? ""
  : n.type === "break" ? " "
  : n.children ? n.children.map(say).join(n.children.some((c) => BLOCKS.has(c.type)) ? " " : "")
  : n.value ?? "";
const BLOCKS = new Set(["paragraph", "heading", "list", "listItem", "blockquote", "code", "math", "table", "tableRow", "tableCell", "thematicBreak"]);

/** An exercise's words for VoiceOver, where they are said and not drawn (a label, an announcement): what
 *  `ExerciseText` shows, its formulas in words and its blank as "blank". */
export const spoken = (text: string): string => say(markdown.parse(aiMath(text.replace(/_{4,}/g, "blank"))) as MdNode).replace(/\s+/g, " ").trim();
/** The same for a highlight's passage. */
export const spokenPassage = (md: string): string => passageText(md, true).replace(FORMULA, (_, tex: string) => sayTex(tex));
