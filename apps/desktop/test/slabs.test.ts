import { expect, test } from "bun:test";
import { Window } from "happy-dom";
import { blockAfter, blockBefore } from "../src/slabs";

test("the block before a chapter of a PDF is the last one with words, not the page mark between two slabs", () => {
  const w = new Window();
  w.document.body.innerHTML = `<article class="doc"><div class="slab"><p id="a">Its last words.</p></div><i hidden data-page="2"></i><div class="slab"><h2 id="b">6 Conclusion</h2></div></article>`;
  const [a, b] = ["a", "b"].map((id) => w.document.getElementById(id) as unknown as Element);
  expect(blockBefore(b!)).toBe(a!);
  expect(blockAfter(a!)).toBe(b!);
});
