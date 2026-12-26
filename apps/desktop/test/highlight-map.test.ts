import { describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { readdirSync, readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ReactMarkdown from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";

// A highlight maps a rendered selection to the Markdown source and back (text.ts). Both skeletons
// must agree on what renders as text, or a selection can't be saved and a saved highlight never
// paints (reader stress test, 2026-11-08: code with `# comments`, math, Wikipedia links, entities).
const w = new Window();
for (const k of ["document", "NodeFilter", "Node", "Range"] as const) (globalThis as Record<string, unknown>)[k] = (w as unknown as Record<string, unknown>)[k];
const textMod = await import("../src/text");
const { chunks, footnotes, indexText, plainSkeleton, rangeFor, sourceHint, sourceQuote, sourceSkeleton } = textMod;

/** The body as the reader renders it (Reader.tsx `Chunk`). */
const render = (md: string) => {
  const root = document.createElement("article");
  root.innerHTML = renderToStaticMarkup(
    createElement(
      ReactMarkdown,
      { remarkPlugins: [remarkGfm, [remarkMath, { singleDollarTextMath: false }]], rehypePlugins: [[rehypeKatex, { output: "htmlAndMathml", throwOnError: false }]], skipHtml: true },
      footnotes(md),
    ),
  );
  document.body.appendChild(root);
  return root as unknown as HTMLElement;
};

/** A DOM range from the start of `from` to the end of `to` in the rendered text (a drag). */
function drag(root: HTMLElement, from: string, to: string, nth = 0): Range {
  const idx = indexText(root);
  const skel = plainSkeleton;
  let a = -1;
  for (let i = 0; i <= nth; i++) a = idx.chars.indexOf(skel(from), a + 1);
  const b = idx.chars.indexOf(skel(to), a) + skel(to).length - 1;
  const r = document.createRange();
  r.setStart(idx.nodes[idx.node[a]!]!, idx.off[a]!);
  r.setEnd(idx.nodes[idx.node[b]!]!, idx.off[b]! + 1);
  return r;
}

const CODE = [
  "Sum the items.",
  "",
  "```python",
  "total = 0",
  "# add each item",
  "for x in items:",
  "    total += x",
  "```",
  "",
  "```java",
  "List<String> names = new ArrayList<>();",
  "```",
  "",
  "```yaml",
  "steps:",
  "  - run: build",
  "  > not a quote",
  "  1. not a list",
  "```",
  "",
  "```sh",
  "echo $$",
  "grep '\\.md$' \\(a\\) [x](y)",
  "```",
  "",
  "Generic types like `Map<Key>` and `# not a heading` and `$$x$$` show up inline.",
  "",
  "```",
  ">>> d = Dog('Fido')",
  ">>> e = Dog('Buddy')",
  "```",
  "",
  "Then the price is $$5$$ after all.",
  "",
].join("\n");

const WIKI =
  "arbitrary number of study stages.\n\n" +
  '- [Neural-network-based](https://en.wikipedia.org/wiki/Neural_network_\\(machine_learning\\) "Neural network (machine learning)")[^21] algorithms\n' +
  "- [Memory](https://en.wikipedia.org/wiki/Memory_(psychology)) research and <https://example.com/a>\n\n" +
  "The SM family of algorithms.\n\n" +
  "[^21]: A note.\n";

const ENTITIES = "Tom &amp; Jerry is an HTML&nbsp;entity &#x27;test&#39; &copy; here, not &bogus; though.\n\nwith a reference [ref link][r1] in it and [collapsed][] and [Shortcut] too, not [undefined][nope].\n\n[r1]: https://example.com/r1\n[collapsed]: https://example.com/c \"A title\"\n[shortcut]: <https://example.com/s>\n";

const MATH = "Inline math $$a+b$$ sits within this sentence too.\n\n$$\nE = mc^2\n$$\n\nAfter the display.\n";

describe("source and rendered skeletons agree", () => {
  // A heading that starts with a number ("# 1. The Roots"): its "1." shows, so the skeleton keeps it (F919).
  for (const [name, md] of [["code", CODE], ["wikipedia links", WIKI], ["entities and reference links", ENTITIES], ["math", MATH], ["numbered heading", "# 1. The Roots of AI\n\n- 2. a list item\n\n> # 3. quoted heading\n"]] as const) {
    test(name, () => {
      expect(sourceSkeleton(md).chars).toBe(indexText(render(md)).chars);
    });
  }
});

test("two backslashes before a link or an entity are one the page shows, and escape neither", () => {
  const md = String.raw`See \\[guide][secret] today, \[not][secret], \\\[nor][secret], \\\\[two][secret]; C:\\&amp; and \&amp; or \\\&amp;.` + "\n\n[secret]: https://example.com\n";
  const idx = indexText(render(md));
  expect(sourceSkeleton(md).chars).toBe(idx.chars);
  const at = (exact: string) => rangeFor(idx, sourceSkeleton(md), md, { exact, prefix: "", suffix: "", start: md.indexOf(exact) })?.toString();
  expect(at("[guide][secret] today")).toBe("guide today");
  expect(textMod.passageText(String.raw`See \\[guide][secret] and \\*care*, \\\*not\\\*.`)).toBe(String.raw`See \guide and \care, \*not\*.`);
  const from = performance.now();
  for (const run of ["\\".repeat(60_000), "\\\\[a".repeat(30_000), "\\[a".repeat(30_000), "\\\\&a".repeat(30_000)]) sourceSkeleton(run);
  expect(performance.now() - from).toBeLessThan(1000);
});

describe("a highlight in code paints after a reload (reader-01)", () => {
  test("its passage is found in the rendered code", () => {
    const root = render(CODE);
    const src = sourceSkeleton(CODE);
    const idx = indexText(root);
    for (const exact of ["total = 0\n# add each item\nfor x in items:\n    total += x", "List<String> names", "- run: build\n  > not a quote", "echo $$\ngrep '\\.md$' \\(a\\) [x](y)", "`Map<Key>` and `# not a heading`", ">>> e = Dog('Buddy')"]) {
      const start = CODE.indexOf(exact);
      const r = rangeFor(idx, src, CODE, { exact, prefix: CODE.slice(start - 32, start), suffix: CODE.slice(start + exact.length, start + exact.length + 32), start });
      expect(r?.toString().replace(/\s+/g, "")).toBe(exact.replace(/[\s`]+/g, ""));
    }
  });
});

describe("a selection maps back to its source (reader-03, -04, -07)", () => {
  const cases: [string, string, string, string, string][] = [
    ["math inline", MATH, "Inline math", "too.", "Inline math $$a+b$$ sits within this sentence too."],
    ["math display", MATH, "too.", "After", "too.\n\n$$\nE = mc^2\n$$\n\nAfter"],
    ["wikipedia link with parens and title", WIKI, "arbitrary number", "The SM family", WIKI.slice(0, WIKI.indexOf("The SM family") + 13)],
    ["entity", ENTITIES, "Tom", "Jerry", "Tom &amp; Jerry"],
    ["reference link", ENTITIES, "with a reference", "in it", "with a reference [ref link][r1] in it"],
    ["code", CODE, "total = 0", "total += x", "total = 0\n# add each item\nfor x in items:\n    total += x"],
  ];
  for (const [name, md, from, to, exact] of cases) {
    test(name, () => {
      const root = render(md);
      const q = sourceQuote(sourceSkeleton(md), md, indexText(root), drag(root, from, to));
      expect(q).toEqual({ exact, start: md.indexOf(exact) });
    });
  }
});

test("a selection on repeated code saves where he selected (reader-02)", () => {
  const block = "```\n>>> d = Dog('Fido')\n>>> e = Dog('Buddy')\n```\n";
  const md = ["One.", block, "Two.", block, "Three.", block].join("\n");
  const root = render(md);
  const q = sourceQuote(sourceSkeleton(md), md, indexText(root), drag(root, ">>> d", "Buddy')", 2));
  const third = md.lastIndexOf(">>> d");
  expect(q?.start).toBe(third);
});

test("a selection that can't be quoted still says where it is (reader-02)", () => {
  const md = "Alpha beta.\n\nGamma delta.\n\nAlpha beta.\n";
  const root = render(md);
  const r = drag(root, "Alpha", "beta.", 1);
  const at = sourceHint(sourceSkeleton(md), indexText(root), r);
  expect(Math.abs(at - md.lastIndexOf("Alpha"))).toBeLessThan(Math.abs(at - md.indexOf("Alpha")));
});

// Every golden import (packages/core/test/golden): what the reader shows and what the source skeleton
// keeps are the same text, so any passage in them can be highlighted and painted again.
describe("golden imports: source and rendered skeletons agree", () => {
  const dir = `${import.meta.dir}/../../../packages/core/test/golden/`;
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".md"))) {
    test(f, () => {
      const body = readFileSync(dir + f, "utf8").replace(/^---\n[\s\S]*?\n---\n/, "");
      const root = document.createElement("article");
      for (const c of chunks(body)) root.appendChild(render(c));
      const a = sourceSkeleton(body).chars;
      const b = indexText(root as unknown as HTMLElement).chars;
      let i = 0;
      while (i < a.length && a[i] === b[i]) i++;
      expect(a.slice(Math.max(0, i - 20), i + 60)).toBe(b.slice(Math.max(0, i - 20), i + 60));
    });
  }
});

// Collected lists a highlight by its passage, which is Markdown source (reader-10): it reads as the page shows it.
test("a passage reads as the page shows it, not as its Markdown", async () => {
  const { passageText, passagesIn } = await import("../src/text");
  expect(passageText("and a [link to the")).toBe("and a link to the");
  expect(passageText("Generic types like `Map<Key>` show up in")).toBe("Generic types like Map<Key> show up in");
  const body = "Use `x*y` with **care**.\n\n```\nList<String> names\n```";
  const start = body.indexOf("x*y");
  expect(passagesIn(body)(body.slice(start, body.indexOf(" names")), start)).toBe("x*y with care. List<String>");
  const mixed = "**both** and `**both**`";
  const read = passagesIn(mixed);
  expect(read("**both**", 0)).toBe("both");
  expect(read("**both**", mixed.lastIndexOf("**"))).toBe("both"); // no longer at that offset
  expect(read("**both**", mixed.lastIndexOf("**both**"))).toBe("**both**");
  expect(passageText("Literal hash: \\# not a heading.")).toBe("Literal hash: # not a heading.");
  expect(passageText("words**, _italic")).toBe("words, italic");
  expect(passageText('see [the docs](https://x.y/a_(b) "T") and [1], ~~gone~~')).toBe("see the docs and [1], gone");
  expect(passageText("scope_test and 5 * 3, Tom &amp; Jerry")).toBe("scope_test and 5 * 3, Tom & Jerry");
  expect(passageText("- one\n- two `a*b_c`")).toBe("one two a*b_c");
  // Cut from the body, a passage has no definitions: a reference link still shows its text alone, and a
  // footnote mark (a raised number on the page) has no place on one plain line.
  expect(passageText("the [memory][1] of it[^3] and [this][] goes")).toBe("the memory of it and this goes");
  expect(passageText("[^3]: A note.")).toBe("3 A note.");
  // One saved before an edge kept out of the marks (month rehearsal, food M5) ends inside one.
  const cut = (body: string, exact: string) => passagesIn(body)(exact, body.indexOf(exact));
  expect(cut("For newborns.[^55] Zinc helps.", "For newborns.[^5")).toBe("For newborns.");
  expect(cut("In bone marrow.[^17][^18] Zinc helps.", "bone marrow.[^17][^18")).toBe("bone marrow.");
  // What only looks like one stays.
  expect(cut("Start the class with \\[^0-9 and close it.", "the class with \\[^0-9")).toBe("the class with [^0-9");
  expect(cut("Start it with [^0-9 and close it.", "it with [^0-9")).toContain("^0-9");
  expect(passageText("`a[b][c]` and `x[^1]`")).toBe("a[b][c] and x[^1]");
});

// A character reference widens a quote to all of itself, but only where the page shows it as one
// character: in code, or escaped, "&amp;" is five characters, and a quote ending on its "&" stays there.
describe("a quote ending on an & takes the reference only where it is one (review of reader-07)", () => {
  const cases: [string, string, string, string, string][] = [
    ["entity", "Tom &amp; Jerry.\n", "Tom", "&", "Tom &amp;"],
    ["in code", "Code `a &amp; b` here.\n", "a", "&", "a &"],
    ["escaped", "Text \\&amp; here.\n", "Text", "&", "Text \\&"],
  ];
  for (const [name, md, from, to, exact] of cases) {
    test(name, () => {
      const root = render(md);
      const q = sourceQuote(sourceSkeleton(md), md, indexText(root), drag(root, from, to));
      expect(q?.exact).toBe(exact);
    });
  }
});

/** A DOM range over `phrase` where it sits in one rendered text node (the nth such node), as a drag over it. */
function over(root: HTMLElement, phrase: string, nth = 0, within = (_: Text) => true): Range {
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode() as Text | null; n; n = walk.nextNode() as Text | null) {
    const i = n.data.indexOf(phrase);
    if (i < 0 || !within(n) || nth-- > 0) continue;
    const r = document.createRange();
    r.setStart(n, i);
    r.setEnd(n, i + phrase.length);
    return r;
  }
  throw new Error(`“${phrase}” is not in the page`);
}

// The highlights sweep (2026-11-15, codex-sweep-7): its math.md, formulas and code between plain prose.
const LAB = [
  "# Equation and symbol boundaries",
  "",
  "Before $$E = mc^2$$ after this equation.",
  "",
  "Preceding display paragraph.",
  "",
  "$$",
  "\\frac{a+b}{c} = x^2",
  "$$",
  "",
  "Following display paragraph.",
  "",
  "The variables x and E appear in this plain sentence too.",
  "",
  "Use `items[0]` for the first value.",
  "",
  "```js",
  "const values = [1, 2, 3];",
  "const _private_ = values[0];",
  "const flags = left | right;",
  "```",
  "",
].join("\n");

/** Saves a selection as Reader does, and paints the saved quote again as a reload does. */
function saveAndPaint(md: string, root: HTMLElement, sel: Range) {
  const src = sourceSkeleton(md);
  const q = sourceQuote(src, md, indexText(root), sel);
  if (!q) return { q, painted: null };
  const r = rangeFor(indexText(root), src, md, { exact: q.exact, prefix: "", suffix: "", start: q.start });
  return { q, painted: r };
}

// F352: a formula is drawn by KaTeX, so the reader's text index left it out. A selection inside
// one saved the nearest same letter of the prose ("E" in the title), and one starting in it dropped the formula.
describe("a selection on a formula saves that formula and paints it again (F352)", () => {
  const inMath = (n: Text) => !!n.parentElement?.closest(".katex-html");
  const cases: [string, (root: HTMLElement) => Range, string][] = [
    ["a letter inside an inline formula", (root) => over(root, "E", 0, inMath), "$$E = mc^2$$"],
    ["a letter inside a display formula", (root) => over(root, "x", 0, inMath), "$$\n\\frac{a+b}{c} = x^2\n$$"],
    [
      "from inside a formula into the prose after it",
      (root) => {
        const r = over(root, "c", 0, inMath);
        r.setEnd(over(root, "after this equation.").endContainer, over(root, "after this equation.").endOffset);
        return r;
      },
      "$$E = mc^2$$ after this equation.",
    ],
    [
      "from the prose before a formula into it",
      (root) => {
        const r = over(root, "Before");
        const e = over(root, "E", 0, inMath);
        r.setEnd(e.endContainer, e.endOffset);
        return r;
      },
      "Before $$E = mc^2$$",
    ],
  ];
  for (const [name, sel, exact] of cases) {
    test(name, () => {
      const root = render(LAB);
      const { q, painted } = saveAndPaint(LAB, root, sel(root));
      expect(q).toEqual({ exact, start: LAB.indexOf(exact) });
      const formula = [...root.querySelectorAll(".katex")].find((k) => exact.includes(k.querySelector("annotation")?.textContent?.trim() ?? "\0"))!;
      expect(painted && painted.intersectsNode(formula)).toBe(true);
      expect(painted?.toString()).not.toContain("plain sentence");
    });
  }
  test("in Collected, a formula's passage reads as its TeX", () => {
    expect(textMod.passageText("$$E = mc^2$$ after this equation.")).toBe("E = mc^2 after this equation.");
  });
  test("a quote saved inside a formula's TeX paints that formula", () => {
    const root = render(LAB);
    const start = LAB.indexOf("x^2");
    const r = rangeFor(indexText(root), sourceSkeleton(LAB), LAB, { exact: "x", prefix: "", suffix: "", start });
    expect(r?.intersectsNode(root.querySelectorAll(".katex")[1]!)).toBe(true);
  });
});

// F353: in code every character is literal, but the skeletons dropped `*_\`[]|~` there as in prose:
// `items[0]` was saved as "items[0", and a quote of only "|" or "_" could never be painted.
describe("code keeps its brackets, underscores and pipes in a highlight (F353)", () => {
  for (const [phrase, nth] of [["items[0]", 0], ["[1, 2, 3]", 0], ["_private_", 0], ["|", 0], ["_", 0], ["values[0]", 0]] as const) {
    test(phrase, () => {
      const root = render(LAB);
      const inCode = (n: Text) => !!n.parentElement?.closest("code");
      const { q, painted } = saveAndPaint(LAB, root, over(root, phrase, nth, inCode));
      const fence = LAB.indexOf("```js");
      const at = phrase === "items[0]" ? LAB.indexOf(phrase) : LAB.indexOf(phrase, fence);
      expect(q).toEqual({ exact: phrase, start: at });
      expect(painted?.toString()).toBe(phrase);
    });
  }
});

// F354: where highlights overlap, the one opened is the innermost under the click or the
// selection, never the first in the reader's list: Undo puts a restored inner highlight last, behind its outer one.
describe("the innermost of overlapping highlights opens, in any order (F354)", () => {
  const { hitTest, holderOf } = textMod;
  const setup = () => {
    const root = render("Alpha bravo charlie delta echo foxtrot golf hotel india juliet kilo lima mike november.\n");
    const ranges = new Map<string, Range>([
      ["outer", over(root, "Alpha bravo charlie delta echo foxtrot golf hotel india juliet")],
      ["second", over(root, "golf hotel")],
      ["inner", over(root, "bravo charlie")],
    ]);
    return { root, ranges };
  };
  test("a click on its words", () => {
    const { root, ranges } = setup();
    const at = over(root, "bravo");
    const doc = document as unknown as { caretRangeFromPoint: (x: number, y: number) => Range };
    const proto = (w as unknown as { Range: { prototype: { getClientRects: () => unknown } } }).Range.prototype;
    const was = [doc.caretRangeFromPoint, proto.getClientRects] as const;
    doc.caretRangeFromPoint = () => {
      const c = document.createRange();
      c.setStart(at.startContainer, at.startOffset + 2);
      return c;
    };
    proto.getClientRects = () => [{ left: 0, right: 1000, top: 0, bottom: 1000 }];
    try {
      expect(hitTest(ranges, 10, 10)).toBe("inner");
    } finally {
      [doc.caretRangeFromPoint, proto.getClientRects] = was;
    }
  });
  test("a selection of its words", () => {
    const { root, ranges } = setup();
    expect(holderOf(ranges, over(root, "bravo charlie"))?.[0]).toBe("inner");
    expect(holderOf(ranges, over(root, "delta echo"))?.[0]).toBe("outer");
  });
});

// Review of #442 (F358): the page keeps `*_[]|~` in any <code>, but the source's code map knew
// only fences and backtick spans, so an indented code block read "consta=items0;" in the source and
// "consta=items[0];" on the page, and nothing in it could be highlighted.
describe("indented code keeps its symbols too, as CommonMark reads it (F358)", () => {
  const INDENTED = [
    "Some prose with a [link](https://example.com) and *emphasis*.",
    "",
    "    const a = items[0];",
    "    const b = a_b | c;",
    "",
    "- a list item",
    "",
    "    its continuation, not code: [not](a) *code*",
    "",
    "A paragraph",
    "    whose lazy line is not code: *x*",
    "",
    "\tconst t = tab[1];",
    "",
  ].join("\n");
  test("the skeletons agree", () => {
    expect(sourceSkeleton(INDENTED).chars).toBe(indexText(render(INDENTED)).chars);
  });
  test("a selection in it saves and paints with its brackets", () => {
    const root = render(INDENTED);
    const { q, painted } = saveAndPaint(INDENTED, root, over(root, "items[0]"));
    expect(q).toEqual({ exact: "items[0]", start: INDENTED.indexOf("items[0]") });
    expect(painted?.toString()).toBe("items[0]");
  });
});

// Review of #442 (F359): a quote no longer at its offset (text added above it) was read as prose,
// its brackets dropped, so a highlight in code never painted again once the text before it changed.
test("a code highlight paints again after the text before it changes (F359)", () => {
  const md = LAB;
  const fence = md.indexOf("```js");
  const at = md.indexOf("values[0]", fence);
  const moved = `A new opening paragraph.\n\n${md}`;
  const root = render(moved);
  const r = rangeFor(indexText(root), sourceSkeleton(moved), moved, { exact: "values[0]", prefix: md.slice(at - 12, at), suffix: md.slice(at + 9, at + 21), start: at });
  expect(r?.toString()).toBe("values[0]");
});
