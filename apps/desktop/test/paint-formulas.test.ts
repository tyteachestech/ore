import { afterAll, expect, test } from "bun:test";
import { Window } from "happy-dom";

// Month rehearsal, 2026-12-25: a highlight over a formula was a row of patches with black gaps round a prime and a
// fraction's bar. The formula's own element carries the tint; the pixels were looked at in WebKit.
const w = new Window();
const g = globalThis as Record<string, unknown>;
const stubs = { document: w.document, Element: w.Element, Range: w.Range, CSS: { highlights: new Map() }, Highlight: class extends Set { constructor(...r: unknown[]) { super(r); } }, getComputedStyle: () => ({ display: "block" }), requestAnimationFrame: () => 0 };
const was = Object.keys(stubs).map((k) => [k, g[k]] as const);
Object.assign(g, stubs);
// The stand-ins are this file's alone (F422).
afterAll(() => was.forEach(([k, v]) => (v === undefined ? delete g[k] : (g[k] = v))));
const { MARKS, paint, unpaint } = await import("../src/paint");

test("a formula under a highlight is tinted as one piece, and let go with it", () => {
  document.body.innerHTML = `<p>So <span class="katex" id="a"><i>f</i></span> is <span class="katex" id="b"><i>g</i></span>.</p><p><span class="katex" id="c"><i>h</i></span></p>`;
  const tint = () => ["a", "b", "c"].map((id) => document.getElementById(id)!.getAttribute("data-tint"));
  const over = (id: string) => {
    const r = document.createRange();
    r.setStartBefore(document.getElementById(id)!);
    r.setEndAfter(document.getElementById(id)!);
    return r;
  };
  paint("hl-card", [over("a")], MARKS);
  paint("hl-keep", [over("c")], MARKS);
  expect(tint()).toEqual(["hl-card", null, "hl-keep"]);
  // Find's marks and the underline of the open highlight tint no formula.
  paint("hl-active", [over("b")], MARKS);
  expect(tint()).toEqual(["hl-card", null, "hl-keep"]);
  // A key point made a plain highlight: the new tint stays, whichever is painted first.
  paint("hl-keep", [over("a"), over("c")], MARKS);
  paint("hl-card", [], MARKS);
  expect(tint()).toEqual(["hl-keep", null, "hl-keep"]);
  unpaint("hl-keep");
  expect(tint()).toEqual([null, null, null]);
});
