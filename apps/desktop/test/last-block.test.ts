import { afterAll, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { lastBlockBefore } from "../src/Focus";

const w = new Window();
const g = globalThis as Record<string, unknown>;
const had = new Map<string, unknown>();
for (const k of ["Element", "Range", "DOMRect", "document", "NodeFilter"] as const) {
  had.set(k, g[k]);
  g[k] = w[k];
}
afterAll(() => had.forEach((v, k) => (v === undefined ? delete g[k] : (g[k] = v))));

test("the last block reached stops at the reading edge, without measuring later chapters", () => {
  const doc = w.document.createElement("article") as unknown as HTMLElement;
  doc.innerHTML = `
    <div class="slab"><blockquote><p>first</p></blockquote></div>
    <i hidden data-page="2"></i>
    <div class="slab"><table><tbody><tr><td>cell</td></tr></tbody></table><p hidden>folded</p></div>
    <div class="slab"><p>later</p></div>`;
  const rect = (y: number) => new DOMRect(0, y, 100, 100);
  for (const [i, slab] of doc.querySelectorAll(".slab").entries()) {
    slab.getBoundingClientRect = () => rect(i * 100);
    for (const b of slab.querySelectorAll("p, td")) b.getBoundingClientRect = () => rect(i * 100 + 10);
  }
  let visits = 0;
  doc.lastElementChild!.firstElementChild!.getBoundingClientRect = () => (visits++, rect(210));
  expect(lastBlockBefore(doc, 100)?.tagName).toBe("P");
  expect(lastBlockBefore(doc, 110)?.textContent).toBe("first");
  expect(lastBlockBefore(doc, 111)?.tagName).toBe("TD");
  expect(visits).toBe(0);
  expect(lastBlockBefore(doc, 250)?.textContent).toBe("later");
  doc.firstElementChild!.classList.add("away");
  expect(lastBlockBefore(doc, 5)?.textContent).toBe("first");
});

test("expanded matter outside the slabs and unsplit text still count", () => {
  const doc = w.document.createElement("article") as unknown as HTMLElement;
  doc.innerHTML = '<p>intro</p>';
  expect(lastBlockBefore(doc, 1)?.textContent).toBe("intro");
  doc.insertAdjacentHTML("beforeend", '<div class="slab"><p>body</p></div><div class="slab"></div><section class="front-matter"><div hidden><p>end</p></div></section>');
  doc.querySelector(".slab")!.getBoundingClientRect = () => new DOMRect(0, 0, 100, 100);
  doc.querySelectorAll(".slab")[1]!.getBoundingClientRect = () => new DOMRect(0, 100, 100, 100);
  expect(lastBlockBefore(doc, 1)?.textContent).toBe("body");
  doc.querySelector("[hidden]")!.removeAttribute("hidden");
  expect(lastBlockBefore(doc, 1)?.textContent).toBe("end");
});
