import { describe, expect, test } from "bun:test";
import { Window } from "happy-dom";

const w = new Window();
for (const k of ["document", "NodeFilter", "HTMLElement", "Node", "Range", "Element"] as const) (globalThis as Record<string, unknown>)[k] = (w as unknown as Record<string, unknown>)[k];
globalThis.getComputedStyle ??= w.getComputedStyle.bind(w) as unknown as typeof getComputedStyle;
const { blocksOf, said, shown, startBlock, textRange } = await import("../src/Focus");

const doc = (html: string) => {
  const el = document.createElement("article");
  el.innerHTML = html;
  return el as unknown as HTMLElement;
};

describe("keyboard reading focus", () => {
  test("steps through the innermost text blocks, skipping empty ones", () => {
    const d = doc("<h2>Title</h2><p>One</p><ul><li><p>Two</p></li><li>Three</li></ul><p> </p><blockquote><p>Four</p></blockquote>");
    expect(blocksOf(d).map((b) => b.textContent)).toEqual(["Title", "One", "Two", "Three", "Four"]);
  });

  test("the range covers the blocks' text without the outer whitespace or a transcript's timestamp", () => {
    const d = doc('<p class="tp"><span class="ts">0:12</span> First words here </p><p>  last <em>line</em> end. </p>');
    const [a, z] = blocksOf(d);
    expect(textRange(a!, a!)!.toString()).toBe("First words here");
    expect(textRange(a!, z!)!.toString().replace(/\s+/g, " ")).toBe("First words here last line end.");
  });

  test("a list item with items under it is a stop of its own, without their words", () => {
    const d = doc("<p>Before</p><ul><li>Retrieval <em>practice</em>\n<ul><li>Child one</li><li>Child two</li></ul>\n</li><li><p>Loose</p><ul><li>Under it</li></ul></li></ul>");
    const blocks = blocksOf(d);
    expect(blocks.map((b) => textRange(b, b)!.toString())).toEqual(["Before", "Retrieval practice", "Child one", "Child two", "Loose", "Under it"]);
    // Widened from the line above it, it ends at its own words; widened down from it, it takes the items too.
    expect(textRange(blocks[0]!, blocks[1]!)!.toString()).toBe("BeforeRetrieval practice");
    expect(textRange(blocks[1]!, blocks[2]!)!.toString().replace(/\s+/g, " ")).toBe("Retrieval practice Child one");
  });

  test("the focus starts on a passage he can see, not on a row scrolled out of its table's own box", () => {
    const d = doc("<table><thead><tr><th>Head</th></tr></thead><tbody><tr><td>Row 1</td></tr><tr><td>Row 2</td></tr></tbody></table><p>After</p>");
    const at = (el: Element, top: number, bottom: number) => void (el.getBoundingClientRect = () => ({ top, bottom, left: 0, right: 100 }) as DOMRect);
    const table = d.querySelector("table")!;
    at(table, -400, 100);
    Object.defineProperties(table, { clientWidth: { value: 100 }, clientHeight: { value: 500 }, tHead: { value: null } }); // happy-dom has no thead.rows
    const [head, one, two, after] = blocksOf(d);
    at(head!, -400, -370), at(one!, 60, 90), at(two!, 300, 330), at(after!, 110, 400);
    expect([one!, two!, after!].map(shown)).toEqual([true, false, true]);
    expect(startBlock([head!, one!, two!, after!], 0, 600)?.textContent).toBe("After");
    // With nothing further down, the last row in view: never one he can't see.
    expect(startBlock([head!, one!, two!], 0, 600)?.textContent).toBe("Row 1");
    // A pinned first column as wide as the box hides the rest wherever it scrolls: the keys still step through them.
    const wide = doc("<table><tbody><tr><td>Name</td><td>Value</td></tr></tbody></table>"), box = wide.querySelector("table")!;
    at(box, 0, 100);
    Object.defineProperties(box, { clientWidth: { value: 100 }, clientHeight: { value: 100 }, tHead: { value: null } });
    const [name, value] = blocksOf(wide);
    at(name!, 0, 30), at(value!, 0, 30);
    expect(shown(value!)).toBe(true);
  });

  test("a covered cell is said as covered, its answer never read out, also inside a wider selection", () => {
    const d = doc('<table><tbody><tr><td>Japan</td><td class="covered"><strong>Tok</strong>yo</td></tr><tr><td>Egypt</td><td>Cairo</td></tr></tbody></table><p>After  it</p>');
    const [japan, tokyo, , , after] = blocksOf(d);
    expect(said(tokyo!, tokyo!)).toBe("Covered");
    expect(said(japan!, after!)).toBe("Japan Covered Egypt Cairo After it");
  });
});
