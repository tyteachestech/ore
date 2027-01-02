// MathML (an EPUB's or a page's formulas) as TeX, for the reader's `$$…$$` (deep import pass, 2026-11-27).
// The book's own TeX annotation is taken where it gives one; else the presentation markup is converted.
// Anything this can't read returns null, and the formula comes in as its text, as before.

import katex from "katex";

const SYMBOL: Record<string, string> = {
  "∑": "\\sum", "∏": "\\prod", "∫": "\\int", "∮": "\\oint", "≤": "\\le", "≥": "\\ge", "≠": "\\ne", "≈": "\\approx", "≡": "\\equiv",
  "±": "\\pm", "∓": "\\mp", "×": "\\times", "÷": "\\div", "·": "\\cdot", "⋅": "\\cdot", "∞": "\\infty", "→": "\\to", "←": "\\leftarrow",
  "⇒": "\\Rightarrow", "⇔": "\\Leftrightarrow", "↔": "\\leftrightarrow", "∈": "\\in", "∉": "\\notin", "⊂": "\\subset", "⊆": "\\subseteq",
  "∪": "\\cup", "∩": "\\cap", "∅": "\\emptyset", "∀": "\\forall", "∃": "\\exists", "¬": "\\neg", "∧": "\\land", "∨": "\\lor", "∂": "\\partial",
  "∇": "\\nabla", "√": "\\surd", "∝": "\\propto", "∼": "\\sim", "≅": "\\cong", "⊥": "\\perp", "∥": "\\parallel", "∠": "\\angle", "°": "^\\circ",
  "…": "\\ldots", "⋯": "\\cdots", "′": "'", "″": "''", "−": "-", "⁡": "", "⁢": "", "⁣": ",", "⁤": "+", "\u200b": "",
  α: "\\alpha", β: "\\beta", γ: "\\gamma", δ: "\\delta", ε: "\\epsilon", ϵ: "\\epsilon", ζ: "\\zeta", η: "\\eta", θ: "\\theta", ι: "\\iota", κ: "\\kappa",
  λ: "\\lambda", μ: "\\mu", ν: "\\nu", ξ: "\\xi", π: "\\pi", ρ: "\\rho", σ: "\\sigma", τ: "\\tau", υ: "\\upsilon", φ: "\\phi", ϕ: "\\phi", χ: "\\chi",
  ψ: "\\psi", ω: "\\omega", Γ: "\\Gamma", Δ: "\\Delta", Θ: "\\Theta", Λ: "\\Lambda", Ξ: "\\Xi", Π: "\\Pi", Σ: "\\Sigma", Φ: "\\Phi", Ψ: "\\Psi", Ω: "\\Omega",
};
const ACCENT: Record<string, string> = { "^": "\\hat", "ˆ": "\\hat", "~": "\\tilde", "˜": "\\tilde", "¯": "\\bar", "‾": "\\overline", "→": "\\vec", "˙": "\\dot", "¨": "\\ddot", "⏞": "\\overbrace", "⏟": "\\underbrace", _: "\\underline" };

const name = (e: Element) => (e.localName || e.nodeName).toLowerCase().replace(/^.*:/, "");
const kids = (e: Element) => Array.from(e.children);

/** Equal-height tables laid side by side inside one pair of brackets form a single matrix. */
export function joinMatrixTables(math: Element): void {
  const withoutSpace = (e: Element) => kids(e).filter((child) => name(child) !== "mspace");
  for (const row of [math, ...math.querySelectorAll("mrow, semantics, mfenced")]) {
    const inner = withoutSpace(row).filter((child) => !["annotation", "annotation-xml"].includes(name(child)));
    let brackets: string;
    if (name(row) === "mfenced") {
      brackets = (row.getAttribute("open") ?? "(").trim() + (row.getAttribute("close") ?? ")").trim();
    } else {
      const open = inner.shift();
      const close = inner.pop();
      if (!open || !close || name(open) !== "mo" || name(close) !== "mo") continue;
      brackets = open.textContent!.trim() + close.textContent!.trim();
    }
    if (!["[]", "()", "{}"].includes(brackets)) continue;
    const tables = inner.length === 1 && name(inner[0]!) === "mrow" ? withoutSpace(inner[0]!) : inner;
    if (tables.length < 2 || tables.some((table) => name(table) !== "mtable")) continue;
    const [first, ...rest] = tables.map(kids);
    if (!first?.length || [first, ...rest].some((rows) =>
      rows.length !== first.length || rows.some((tr) => name(tr) !== "mtr"))) continue;
    for (const rows of rest) {
      rows.forEach((tr, i) => first[i]!.append(...kids(tr)));
      rows[0]!.parentElement!.remove();
    }
    tables[0]!.parentElement!.querySelectorAll(":scope > mspace").forEach((space) => space.remove());
  }
}

/** One token's text as TeX: a symbol by name, a letter as itself, TeX's own specials escaped. */
function token(text: string): string {
  return [...text.trim()]
    .map((c) => {
      const s = SYMBOL[c];
      if (s !== undefined) return /^\\[a-zA-Z]+$/.test(s) ? `${s} ` : s;
      if (c === "\\") return "\\backslash ";
      if (c === "~") return "\\sim ";
      if (c === "^") return "\\hat{}";
      return /[{}#$%&_]/.test(c) ? `\\${c}` : c;
    })
    .join("")
    .trimEnd();
}

/** Functions set upright by their own command. As an index KaTeX wants one in braces ("x_{\max}"). */
const NAMED = /^(sin|cos|tan|log|ln|exp|lim|max|min|sup|inf|det|sec|csc|cot|arg|deg|dim|gcd|ker)$/;
// A prime raised is `^{\prime}`: `^'` is no TeX.
const group = (s: string) => (/^[^\s{}']$|^\\[a-zA-Z]+$/.test(s) && !NAMED.test(s.slice(1)) ? s : `{${s.replace(/^'+$/, (p) => "\\prime".repeat(p.length))}}`);

function tex(e: Element): string | null {
  const parts = (list: Element[]) => {
    const out: string[] = [];
    for (const k of list) {
      const t = tex(k);
      if (t === null) return null;
      if (t) out.push(t);
    }
    return out.join(" ").replace(/\s+/g, " ").replace(/ ([_^])/g, "$1");
  };
  const at = (i: number) => {
    const k = kids(e)[i];
    return k ? tex(k) : null;
  };
  switch (name(e)) {
    case "math": case "mrow": case "mstyle": case "mpadded": case "mphantom": case "merror": case "menclose": case "mtd":
      return parts(kids(e));
    case "semantics": {
      const own = kids(e).find((k) => name(k) === "annotation" && /tex/i.test(k.getAttribute("encoding") ?? ""));
      if (own?.textContent?.trim()) return own.textContent.trim();
      const first = kids(e)[0];
      return first ? tex(first) : "";
    }
    case "mspace":
      return isGap(e) ? "\\," : "";
    case "annotation": case "annotation-xml": case "none": case "mprescripts":
      return "";
    case "mi": case "mo": {
      const t = (e.textContent ?? "").trim();
      if (t.length > 1 && /^[A-Za-z]+$/.test(t)) return NAMED.test(t) ? `\\${t}` : `\\mathrm{${t}}`;
      return token(t);
    }
    case "mn":
      return token(e.textContent ?? "");
    case "mtext": case "ms": {
      const t = (e.textContent ?? "").replace(/\s+/g, " ").trim();
      // TeX's own characters escaped, so "50% off" or "$5" can't end the formula early (code review).
      const esc = t.replace(/[\\{}]/g, "").replace(/[#$%&_]/g, "\\$&").replace(/\^/g, "\\textasciicircum{}").replace(/~/g, "\\textasciitilde{}");
      return t ? `\\text{${esc}}` : "";
    }
    case "mfrac": {
      const [a, b] = [at(0), at(1)];
      if (a === null || b === null) return null;
      return e.getAttribute("linethickness") === "0" ? `\\binom{${a}}{${b}}` : `\\frac{${a}}{${b}}`;
    }
    case "msqrt": {
      const a = parts(kids(e));
      return a === null ? null : `\\sqrt{${a}}`;
    }
    case "mroot": {
      const [a, n] = [at(0), at(1)];
      return a === null || n === null ? null : `\\sqrt[${n}]{${a}}`;
    }
    case "msup": case "msub": case "msubsup": {
      const [b, x, y] = [at(0), at(1), name(e) === "msubsup" ? at(2) : ""];
      if (b === null || x === null || y === null) return null;
      const base = group(b);
      if (name(e) === "msup") return `${base}^${group(x)}`;
      if (name(e) === "msub") return `${base}_${group(x)}`;
      return `${base}_${group(x)}^${group(y)}`;
    }
    case "munder": case "mover": case "munderover": {
      const [b, x, y] = [at(0), at(1), name(e) === "munderover" ? at(2) : ""];
      if (b === null || x === null || y === null) return null;
      if (name(e) === "mover" && ACCENT[(kids(e)[1]?.textContent ?? "").trim()]) return `${ACCENT[kids(e)[1]!.textContent!.trim()]}{${b}}`;
      if (name(e) === "munder" && ACCENT[(kids(e)[1]?.textContent ?? "").trim()] === "\\underbrace") return `\\underbrace{${b}}`;
      if (name(e) === "munder" && (kids(e)[1]?.textContent ?? "").trim() === "_") return `\\underline{${b}}`;
      const big = /^\\(sum|prod|int|oint|lim|max|min|sup|inf|bigcup|bigcap)$/.test(b) || /^\\(cup|cap)$/.test(b);
      if (big) return name(e) === "munder" ? `${b}_${group(x)}` : name(e) === "mover" ? `${b}^${group(x)}` : `${b}_${group(x)}^${group(y)}`;
      if (name(e) === "munder") return `\\underset{${x}}{${b}}`;
      if (name(e) === "mover") return `\\overset{${x}}{${b}}`;
      return `\\overset{${y}}{\\underset{${x}}{${b}}}`;
    }
    case "mfenced": {
      const open = e.getAttribute("open") ?? "(";
      const close = e.getAttribute("close") ?? ")";
      const sep = (e.getAttribute("separators") ?? ",").trim()[0] ?? "";
      const inner: string[] = [];
      for (const k of kids(e)) {
        const t = tex(k);
        if (t === null) return null;
        inner.push(t);
      }
      const fence = (c: string) => (c === "{" ? "\\{" : c === "}" ? "\\}" : c || ".");
      return `\\left${fence(open)} ${inner.join(`${sep} `)} \\right${fence(close)}`;
    }
    case "mtable": {
      const rows: string[] = [];
      for (const tr of kids(e)) {
        const cells: string[] = [];
        for (const td of name(tr) === "mtr" || name(tr) === "mlabeledtr" ? kids(tr) : [tr]) {
          const t = tex(td);
          if (t === null) return null;
          cells.push(t);
        }
        rows.push(cells.join(" & "));
      }
      return `\\begin{matrix} ${rows.join(" \\\\ ")} \\end{matrix}`;
    }
    case "mmultiscripts": {
      const base = at(0);
      if (base === null) return null;
      const rest = kids(e).slice(1);
      const split = rest.findIndex((k) => name(k) === "mprescripts");
      const post = split < 0 ? rest : rest.slice(0, split);
      const pre = split < 0 ? [] : rest.slice(split + 1);
      const pairs = (list: Element[]) => {
        let s = "";
        for (let i = 0; i < list.length; i += 2) {
          const [a, b] = [tex(list[i]!), list[i + 1] ? tex(list[i + 1]!) : ""];
          if (a === null || b === null) return null;
          s += `${a ? `_${group(a)}` : ""}${b ? `^${group(b)}` : ""}`;
        }
        return s;
      };
      const [p, q] = [pairs(pre), pairs(post)];
      return p === null || q === null ? null : `${p ? `{}${p}` : ""}${group(base)}${q}`;
    }
    default:
      return null;
  }
}

/** A <math> element as TeX, or null when it holds a part this can't read. */
export function mathmlToTex(math: Element): string | null {
  const t = tex(math);
  return t === null ? null : t.replace(/\s+/g, " ").trim();
}

/** A formula as the converters read one. With its TeX as text in it, one that is the only thing in its line stays. */
export function mathSpan(doc: Document, tex: string, display: boolean): HTMLElement {
  const math = doc.createElement("span");
  math.className = display ? "math math-display" : "math math-inline";
  math.setAttribute("data-latex", tex);
  math.textContent = tex;
  return math;
}

/** Pictures of formulas that carry their TeX (`<img alt="d x" data-tex="\({d x}\)" src="….svg">`, MathJax's SVGs in
 *  Project Gutenberg's books and pages) as the formula, in the shape the converters read as math: the pictures came
 *  in as black glyphs as big as a figure in an EPUB and not at all from a page. */
export function picturedMath(doc: Document): void {
  for (const img of Array.from(doc.querySelectorAll("img[data-tex]"))) {
    const raw = img.getAttribute("data-tex")!.trim();
    const own = raw.match(/^(?:\\\[|\$\$)([\s\S]*?)(?:\\\]|\$\$)$/)?.[1];
    // One line, unless a TeX comment needs its line's end.
    const said = (own ?? raw.match(/^(?:\\\(|\$)([\s\S]*?)(?:\\\)|\$)$/)?.[1] ?? raw).trim();
    const tex = /(?<!\\)%/.test(said) ? said.replace(/\n\s*\n/g, "\n") : said.replace(/\s+/g, " ");
    if (!tex) continue;
    // In a heading, a table or a link it stays in its line.
    const block = own !== undefined && !img.closest("h1, h2, h3, h4, h5, h6, table, a");
    img.replaceWith(mathSpan(doc, tex, block));
  }
}

/** A gap the page sets between two parts of a formula ("12,000 K", "= σT⁴ and L ="). A sign has its own. */
const isGap = (space: Element) => parseFloat(space.getAttribute("width") ?? "") > 0.1 && [space.previousElementSibling, space.nextElementSibling].every((e) => e && name(e) !== "mo");
/** The space between words in a formula, held where the extractor drops a plain one. */
const WORD_GAP = "\u2005";
/** Words in a page's MathML keep the spaces between them, set letter by letter with an empty text between (OpenStax's
 *  "Mean of Frequency Table") or as one sign ("# of STDEVs"): the extractor ran them together. */
export function spacedMath(math: Element): void {
  for (const gap of Array.from(math.querySelectorAll("mspace")).filter(isGap)) gap.replaceWith(Object.assign(math.ownerDocument.createElement("mtext"), { textContent: WORD_GAP }));
  for (const t of math.querySelectorAll("mtext")) if (!t.textContent?.trim() && t.previousElementSibling?.matches("mi") && t.nextElementSibling?.matches("mi")) t.textContent = WORD_GAP;
  for (const mo of Array.from(math.querySelectorAll("mo"))) {
    if (!/\p{L}\s+\p{L}/u.test(mo.textContent ?? "")) continue;
    const words = math.ownerDocument.createElement("mtext");
    words.textContent = mo.textContent!.trim().replace(/\s+/g, WORD_GAP);
    mo.replaceWith(words);
  }
}

/** What LaTeX and MathJax know and the reader's KaTeX doesn't, which it shows as red code: said another way, or left
 *  out where it only spaces, colours or names. */
const DRAWN: [RegExp, string][] = [
  [new RegExp(WORD_GAP, "g"), "\\ "],
  [/\\textrm\{\s*\}/g, "\\,"],
  [/\\(?:mbox|textsc)(?![a-zA-Z])/g, "\\text"],
  [/\\(?:mathbbm|mathds)(?![a-zA-Z])/g, "\\mathbb"],
  [/\\(sgn|sech|csch|Tr)(?![a-zA-Z])/g, "\\operatorname{$1}"],
  [/\\Tiny(?![a-zA-Z])/gi, "\\tiny"],
  [/\\begin\{array\}\[\w?\]/g, "\\begin{array}"],
  [/\\mathchar 59\\relax/g, "{;}"],
  [/\\PageIndex\{([^{}]*)\}/g, "$1"],
  [/\\color\[\w+\]\{[^{}]*\}|\\label\{[^{}]*\}|\\penalty-?\d*|\\(?:ignorespaces|boldmath)(?![a-zA-Z])|\\vskip ?-?[\d.]+[a-z]{2}/g, ""],
  // A macro's argument in TeX (`#1`), a number sign in a page's formula.
  [/(?<!\\|color\{)#(?!\d)/g, "\\#"],
];
const unknown = new Map<string, boolean>();
/** Whether a formula has a command the reader's KaTeX doesn't know, and `DRAWN` doesn't say another way. */
export const unknownTex = (tex: string): boolean =>
  (DRAWN.reduce((t, [from, to]) => t.replace(from, to), tex).replace(/\\\\/g, " ").match(/\\[a-zA-Z]+/g) ?? []).some((command) => {
    if (!unknown.has(command)) {
      try {
        katex.renderToString(command);
        unknown.set(command, false);
      } catch (e) {
        unknown.set(command, /Undefined control sequence/.test(String(e)));
      }
    }
    return unknown.get(command);
  });
/** A text's formulas as the reader's KaTeX can draw them. */
export const drawnMath = (md: string): string =>
  md.replace(/^[\s>]*(`{3,}|~{3,})[^\n]*\n[\s\S]*?\n[\s>]*\1|`[^`\n]+`|\$\$((?:(?!\$\$|\n\s*\n)[\s\S])+)\$\$/gm, (all, _, tex: string | undefined) => {
    if (tex === undefined) return all;
    const said = DRAWN.reduce((t, [from, to]) => t.replace(from, to), tex).replace(/\\unicode(?:\[[^\]]*\])?\{(x[\da-f]+|\d+)\}/gi, (code, n: string) => {
      const point = Number(/^x/i.test(n) ? `0${n}` : n);
      return point > 0 && point <= 0x10ffff ? `\\text{${String.fromCodePoint(point)}}` : code;
    });
    // In a line of text KaTeX refuses align and gather.
    return `$$${tex.startsWith("\n") ? said : said.replace(/\\(begin|end)\{(align|gather)\*?\}/g, "\\$1{$2ed}")}$$`;
  });

/** A PLOS paper's page shows each formula and each table as a picture; the paper's own file has them as math and as tables,
 *  under the same numbers ("10.1371/journal.pone.0120644.e001", "….t001"). */
export function plosParts(html: string, xml: string): string {
  const math = new Map<string, string>();
  for (const m of xml.matchAll(/<(inline|disp)-formula\b[^>]*\bid="([\w.]+)"[^>]*>(?:(?!<\/\1-formula>)[\s\S])*?(<mml:math\b[\s\S]*?<\/mml:math>)/g))
    math.set(m[2]!, m[3]!.replace(/(<\/?)mml:/g, "$1").replace(/^<math\b[^>]*>/, m[1] === "disp" ? '<math display="block">' : "<math>"));
  const asHtml = (s: string) => s
    .replace(/<(inline|disp)-formula\b[^>]*>(?:(?!<\/\1-formula>)[\s\S])*?(<mml:math\b[\s\S]*?<\/mml:math>)[\s\S]*?<\/\1-formula>/g, (_, _kind, m: string) => m.replace(/(<\/?)mml:/g, "$1"))
    .replace(/<(t[hd])\b([^>]*)\/>/g, "<$1$2></$1>").replace(/<(\/?)italic>/g, "<$1em>").replace(/<(\/?)bold>/g, "<$1strong>").replace(/<break\s*\/>/g, "<br>")
    .replace(/<\/?(?:xref|ext-link|named-content|styled-content|sc|label|title)\b[^>]*>/g, "")
    // A table's own marks are explained under it, not notes of the paper.
    .replace(/<sup>([†‡§¶*#]+)<\/sup>/g, "$1");
  const tables = new Map<string, string>();
  for (const m of xml.matchAll(/<table-wrap\b[^>]*\bid="([\w.]+)"[^>]*>([\s\S]*?)<\/table-wrap>/g)) {
    const table = [...m[2]!.matchAll(/<table\b[\s\S]*?<\/table>/g)].map((t) => t[0]).join("");
    const notes = [.../<table-wrap-foot>([\s\S]*?)<\/table-wrap-foot>/.exec(m[2]!)?.[1]?.matchAll(/<p\b[^>]*>[\s\S]*?<\/p>/g) ?? []].map((p) => p[0]).join("");
    if (table) tables.set(m[1]!, asHtml(table + notes));
  }
  return html
    .replace(/<img\b[^>]*\bid=10\.1371\/([\w.]+\.e\d+)"[^>]*>/g, (img, id: string) => math.get(id.replace(/^journal\./, "")) ?? img)
    .replace(/<div class="img-box">(?:(?!<\/div>)[\s\S])*?\bid=10\.1371\/([\w.]+\.t\d+)"(?:(?!<\/div>)[\s\S])*<div class="expand"><\/div>\s*<\/div>/g, (box, id: string) => tables.get(id.replace(/^journal\./, "")) ?? box);
}
