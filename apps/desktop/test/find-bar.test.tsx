import { expect, test } from "bun:test";
import { act } from "react";
import { FindBar } from "../src/Find";
import { HintProvider } from "../src/Hint";
import { withRoot } from "./fixtures/root";

const bar = (html: string, query: string, check: (t: { doc: HTMLElement; input: HTMLInputElement; count: () => string | null | undefined; closed: () => number; press: (key: string, more?: object) => Promise<boolean> }) => Promise<void>) =>
  withRoot(async (w, slot, root) => {
    Object.assign(globalThis, { NodeFilter: w.NodeFilter, Range: w.Range });
    // Painting is the browser's: happy-dom has no highlights to paint.
    Object.assign(CSS, { highlights: new Map() });
    Object.assign(globalThis, { Highlight: class extends Set { constructor(...ranges: Range[]) { super(ranges); } } });
    const doc = document.createElement("article");
    doc.innerHTML = html;
    document.body.append(doc);
    let closed = 0;
    await act(async () => root.render(<HintProvider><FindBar roots={() => [doc]} scope="source" within={null} query={query} onQuery={() => {}} focus={0} onClose={() => closed++} /></HintProvider>));
    const input = slot.querySelector("input")!;
    await check({
      doc, input, closed: () => closed, count: () => slot.querySelector(".find-count")?.textContent,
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
