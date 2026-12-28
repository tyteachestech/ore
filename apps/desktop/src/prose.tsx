import { createElement, type ReactNode } from "react";

// A long book often has hundreds of slices with just paragraphs and ATX headings. Avoid the
// Markdown syntax tree only for this narrow grammar. Preserve its inter-block newlines for
// selection and anchoring. Anything ambiguous goes through the usual parser, never raw HTML.
export function prose(md: string): ReactNode[] | null {
  if (/[\u0000\r\t&<>@*_~`$\[\]\\|]|--|www\.|:\/\//i.test(md)) return null;
  const out: ReactNode[] = [];
  let end = md.length;
  while (end && md[end - 1] === "\n") end--;
  for (const line of md.slice(0, end).split("\n\n")) {
    if (!line || line.includes("\n") || /^\s|\s$|^[-+>]|^\d+[.)](?: |$)/.test(line)) return null;
    const heading = line.startsWith("#") ? /^(#{1,6}) (\S.*)$/.exec(line) : null;
    if (line.includes("#") && (!heading || heading[2]!.includes("#"))) return null;
    if (out.length) out.push("\n");
    out.push(createElement(heading ? "h" + heading[1]!.length : "p", { key: out.length, dir: dirOf(line) }, heading?.[2] ?? line));
  }
  return out;
}

const RTL = "[\\p{sc=Arabic}\\p{sc=Hebrew}\\p{sc=Syriac}\\p{sc=Thaana}\\p{sc=Nko}]";
const opensRtl = new RegExp(`^[^\\p{L}]*${RTL}`, "u");
const rtl = new RegExp(RTL, "gu");
/** Each block takes its direction from its own first letter (`dir="auto"`), as a browser does with a page that
 *  says its own: Arabic and Hebrew read right to left, list numbers on the right, beside English ones (Codex sweep 4).
 *  A line that opens with an Arabic word but is mostly English ("الشمس - the sun, a solar letter"), or stands in a list
 *  that is (`list`), runs left to right as the English does. */
const dirOf = (text: string, list?: string): "auto" | "ltr" => {
  if (!opensRtl.test(text)) return "auto";
  const share = (t: string) => t.match(rtl)!.length / t.match(/\p{L}/gu)!.length;
  return share(text) <= 0.5 || (list && share(text) < 1 && share(list) <= 0.5) ? "ltr" : "auto";
};
const AUTO_DIR = new Set(["p", "li", "h1", "h2", "h3", "h4", "h5", "h6", "td", "th"]);
type HastNode = { type: string; tagName?: string; value?: string; properties?: Record<string, unknown>; children?: HastNode[] };
export const textOf = (n: HastNode): string => n.value ?? n.children?.map(textOf).join("") ?? "";
/** A cell that holds one number, "(3.09E-04)" or "2020-2025": kept on one line, or it breaks at its minus sign. */
const NUMBER = /^[([<>≤≥~±+−-]*\d\S{0,15}$/;
/** Where "--" is not a dash: code, and math (KaTeX draws in spans). */
const NO_DASH = new Set(["code", "span"]);
export const rehypeAutoDir = () => (tree: HastNode) => {
  const walk = (n: HastNode, list?: string) => {
    if (n.type === "element" && AUTO_DIR.has(n.tagName!)) n.properties = { ...n.properties, dir: dirOf(textOf(n), list), ...(n.tagName === "td" && NUMBER.test(textOf(n).trim()) && { className: "number" }) };
    // A list's or quote's own `auto` would skip its items (each has its own), so it is set from its first letter.
    else if (n.type === "element" && (n.tagName === "ol" || n.tagName === "ul" || n.tagName === "blockquote")) {
      list = textOf(n);
      n.properties = { ...n.properties, dir: opensRtl.test(list) && dirOf(list) === "auto" ? "rtl" : "ltr" };
    }
    // A dash typed as "--" (every MIT and TED transcript) or an arrow as "->" stays whole: a line that starts with its
    // second "-" reads as a bullet, and one with its ">" as a quote.
    if (n.children && !NO_DASH.has(n.tagName!)) n.children = n.children.flatMap((c) => (c.type !== "text" || !/-[->]/.test(c.value!) ? [c] : c.value!.split(/(-+>|--+)/).filter(Boolean).map((value): HastNode =>
      /^(--|---|-+>)$/.test(value) ? { type: "element", tagName: "span", properties: { className: "dash" }, children: [{ type: "text", value }] } : { type: "text", value })));
    n.children?.forEach((c) => walk(c, list));
  };
  walk(tree);
};
