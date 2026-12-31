import { describe, expect, test } from "bun:test";
import { Window } from "happy-dom";

const w = new Window();
for (const k of ["document", "HTMLElement", "Element", "Range", "Node", "NodeFilter", "localStorage"] as const) (globalThis as Record<string, unknown>)[k] = (w as unknown as Record<string, unknown>)[k];
const { DEFAULT_SIZE, placeOf, placeAt, placeIn, toPlace, readingNow, setSpacing, SIZES, stepSize } = await import("../src/reading");

describe("reading page", () => {
  test("text size steps and holds at the ends", () => {
    expect(stepSize(DEFAULT_SIZE, 1)).toBe(18);
    expect(stepSize(18, 1)).toBe(20);
    expect(stepSize(DEFAULT_SIZE, -1)).toBe(16);
    expect(stepSize(SIZES[0]!, -1)).toBe(SIZES[0]!);
    expect(stepSize(SIZES.at(-1)!, 1)).toBe(SIZES.at(-1)!);
    expect(stepSize(19, 1)).toBe(DEFAULT_SIZE); // a stored value that is no longer a step
  });

  // Another test file may have loaded reading.ts on its own document first, so this reads the module's state.
  test("line spacing starts Normal and steps", () => {
    expect(readingNow().spacing).toBe("normal");
    setSpacing("loose");
    expect(readingNow().spacing).toBe("loose");
    setSpacing("normal");
  });

  test("a reflow keeps the paragraph at the top of the view where it was", () => {
    // Ten 100px paragraphs; scrolled so the view's top is 40% into the fourth.
    const scroll = document.createElement("div");
    const doc = document.createElement("article");
    scroll.append(doc);
    let line = 100;
    const ps = Array.from({ length: 10 }, (_, i) => {
      const p = document.createElement("p");
      p.getBoundingClientRect = () => ({ top: i * line - scroll.scrollTop, height: line }) as DOMRect;
      doc.append(p);
      return p;
    });
    scroll.getBoundingClientRect = () => ({ top: 0 }) as DOMRect;
    let top = 340;
    Object.defineProperty(scroll, "scrollTop", { get: () => top, set: (v: number) => (top = v) });
    expect(ps.length).toBe(10);

    const restore = placeOf(scroll, doc);
    line = 150; // bigger text: every paragraph grows
    restore();
    expect(top).toBe(3 * 150 + 0.4 * 150);
  });

  for (const pictures of [false, true]) test(`the rows a tall table hides in its own box are no place: bigger text keeps the paragraph under the table${pictures ? ", with pictures in it" : ""}`, () => {
    const scroll = document.createElement("div"), doc = document.createElement("article"), table = document.createElement("table");
    scroll.append(doc);
    doc.append(table);
    let line = 100;
    let top = 401; // just past the table's box, on the first paragraph
    const at = (el: HTMLElement, y: () => number, h: () => number) => (el.getBoundingClientRect = () => ({ top: y() - top, bottom: y() + h() - top, height: h() }) as DOMRect);
    at(table, () => 0, () => 400); // 60 rows in a box 400 px tall
    for (let i = 0; i < 60; i++) {
      const row = table.appendChild(document.createElement("tr"));
      at(row, () => i * line, () => line);
      if (pictures) at(row.appendChild(document.createElement("td")).appendChild(document.createElement("img")), () => i * line + 10, () => 20);
    }
    for (let i = 0; i < 10; i++) at(doc.appendChild(document.createElement("p")), () => 400 + i * line, () => line);
    scroll.getBoundingClientRect = () => ({ top: 0 }) as DOMRect;
    Object.defineProperty(scroll, "scrollTop", { get: () => top, set: (v: number) => (top = v) });
    expect(placeAt(scroll, doc)).toBe(pictures ? "120:0.01" : "60:0.01");
    top = 750;
    const restore = placeOf(scroll, doc);
    line = 150;
    restore();
    expect(top).toBe(400 + 3.5 * 150);
  });

  // F444: the place was saved as a distance down the page, which pictures above it change as they
  // load (or don't: a picture far above stays unloaded). Saved as the passage at the top, it is the same passage again.
  test("a saved place is the block at the top and how far into it, and goes back there whatever the heights above it now are", () => {
    const scroll = document.createElement("div");
    const doc = document.createElement("div");
    scroll.append(doc);
    let picture = 400; // a picture above the place, loaded
    const tops = () => [0, picture, picture + 100, picture + 200];
    const els = ["img", "p", "p", "p"].map((tag, i) => {
      const el = document.createElement(tag);
      el.getBoundingClientRect = () => ({ top: tops()[i]! - scroll.scrollTop, height: i ? 100 : picture }) as DOMRect;
      doc.append(el);
      return el;
    });
    expect(els.length).toBe(4);
    scroll.getBoundingClientRect = () => ({ top: 0 }) as DOMRect;
    let top = 525; // a quarter into the third block
    Object.defineProperty(scroll, "scrollTop", { get: () => top, set: (v: number) => (top = v) });
    const place = placeAt(scroll, doc);
    expect(place).toBe("2:0.25");
    picture = 0; // reopened: the picture has not loaded
    top = 0;
    expect(toPlace(scroll, doc, place!)).toBe(true);
    expect(top).toBe(125);
    // A place the text no longer has (reimported shorter), or nothing saved: left to the caller.
    expect(toPlace(scroll, doc, "9:0.5")).toBe(false);
    expect(toPlace(scroll, doc, "")).toBe(false);
  });

  // Reimported while he read Chapter VI, a book whose formulas had been pictures got shorter slices, and the place, a
  // count of blocks in the third slab, was three chapters further on.
  test("a saved place is found by its words once the text was read again with other slabs and formulas", () => {
    const scroll = document.createElement("div");
    scroll.getBoundingClientRect = () => ({ top: 0, bottom: 100, height: 100 }) as DOMRect;
    let top = 0;
    Object.defineProperty(scroll, "scrollTop", { get: () => top, set: (v: number) => (top = v) });
    /** Each inner list a slab, each text a 100 px block: "$" a formula. */
    const draw = (slabs: string[][]) => {
      const doc = document.createElement("article");
      let y = 0;
      for (const [n, texts] of slabs.entries()) {
        const slab = document.createElement("div");
        slab.className = "slab";
        slab.dataset.slab = String(n);
        for (const text of texts) {
          const p = document.createElement("p");
          const at = 100 * y++;
          p.innerHTML = text.replace("$", '<span class="katex">x</span>');
          p.getBoundingClientRect = () => ({ top: at - top, bottom: at + 100 - top, height: 100 }) as DOMRect;
          slab.append(p);
        }
        doc.append(slab);
      }
      scroll.replaceChildren(doc);
      return doc;
    };
    const lines = ["One is a power.", "Two is a sum.", "The rule for <img> quotients is $ tedious.", "Four is a product.", "Five is a chain.", "Six is a curve."];
    const was = draw([lines.slice(0, 1), lines.slice(1, 2), lines.slice(2, 4), lines.slice(4)]);
    top = 225;
    const place = placeAt(scroll, was)!;
    expect(place).toStartWith("s2.0:0.25 Theruleforquotientsistedious.");
    const now = draw([["A new line stands first.", ...lines.slice(0, 4)], lines.slice(4), ["Seven is a sphere."]]);
    const slices = ["A new line stands first.\n\nOne is a power.\n\nTwo is a sum.\n\nThe rule for ![a](b.svg) quotients is $$x$$ tedious.\n\nFour is a product.", "Five is a chain.\n\nSix is a curve.", "Seven is a sphere."];
    const there = placeIn(place, slices)!;
    expect(there).toStartWith("s0.0:0.25 ");
    top = 0;
    expect(toPlace(scroll, now, there)).toBe(true);
    expect(top).toBe(325);
    // A line that stands in each slab: the copy in the slab he was reading, not the first.
    const drill = "Differentiate the following:";
    const copies = draw([["One is a power.", drill], ["Two is a sum.", drill], ["Three is a product.", drill]]);
    top = 520;
    const third = placeAt(scroll, copies)!;
    const again = draw([["A new line.", "One is a power.", drill], ["A new line.", "Two is a sum.", drill], ["A new line.", "Three is a product.", drill]]);
    top = 0;
    expect(toPlace(scroll, again, third)).toBe(true);
    expect(top).toBe(820);
    // The passage's own end was mended (a footnote's mark, a joined word): its first letters still find it.
    top = 125;
    const mended = placeAt(scroll, draw([["One is a power.", "Two is a sum of all that stands before it, less what was taken away."]]))!;
    const after = draw([["A new line.", "Another one.", "One is a power.", "Two is a sum of all that stands before it, less whatever was taken away."]]);
    top = 0;
    expect(toPlace(scroll, after, mended)).toBe(true);
    expect(top).toBe(325);
    // The same text again goes by its count; one whose words are gone is left to the caller.
    expect(placeIn(place, ["One is a power.", "Two is a sum.", lines.slice(2, 4).join("\n\n").replace("$", "$$x$$")])).toBe(place);
    expect(toPlace(scroll, draw([["All of it was written anew."]]), place)).toBe(false);
  });

  test("a place on a picture or a formula stays on it when text comes in above, never on the words after it", () => {
    const scroll = document.createElement("div");
    scroll.getBoundingClientRect = () => ({ top: 0, bottom: 100, height: 100 }) as DOMRect;
    let top = 0;
    Object.defineProperty(scroll, "scrollTop", { get: () => top, set: (v: number) => (top = v) });
    /** Each text a 100 px paragraph; "<>" a picture, "$" a formula. */
    const draw = (lines: string[]) => {
      const doc = document.createElement("article");
      lines.forEach((line, i) => {
        const p = document.createElement("p");
        p.innerHTML = line.replace("<>", "<img>").replace("$", '<span class="katex">x</span>');
        if (line.startsWith("Quoted")) p.innerHTML = `<blockquote><p>${line}</p></blockquote>`;
        for (const el of [p, ...p.querySelectorAll("img, blockquote, p")]) el.getBoundingClientRect = () => ({ top: i * 100 - top, bottom: i * 100 + 100 - top, height: 100 }) as DOMRect;
        doc.append(p);
      });
      return doc;
    };
    const was = ["Before the picture.", "<>", "<>", "After the picture.", "$", "After the formula."];
    const now = draw(["A new line.", "Another one.", ...was]);
    for (const from of [25, 125, 225, 325, 425, 525]) {
      top = from;
      const place = placeAt(scroll, draw(was))!;
      expect(toPlace(scroll, now, place)).toBe(true);
      expect(top).toBe(from + 200);
    }
    // A paragraph less above: the block of that count is the picture, which the words also follow.
    top = 325;
    const words = placeAt(scroll, draw(was))!;
    expect(toPlace(scroll, draw(was.slice(1)), words)).toBe(true);
    expect(top).toBe(225);
    const goes = (from: number, texts: string[]) => {
      top = from;
      const place = placeAt(scroll, draw(was))!;
      top = 0;
      expect(toPlace(scroll, draw(texts), place)).toBe(true);
      return top;
    };
    // A formula written in after the pictures, with and without a line more above; and one between them.
    const more = (k: number, line: string) => [...was.slice(0, k), line, ...was.slice(k)];
    expect([goes(125, more(3, "$")), goes(225, more(3, "$")), goes(125, ["A new line.", ...more(3, "$")]), goes(225, ["A new line.", ...more(3, "$")])]).toEqual([125, 225, 225, 325]);
    expect([goes(125, ["A new line.", ...more(2, "$")]), goes(225, ["A new line.", ...more(2, "$")])]).toEqual([225, 425]);
    // One picture fewer: the one left. None: the words after them, never a picture further up.
    expect(goes(125, ["A new line.", "<>", ...was.slice(0, 1), ...was.slice(2)])).toBe(325);
    expect(goes(125, ["A new line.", "<>", "Before a <> picture.", ...was.slice(3)])).toBe(300);
    // Empty blocks (a table's spacer row) are no part of how far down one he was.
    const rows = ["A 10", "", "", "B 20", "After."];
    for (const at of [125, 150, 225]) {
      top = at;
      const place = placeAt(scroll, draw(rows))!;
      top = 0;
      expect(toPlace(scroll, draw(rows), place)).toBe(true);
      expect(top).toBe(at);
    }
    was[3] = "Quoted after the picture.";
    expect([goes(125, ["A new line.", ...was]), goes(225, ["A new line.", ...was])]).toEqual([225, 325]);
  });

  // Folded text (a chapter's notes, a book's back matter) is on the page with no place: every block of it measures
  // as zero. Halfway down a book that read as "above the view", and the place under the search was never found.
  test("a place past folded notes is kept: the blocks under a shut row count as at the row", () => {
    const scroll = document.createElement("div");
    const doc = document.createElement("article");
    scroll.append(doc);
    scroll.getBoundingClientRect = () => ({ top: 0 }) as DOMRect;
    let top = 0;
    Object.defineProperty(scroll, "scrollTop", { get: () => top, set: (v: number) => (top = v) });
    // Four 100px paragraphs, a shut fold of eight notes (its row 30px), four more paragraphs.
    const at = (el: HTMLElement, y: number, height: number) => (el.getBoundingClientRect = () => ({ top: y - top, bottom: y + height - top, height }) as DOMRect);
    const text = (y: number) => {
      const p = document.createElement("p");
      at(p, y, 100);
      doc.append(p);
      return p;
    };
    const before = [0, 100, 200, 300].map(text);
    const fold = document.createElement("section");
    at(fold, 400, 30);
    const body = document.createElement("div");
    body.hidden = true;
    for (let i = 0; i < 8; i++) {
      const p = document.createElement("p");
      p.getBoundingClientRect = () => ({ top: 0, bottom: 0, height: 0 }) as DOMRect;
      body.append(p);
    }
    fold.append(body);
    doc.append(fold);
    const after = [430, 530, 630, 730].map(text);
    // Reading the second paragraph, above the fold.
    top = 150;
    expect(placeAt(scroll, doc)).toBe("1:0.5");
    // Reading the last but one, below it.
    top = 655;
    expect(placeAt(scroll, doc)).toBe("14:0.25");
    const back = placeOf(scroll, doc);
    top = 0;
    back();
    expect(top).toBe(655);
    expect(before.length + after.length).toBe(8);
    // Left while reading the notes he had opened: the row is shut again when the source opens, and the page goes to it.
    top = 0;
    expect(toPlace(scroll, doc, "6:0.5")).toBe(true);
    expect(top).toBe(400);
  });

  // A book's last pages are folded whole, and a note among them is folded again inside: its own row has no place either.
  test("a note inside a book's shut last pages counts as at the row that opens those pages", () => {
    const scroll = document.createElement("div");
    const doc = document.createElement("article");
    scroll.append(doc);
    scroll.getBoundingClientRect = () => ({ top: 0 }) as DOMRect;
    let top = 0;
    Object.defineProperty(scroll, "scrollTop", { get: () => top, set: (v: number) => (top = v) });
    const at = (el: HTMLElement, y: number, height: number) => (el.getBoundingClientRect = () => ({ top: y - top, bottom: y + height - top, height }) as DOMRect);
    const none = (el: HTMLElement) => (el.getBoundingClientRect = () => ({ top: 0, bottom: 0, height: 0 }) as DOMRect);
    for (const y of [0, 100, 200, 300]) {
      const p = document.createElement("p");
      at(p, y, 100);
      doc.append(p);
    }
    const back = document.createElement("section");
    at(back, 400, 30);
    const head = document.createElement("button");
    at(head, 400, 30);
    const pages = document.createElement("div");
    pages.hidden = true;
    none(pages);
    const notes = document.createElement("section");
    none(notes);
    const row = document.createElement("button");
    none(row);
    const body = document.createElement("div");
    body.hidden = true;
    for (let i = 0; i < 8; i++) {
      const note = document.createElement("p");
      none(note);
      body.append(note);
    }
    notes.append(row, body);
    const about = document.createElement("p");
    none(about);
    pages.append(about, notes);
    back.append(head, pages);
    doc.append(back);
    // Reading the paragraph before the book's last: the place is in it, not counted from a folded note measured from nowhere.
    top = 250;
    expect(placeAt(scroll, doc)).toBe("2:0.5");
  });
});
