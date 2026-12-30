// VITE_PHONE=1 bun codex-out/check-parity/cedar-shows.ts
// [F2835, F3224] A tap outside a progress explanation must dismiss only that explanation.
import { strict as assert } from "node:assert";
import { createRequire } from "node:module";
const fromApp = createRequire(new URL("../../apps/desktop/package.json", import.meta.url));
process.env.VITE_PHONE = "1";
const { Window } = fromApp("happy-dom");
const w = new Window({ width: 390, height: 844 });
w.document.write("<!doctype html><html><body></body></html>");
for (const key of "window document localStorage navigator CSS Event MouseEvent PointerEvent KeyboardEvent CustomEvent Element HTMLInputElement HTMLButtonElement HTMLElement Node NodeFilter MutationObserver IntersectionObserver ResizeObserver getComputedStyle requestAnimationFrame cancelAnimationFrame dispatchEvent addEventListener removeEventListener matchMedia innerHeight innerWidth".split(" ")) {
  const v = w[key];
  if (v !== undefined) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value: /^[a-z]/.test(key) && typeof v === "function" ? v.bind(w) : v });
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { act, createElement: h } = fromApp("react");
const { createRoot } = fromApp("react-dom/client");
const { PHONE } = await import("../../apps/desktop/src/ore");
const { ShownCounts } = await import("../../apps/desktop/src/Shown");
const { RecallMenu } = await import("../../apps/desktop/src/skill/RecallMenu");
const { HintProvider } = await import("../../apps/desktop/src/Hint");
assert(PHONE);
const host = document.body.appendChild(document.createElement("div"));
const root = createRoot(host);
let opened = 0;
const tap = async (el: HTMLElement) => {
  assert(el);
  for (const type of ["pointerdown", "pointerup", "click"]) {
    await act(async () => {
      el.dispatchEvent(new w.PointerEvent(type, { pointerType: "touch", bubbles: true, cancelable: true, composed: true }));
    });
  }
};
async function outside(trigger: string, panel: string) {
  const start = opened;
  await tap(host.querySelector(trigger)!);
  await act(async () => { await Bun.sleep(20); });
  assert(document.querySelector(panel), "Popover must open first: " + panel);
  await tap(host.querySelector("#reading")!);
  await act(async () => { await Bun.sleep(20); });
  const result = { dismissed: !document.querySelector(panel), readingOpens: opened - start };
  await tap(host.querySelector("#reading")!);
  assert.equal(opened - start, result.readingOpens + 1, "A second tap must still work");
  return result;
}
try {
  await act(async () => root.render(h(HintProvider, null,
    h(RecallMenu, { skill: { id: "s", name: "Skill", goal: "Recall" }, parts: [], drawings: [], recalls: new Map(), onPart() {}, onWhole() {} }),
    h(ShownCounts, { value: { explained: 2, applied: 0, used: 0, habit: 0 } }),
    h("button", { id: "reading", onClick: () => { opened++; } }, "Reading")
  )));
  const recall = await outside(".desk-recall", ".desk-recall-pop");
  const explained = await outside(".shown-count", ".shown-info");
  console.log({ recall, explained });
  assert.deepEqual(recall, { dismissed: true, readingOpens: 0 });
  assert.deepEqual(explained, recall, "The iPhone tap dismissing Explained also activated Reading");
} finally {
  await act(async () => root.unmount());
  await w.happyDOM.close();
}
