import { expect, test } from "bun:test";
import { act } from "react";
import { FindBar, viewOf } from "../src/Find";
import { HintProvider } from "../src/Hint";
import { withRoot } from "./fixtures/root";

const bar = (html: string, query: string, check: (t: { slot: HTMLElement; jumps: () => number; doc: HTMLElement; input: HTMLInputElement; count: () => string | null | undefined; closed: () => number; press: (key: string, more?: object) => Promise<boolean> }) => Promise<void>, late = false) =>
  withRoot(async (w, slot, root) => {
    Object.assign(globalThis, { NodeFilter: w.NodeFilter, Range: w.Range });
    // Painting is the browser's: happy-dom has no highlights to paint.
    Object.assign(CSS, { highlights: new Map() });
    Object.assign(globalThis, { Highlight: class extends Set { constructor(...ranges: Range[]) { super(ranges); } } });
    const doc = document.createElement("article");
    doc.innerHTML = html;
    document.body.append(doc);
    let closed = 0;
    let jumps = 0;
    await act(async () => root.render(<HintProvider><FindBar roots={() => [doc]} scope="source" within={doc} late={late} query={query} onQuery={() => {}} focus={0} onClose={() => closed++} onJump={() => jumps++} /></HintProvider>));
    const input = slot.querySelector("input")!;
    await check({
      slot, doc, input, closed: () => closed, jumps: () => jumps, count: () => slot.querySelector(".find-count")?.textContent,
      press: async (key, more = {}) => {
        let kept = true;
        await act(async () => { kept = input.dispatchEvent(new window.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...more })); });
        return kept;
      },
    });
  });

test("choosing Japanese text in Find is the keyboard's: its arrows, Return and Esc neither step nor close", () =>
  bar("<p>記憶 記憶 記憶</p>", "記憶", async ({ press, count, closed }) => {
    expect(count()).toBe("1/3");
    expect(await press("ArrowDown", { isComposing: true })).toBe(true);
    expect(await press("Enter", { keyCode: 229 })).toBe(true);
    expect(await press("Escape", { isComposing: true })).toBe(true);
    expect([count(), closed()]).toEqual(["1/3", 0]);
    await press("Enter");
    expect(count()).toBe("2/3");
    await press("Escape");
    expect(closed()).toBe(1);
  }));

test("a search result in a note still loading is gone to when its words arrive, once; words typed in Find and then in the text are not", async () => {
  const write = (doc: HTMLElement, html: string) => act(async () => { doc.innerHTML = html; await Bun.sleep(160); });
  await bar("<p></p>", "recall", async ({ doc, count, jumps }) => {
    expect([count(), jumps()]).toEqual(["Not found", 0]);
    await write(doc, "<p>Spacing helps recall.</p>");
    expect([count(), jumps()]).toEqual(["1/1", 1]);
    await write(doc, "<p>Spacing helps recall. So does recall.</p>");
    expect([count(), jumps()]).toEqual(["1/2", 1]);
  }, true);
  await bar("<p></p>", "recall", async ({ doc, count, jumps }) => {
    await write(doc, "<p>Spacing helps recall.</p>");
    expect([count(), jumps()]).toEqual(["1/1", 0]);
  });
});

test("a match is shown above a recording's player at the iPhone's foot, and below a video's at the top", () =>
  withRoot(async () => {
    const pane = document.createElement("div");
    pane.innerHTML = `<div class="player-pin"></div>`;
    const at = (el: Element, top: number, bottom: number) => (el.getBoundingClientRect = () => ({ top, bottom, left: 0, right: 390, width: 390, height: bottom - top }) as DOMRect);
    at(pane, 50, 844);
    const pin = pane.firstElementChild!;
    at(pin, 700, 772);
    expect(viewOf(pane)).toEqual({ top: 50, bottom: 700 });
    at(pin, 50, 270);
    expect(viewOf(pane)).toEqual({ top: 270, bottom: 844 });
    at(pin, 0, 0); // put away
    expect(viewOf(pane)).toEqual({ top: 50, bottom: 844 });
  }));
