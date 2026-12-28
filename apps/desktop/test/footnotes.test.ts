import { expect, test } from "bun:test";
import { Window } from "happy-dom";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { passageText } from "../../../packages/core/src/text-map";

// Footnotes in a body that renders in slices (D96, Wait But Why): each slice is its own parse, so GFM
// footnotes showed "[^7]" and dropped the notes. `footnotes` makes them links that keep their text.
const w = new Window();
for (const k of ["document", "NodeFilter"] as const) (globalThis as Record<string, unknown>)[k] = (w as unknown as Record<string, unknown>)[k];
const { chunks, footnotes, indexText, sourceSkeleton, shownLength } = await import("../src/text");

const md = [
  "No one calls it AI anymore.”[^7] Because of this, and a second note.[^n2]",
  "",
  "```",
  "a[^1] in code stays",
  "```",
  "",
  "[^7]: Vardi, *Artificial Intelligence*, 5.",
  "",
  "    A second paragraph of the note.",
  "",
  "[^n2]: Okay so there are two kinds of notes.",
  "",
].join("\n");

const render = (src: string) => {
  const a = ({ href, children }: { href?: string; children?: ReactNode }) =>
    createElement("a", { href }, typeof children === "string" && children.startsWith("^") ? [createElement("span", { key: 0 }, "^"), children.slice(1)] : children);
  const root = document.createElement("article");
  root.innerHTML = renderToStaticMarkup(createElement(ReactMarkdown, { remarkPlugins: [remarkGfm], components: { a }, skipHtml: true }, src));
  return root;
};

test("footnote markers link to their notes and back, in any slice", () => {
  const out = footnotes(md);
  expect(out).toContain("anymore.”[^7](#fn-7) Because");
  expect(out).toContain("note.[^n2](#fn-n2)");
  expect(out).toContain("[^7](#fnref-7) Vardi"); // its number, not "7:"
  expect(out).toContain("\nA second paragraph of the note.");
  expect(out).toContain("a[^1] in code stays");
  // The marker and its note in different slices still render, as links.
  const slices = chunks(out, 40);
  expect(slices.length).toBeGreaterThan(1);
  const html = slices.map((c) => render(c).innerHTML).join("");
  expect(html).toContain('href="#fn-7"');
  expect(html).toContain('href="#fnref-n2"');
  expect(html).toContain("Okay so there are two kinds of notes.");
  expect(html.replace("a[^1] in code", "")).not.toContain("[^");
});

// Python's tutorial: "they share the same namespace!" and its note's mark both went, drawn as a missing picture.
test("a footnote's mark right after an exclamation mark shows, and so does the exclamation mark", () => {
  const html = renderToStaticMarkup(createElement(ReactMarkdown, { remarkPlugins: [remarkGfm] }, footnotes("The same namespace![^1] And one escaped\\![^1]\n\n[^1]: Except for one thing![^2]")));
  expect(html).not.toContain("<img");
  expect(html).toContain('namespace!<a href="#fn-1">^1</a> And one escaped!<a href="#fn-1">^1</a>');
  expect(html).toContain('one thing!<a href="#fn-2">^2</a>');
});

test("the rendered text still lines up with the source, so highlights across a marker paint", () => {
  const root = render(footnotes(md));
  const strip = (s: string) => s.replace(/a\^1incodestays/, ""); // code text: same on both sides
  expect(strip(indexText(root as unknown as HTMLElement).chars)).toBe(strip(sourceSkeleton(md).chars));
});

// A chapter's notes fold under one row (D386): `noteRuns` says which lines are a run of notes,
// `rehypeNotes` gathers the blocks on those lines into one section, and a slice never ends inside a run.
const { noteRuns, rehypeNotes } = await import("../src/text");

const chapter = [
  "The river floods each spring.[^1] The town moved uphill.[^2]", // 1
  "", // 2
  "[^1]: Records begin in 1820.", // 3
  "", // 4
  "    They were kept by the miller.", // 5
  "", // 6
  "[^2]: 400 workers built it.", // 7
  "carried over a line", // 8
  "", // 9
  "Thanks to the keeper for reading drafts.", // 10
  "", // 11
  "```", // 12
  "[^9]: in code, no note", // 13
  "```", // 14
  "", // 15
  "A line of text", // 16
  "[^3]: with a label on its next line is one paragraph", // 17
  "", // 18
  "[^4]: A note on its own, later.", // 19
  "", // 20
].join("\n");

test("notes fold: a run is the notes' own lines, their later paragraphs with them, and nothing after", () => {
  expect(noteRuns(chapter)).toEqual([[3, 7], [17, 19]]);
  expect(noteRuns("No notes here.\n\n1. A step.\n")).toEqual([]);
});

test("notes fold: each run's blocks sit in one section, in the text's order; the text after it stays out", () => {
  const root = document.createElement("article");
  root.innerHTML = renderToStaticMarkup(createElement(ReactMarkdown, { remarkPlugins: [remarkGfm], rehypePlugins: [[rehypeNotes, noteRuns(chapter)]], skipHtml: true }, footnotes(chapter)));
  const folds = [...root.querySelectorAll("section")];
  expect(folds.length).toBe(2);
  expect(folds.every((f) => f.parentElement === root)).toBe(true);
  expect([...folds[0]!.querySelectorAll("p")].map((p) => p.textContent)).toEqual(["^1 Records begin in 1820.", "They were kept by the miller.", "^2 400 workers built it.\ncarried over a line"]);
  expect(folds[1]!.textContent?.trim()).toBe("^4 A note on its own, later.");
  for (const out of ["The river floods", "Thanks to the keeper", "in code, no note", "A line of text"]) expect(folds.some((f) => f.textContent?.includes(out))).toBe(false);
  // Nothing moved or went: the page's text still lines up with the source.
  expect(indexText(root as unknown as HTMLElement).chars).toBe(sourceSkeleton(chapter).chars);
});

// A slab's height is guessed from its text before it is drawn (slabs.ts). Counted with its folded notes, a book's
// notes all at its end held 150,000 px of empty page, and a jump to the end landed that far from it.
test("notes fold: the text that shows is a slice's length without its runs of notes", () => {
  const text = "Text before the notes.\n\n";
  const notes = Array.from({ length: 200 }, (_, i) => `[^${i + 1}]: Note ${i + 1} says a little more than a line.`).join("\n\n");
  expect(shownLength(text + notes + "\n")).toBeLessThan(text.length + 200);
  expect(shownLength(notes)).toBeGreaterThan(0); // a slice that is all notes still has its row
  expect(shownLength("No notes here.\n")).toBe(15);
});

// A note set inside a quote stays GFM's own: its "Footnotes" section at the foot is not one of the reader's rows.
test("notes fold: only the section it makes is marked as a run of notes", () => {
  const md = "> A quoted line.[^1]\n>\n> [^1]: Its note, inside the quote.\n\nText.[^2]\n\n[^2]: A note of the text.\n";
  const root = document.createElement("article");
  root.innerHTML = renderToStaticMarkup(createElement(ReactMarkdown, { remarkPlugins: [remarkGfm], rehypePlugins: [[rehypeNotes, noteRuns(md)]], skipHtml: true }, footnotes(md)));
  expect([...root.querySelectorAll("section.note-run")].map((f) => f.textContent?.trim())).toEqual(["^2 A note of the text."]);
});

test("notes fold: a slice never ends inside a run of notes, so a chapter's notes are one row", () => {
  const notes = Array.from({ length: 30 }, (_, i) => `[^${i + 1}]: Note ${i + 1} says a little more than a line.`).join("\n\n");
  const body = `Text before the notes.\n\n${notes}\n\n# Next chapter\n\nIts first words.\n`;
  const slices = chunks(body, 60);
  expect(slices.length).toBeGreaterThan(1);
  expect(slices.join("\n")).toBe(body);
  const holding = slices.filter((s) => s.includes("]: Note"));
  expect(holding.length).toBe(1);
  expect(holding[0]).not.toContain("# Next chapter");
});

// F971: a note's later lines may hold a fenced code block, indented under it. The rewrite went line by line and
// took the indented fence for one of the text's own: its opening stayed indented (an indented code block with the
// backticks in it), its closing came out bare, and the fold ended at the fence, leaving the note's code outside.
test("notes fold: a fenced code block indented under a note stays the note's code", () => {
  const md = [
    "Text with a note.[^1]", // 1
    "", // 2
    "[^1]: The note's first line.", // 3
    "", // 4
    "    ```js", // 5
    "    const a = 1;", // 6
    "", // 7
    "    const b = [^2];", // 8
    "    ```", // 9
    "", // 10
    "    The note goes on.", // 11
    "", // 12
    "Text after the notes.", // 13
    "",
  ].join("\n");
  const out = footnotes(md);
  expect(out).toContain("\n```js\nconst a = 1;\n\nconst b = [^2];\n```\n\nThe note goes on.\n");
  expect(noteRuns(md)).toEqual([[3, 11]]);
  const root = document.createElement("article");
  root.innerHTML = renderToStaticMarkup(createElement(ReactMarkdown, { remarkPlugins: [remarkGfm], rehypePlugins: [[rehypeNotes, noteRuns(md)]], skipHtml: true }, out));
  const fold = root.querySelector("section.note-run")!;
  expect(fold.querySelector("pre code")?.textContent).toBe("const a = 1;\n\nconst b = [^2];\n");
  expect([...fold.querySelectorAll("p")].map((p) => p.textContent)).toEqual(["^1 The note's first line.", "The note goes on."]);
  expect(root.textContent).toContain("Text after the notes.");
  expect(fold.textContent).not.toContain("Text after the notes.");
});

test("notes fold: a top-level fence after a note, holding an indented fence line, stays code and later markers still link", () => {
  const md = ["[^1]: x", "", "```md", "    ```", "```", "", "Later[^2].", "", "[^2]: y"].join("\n");
  const out = footnotes(md);
  expect(out.split("\n").slice(2, 5)).toEqual(["```md", "    ```", "```"]);
  expect(out).toContain("Later[^2](#fn-2).");
});

test("a footnote's mark right before a colon in a sentence is a mark, not a note's number", () => {
  // Month 6: "a different mistake[^1]: the first leaves the article out".
  expect(footnotes("A mistake[^1]: the first.\n\n[^1]: Its note.\n\n> [^2]: A quote's own.")).toBe("A mistake[^1](#fn-1): the first.\n\n[^1](#fnref-1) Its note.\n\n> [^2]: A quote's own.");
  expect(passageText("A mistake[^1]: the first.")).toBe("A mistake: the first.");
});
