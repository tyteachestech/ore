import { expect, spyOn, test } from "bun:test";
import { Window } from "happy-dom";
import type { Page } from "playwright";
import { select } from "../e2e/test-page";

// F-new-select-lazy-image. Run the browser callback on DOM text with measured positions from a 720 × 480 Reader.
type Scene = { top?: number | null; lands?: number; moving?: boolean };
async function reader({ top = 905, lands = Infinity, moving }: Scene, check: (page: Page, moves: number[][]) => Promise<void>) {
  const w = new Window();
  const old = { document: globalThis.document, NodeFilter: globalThis.NodeFilter, innerHeight: globalThis.innerHeight };
  w.document.body.innerHTML = '<article class="doc"><p>predefined code paths</p><img loading="lazy"></article>';
  const img = w.document.querySelector("img")!;
  if (top !== null && top < 207) img.parentElement!.prepend(img);
  let now = 0;
  const moves: number[][] = [];
  const box = () => new w.DOMRect(0, top ?? 0, 200, now < lands ? 0 : 100);
  Object.defineProperty(img, "complete", { get: () => now >= lands });
  Object.assign(img, { getBoundingClientRect: box, getClientRects: () => top === null ? [] : [box()] });
  const createRange = w.document.createRange.bind(w.document);
  const lines = () => {
    const y = now >= lands ? 307 : 207;
    return [new w.DOMRect(200, y, 150, 20), new w.DOMRect(20, y + 28, moving ? 100 + now : 100, 20)];
  };
  w.document.createRange = () => Object.assign(createRange(), { getClientRects: lines });
  const page = {
    evaluate: (read: (p: string) => unknown, p: string) => read(p),
    waitForTimeout: (ms: number) => {
      now += ms;
      if (now > 12_000) throw new Error("unbounded wait in select");
    },
    mouse: { move: (x: number, y: number) => moves.push([x, y]), down() {}, up() {} },
  } as unknown as Page;
  const clock = spyOn(Date, "now").mockImplementation(() => now);
  try {
    Object.assign(globalThis, { document: w.document, NodeFilter: w.NodeFilter, innerHeight: 480 });
    await check(page, moves);
  } finally {
    clock.mockRestore();
    Object.assign(globalThis, old);
    await w.happyDOM.close();
  }
}

for (const top of [905, null]) test(`select ignores ${top === null ? "an image in a parked slab" : "a lazy picture below the words"}`, () =>
  reader({ top }, async (page, moves) => {
    await select(page, "predefined code paths");
    expect(moves).toEqual([[201, 217], [119, 245]]);
  }));

test("select waits for a picture above the words and drags only at their settled position (F888)", () =>
  reader({ top: 50, lands: 400 }, async (page, moves) => {
    await select(page, "predefined code paths");
    expect(moves).toEqual([[201, 317], [119, 345]]);
  }));

test("select names a stuck picture above the words and never presses", () =>
  reader({ top: 50 }, async (page, moves) => {
    await expect(select(page, "predefined code paths")).rejects.toThrow(/picture.*predefined code paths/);
    expect(moves).toEqual([]);
  }));

test("select gives up without pressing when the last line keeps moving", () =>
  reader({ top: 1200, moving: true }, async (page, moves) => {
    await expect(select(page, "predefined code paths")).rejects.toThrow(/predefined code paths.*settle/);
    expect(moves).toEqual([]);
  }));

test("select still fails on absent words without guessing a nearby target (F913)", () =>
  reader({}, async (page, moves) => {
    await expect(select(page, "other words")).rejects.toThrow(/other words.*not in the reader/);
    expect(moves).toEqual([]);
  }));
