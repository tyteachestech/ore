import { expect, test } from "bun:test";
import { Window } from "happy-dom";
import { readdirSync, readFileSync } from "node:fs";

// 2026-11-11: an undone highlight stayed tinted on the Mac, and clicking it cleared it in chunks.
// WebKit repaints only a highlight's new ranges, so paint.ts repaints the blocks a range leaves.
const w = new Window();
const g = globalThis as Record<string, unknown>;
for (const k of ["document", "Node", "Element", "Range", "getComputedStyle"] as const) g[k] = (w as unknown as Record<string, unknown>)[k];
class FakeHighlight extends Set<AbstractRange> {
  priority = 0;
  constructor(...rs: AbstractRange[]) {
    super(rs);
  }
}
g.Highlight = FakeHighlight;
g.CSS = { highlights: new Map<string, FakeHighlight>() };
const frames: FrameRequestCallback[] = [];
g.requestAnimationFrame = (f: FrameRequestCallback) => frames.push(f);
const flush = () => {
  while (frames.length) frames.shift()!(0);
};
const { paint, unpaint } = await import("../src/paint");

document.body.innerHTML = "<article><p id=a>The so-called <strong>logicist</strong> tradition</p><p id=b>within AI</p></article>";
const range = (id: string) => {
  const r = document.createRange();
  r.selectNodeContents(document.querySelector(`#${id} strong`) ?? document.getElementById(id)!);
  return r;
};

test("a range that leaves a highlight repaints its block for a frame; one that stays doesn't", () => {
  const a = range("a");
  const b = range("b");
  paint("hl-keep", [a, b], 1);
  expect(document.querySelectorAll(".repaint").length).toBe(0);
  expect((CSS.highlights.get("hl-keep") as unknown as FakeHighlight).priority).toBe(1);
  paint("hl-keep", [b], 1); // the undo
  expect([...CSS.highlights.get("hl-keep")!]).toEqual([b]);
  // The paragraph, not the <strong> the range sits in: the tint reaches past an inline's box.
  expect([...document.querySelectorAll(".repaint")].map((e) => e.id)).toEqual(["a"]);
  flush();
  expect(document.querySelectorAll(".repaint").length).toBe(0);
});

test("unpaint deletes the highlight and repaints all it covered", () => {
  paint("hl-active", [range("a"), range("b")], 1);
  unpaint("hl-active");
  expect(CSS.highlights.has("hl-active")).toBe(false);
  expect([...document.querySelectorAll(".repaint")].map((e) => e.id)).toEqual(["a", "b"]);
  flush();
});

// Found in the real Mac window (F-new-find-marks-stay): typing "retrieval" into Find left the marks of "re" painted,
// in the source and the note, even after Find closed. The class was still on from the key before, so adding it
// again changed no style and WebKit repainted nothing.
test("a second range leaving within the frame still changes the block's style, and the last one clears it", () => {
  const p = document.getElementById("a")!;
  paint("find", [range("a")], 2);
  paint("find", [range("a")], 2); // the next key: the first range leaves
  const first = p.className;
  expect(first).toBe("repaint");
  paint("find", [range("a")], 2); // and the next, before a frame has passed
  expect(p.className).not.toBe(first);
  expect(p.className).not.toBe("");
  flush();
  expect(p.className).toBe("");
  unpaint("find");
  flush();
});

test("nothing in the app sets or deletes a highlight except through paint.ts", () => {
  const dir = `${import.meta.dir}/../src`;
  const files = readdirSync(dir, { recursive: true }).map(String).filter((f) => /\.tsx?$/.test(f) && f !== "paint.ts");
  const direct = files.filter((f) => /CSS\.highlights\.(set|delete|clear)\(/.test(readFileSync(`${dir}/${f}`, "utf8")));
  expect(direct).toEqual([]);
});

// Found in the real Mac window (F-new-find-marks-stay): Find's marks for "r" and "re" stayed painted in the
// note while he typed on to "retrieval". The note's repaint goes on the editor's root, whose own `outline: none`
// (two classes) beat `.repaint` (one), so the class changed no style and WebKit repainted nothing.
test("the repaint style wins over the note editor's own outline", () => {
  const css = readFileSync(`${import.meta.dir}/../src/styles.css`, "utf8");
  const classes = (sel: string) => (sel.match(/\./g) ?? []).length;
  const rules = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].map((m) => ({ sels: m[1]!.split(",").map((s) => s.trim()), body: m[2]! }));
  const repaint = rules.filter((r) => /outline:/.test(r.body)).flatMap((r) => r.sels).filter((s) => /\.ProseMirror\.repaint$/.test(s));
  const own = rules.filter((r) => /outline:\s*(none|0)/.test(r.body)).flatMap((r) => r.sels).filter((s) => /\.ProseMirror$/.test(s));
  expect(own.length).toBeGreaterThan(0);
  for (const s of own) expect(repaint.some((r) => classes(r) > classes(s))).toBe(true);
});
