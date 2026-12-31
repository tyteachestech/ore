import { expect, test } from "bun:test";
import { Window } from "happy-dom";
import { noteParts } from "../../../packages/core/src/note-parts";
import { mathView } from "../src/editor/math";
import { headingsOf, plain } from "../src/skill/Margin";

const page = await Bun.file(new URL("../src/SkillPage.tsx", import.meta.url)).text();
const box = new Window().document.createElement("div") as unknown as HTMLElement;

test("Contents and Recall skip quoted headings with the same name, retaining missing and repeated part positions", () => {
  const parts = noteParts("## First\n\n> ## Two\n\n```\n## Two\n```\n\n## Missing\n\n## **Two**\n\n### Two\n\n## Two");
  box.innerHTML = '<div class="note-editor"><h2 id="first">First</h2><blockquote><h2>Two</h2></blockquote><h2 id="a"><strong>Two</strong></h2><h3 id="b">Two</h3><h2 id="c">Two</h2></div>';
  expect(headingsOf(box, parts).map(h => h?.id)).toEqual(["first", undefined, "a", "b", "c"]);
  box.querySelector("#a")!.textContent = "Edited";
  expect(headingsOf(box, noteParts("## First\n\n> ## Two\n\n## Edited\n\n### Two\n\n## Two")).map(h => h?.id)).toEqual(["first", "a", "b", "c"]);
});

test("phone Contents waits for the chosen heading and tracks its part after a quotation", () => {
  const code = page.slice(page.indexOf("const parts = useMemo(() => noteParts_"), page.indexOf("const cites = useMemo"));
  const spy = page.slice(page.indexOf("const spy = "), page.indexOf("  useEffect(", page.indexOf("const spy = ")));
  const frames: (() => void)[] = [];
  let part = -1;
  const draw = new Function("box", "noteParts_", "headingsOf", "plain", "setPart", "requestAnimationFrame", new Bun.Transpiler({ loader: "ts" }).transformSync(`
    const pageRef = { current: box }, noteCol = pageRef, editor = { current: {} }, pinned = {}, going = {};
    const onNote = false, onSub = () => {}, useMemo = fn => fn();
    ${code}
    ${spy}
    return { parts, toPart, spy, pinned, going };
  `));
  box.innerHTML = '<div class="note-editor"><h2>First</h2><blockquote><h2>Quoted</h2></blockquote></div>';
  const view = draw(box, noteParts("## First\n\n> ## Quoted\n\n## **Second**"), headingsOf, plain, (i: number) => part = i, (f: () => void) => frames.push(f));
  view.toPart(1);
  frames.shift()!();
  expect(view.going.current).toBe(true); // still suppress saved-scroll restoration
  const h = box.ownerDocument.createElement("h2");
  h.textContent = "Second";
  let landed = false;
  h.scrollIntoView = () => { landed = true; };
  box.firstElementChild!.appendChild(h);
  frames.shift()!();
  expect(landed).toBe(true);
  expect(view.parts[1].text).toBe("Second");
  expect(view.going.current).toBe(false);
  view.pinned.current = 0;
  view.spy(box);
  expect(part).toBe(1);
});

test("Contents names and reaches underlined, highlighted and coloured headings by their visible words", () => {
  const parts = noteParts('## <u>Delayed tests</u>\n\n## <mark>Retrieval cues</mark>\n\n## <span data-color="blue">**When**</span> to <mark data-color="red">try</mark>');
  box.innerHTML = '<div class="note-editor"><h2 id="a"><u>Delayed tests</u></h2><h2 id="b"><mark data-color="yellow">Retrieval cues</mark></h2><h2 id="c"><span data-color="blue"><strong>When</strong></span> to <mark data-color="red">try</mark></h2></div>';
  expect(parts.map(p => plain(p.heading))).toEqual(["Delayed tests", "Retrieval cues", "When to try"]);
  expect(headingsOf(box, parts).map(h => h?.id)).toEqual(["a", "b", "c"]);
  expect(plain("A <span>literal</span> example")).toBe("A <span>literal</span> example");
});

test("Contents reaches a heading whose marks the note editor escapes", () => {
  const parts = noteParts("## R\\&D costs\n\n## \\[Draft] plan\n\n## 2 \\* 3");
  box.innerHTML = '<div class="note-editor"><h2 id="a">R&amp;D costs</h2><h2 id="b">[Draft] plan</h2><h2 id="c">2 * 3</h2></div>';
  expect(plain(parts[0]!.heading)).toBe("R&D costs");
  expect(headingsOf(box, parts).map(h => h?.id)).toEqual(["a", "b", "c"]);
});

test("Contents finds a heading with an equation, a link whose address has parentheses, or an escaped link", () => {
  const parts = noteParts("## Area is $\\pi r^2$\n\n## [Sets](https://en.wikipedia.org/wiki/Set_(mathematics))\n\n## [Maps](https://a.org/Map_\\(x\\))\n\n## \\[x\\](y)\n\n## Last");
  box.innerHTML = '<div class="note-editor"><h2 id="math">Area is </h2><h2 id="paren"><a>Sets</a></h2><h2 id="escaped"><a>Maps</a></h2><h2 id="literal">[x](y)</h2><h2 id="last">Last</h2></div>';
  const page = globalThis.document;
  globalThis.document = box.ownerDocument;
  try {
    // The equation as the note editor itself draws it, first with other TeX.
    const node = (value: string) => ({ type: kind, attrs: { value } }) as never, kind = { name: "math_inline" };
    const view = mathView(() => {})(node("x"), {} as never, () => 0);
    view.update!(node("\\pi r^2"), [], {} as never);
    box.querySelector("#math")!.append(view.dom);
  } finally {
    globalThis.document = page;
  }
  expect(box.querySelector(".katex")).toBeTruthy();
  expect(headingsOf(box, parts).map(h => h?.id)).toEqual(["math", "paren", "escaped", "literal", "last"]);
  expect(parts.slice(1, 3).map((p) => plain(p.heading))).toEqual(["Sets", "Maps"]);
});

test("finding every heading of a long note reads each part a fixed number of times, not once per heading above it", () => {
  let reads = 0;
  const parts = Array.from({ length: 300 }, (_, i) => ({ depth: 2, lines: [], get heading() { reads++; return `Part ${i}`; } }));
  box.innerHTML = `<div class="note-editor">${parts.map((_, i) => `<h2 id="p${i}">Part ${i}</h2>`).join("")}</div>`;
  expect(headingsOf(box, parts as never).map((h) => h?.id)).toEqual(parts.map((_, i) => `p${i}`));
  expect(reads).toBeLessThanOrEqual(600);
});
