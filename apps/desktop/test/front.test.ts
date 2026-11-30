import { expect, test } from "bun:test";
import { Window } from "happy-dom";

const w = new Window();
for (const k of ["document", "Element", "Node"] as const) (globalThis as Record<string, unknown>)[k] = (w as unknown as Record<string, unknown>)[k];
const { frontEnd, unfoldFor } = await import("../src/front");

const MARK = "<!-- end of front matter -->";

test("front matter: a book folds at the mark the import writes, on a line of its own", () => {
  const md = `<!-- chapter 1 -->\n\nCopyright © 2020\n\n${MARK}\n\n<!-- chapter 2 -->\n\n# One\n`;
  expect(frontEnd(md, true)).toBe(md.indexOf(MARK));
});

test("front matter: the mark's words quoted in a paragraph or code, or in a source that is not a book, fold nothing", () => {
  expect(frontEnd(`Ore writes \`${MARK}\` after a book's front matter.\n\nMore text.\n`, true)).toBe(-1);
  expect(frontEnd("```\n" + MARK + " here\n```\n", true)).toBe(-1);
  expect(frontEnd(`Intro\n\n${MARK}\n\nText\n`, false)).toBe(-1);
});

// A chapter's notes fold inside the text (D-new-notes-fold), under the slab or the chapter that holds them, not beside
// it at the top like a book's front matter: a search result whose words are only in a note opens that note's row.
test("a search result whose words are only in a chapter's folded notes opens those notes, and no others", () => {
  const doc = document.createElement("article");
  doc.innerHTML = `
    <div class="slab"><p>The river floods each spring.</p>
      <section class="front-matter"><button class="front-head">Notes</button><div class="front-body" hidden><p>Records begin in 1820, kept by the miller.</p></div></section>
      <h1>Hills</h1><p>The hills hold the rain.</p>
      <section class="front-matter"><button class="front-head">Notes</button><div class="front-body" hidden><p>Measured at the north spring.</p></div></section>
    </div>`;
  const opened: string[] = [];
  for (const box of doc.querySelectorAll(".front-body")) box.addEventListener("unfold", () => opened.push(box.textContent ?? ""));
  // This page's own Event, for this test only: left on the global it breaks the tests after it that send Bun's.
  const g = globalThis as Record<string, unknown>;
  const native = g.Event;
  g.Event = (w as unknown as Record<string, unknown>).Event;
  try {
    unfoldFor(doc, "hills rain"); // in the text that shows
    expect(opened).toEqual([]);
    unfoldFor(doc, "miller 1820");
    expect(opened).toEqual(["Records begin in 1820, kept by the miller."]);
    unfoldFor(doc, "notes"); // the rows' own name is not the book's text
    expect(opened.length).toBe(1);
  } finally {
    g.Event = native;
  }
});
