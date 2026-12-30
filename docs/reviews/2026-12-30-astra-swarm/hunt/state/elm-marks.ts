// Run with bun codex-out/state/elm-marks.ts. Only heading geometry is synthetic.
import { noteParts } from "../../packages/core/src/note-parts";
import assert from "node:assert/strict";

const dep = (s: string) => import(Bun.resolveSync(s, import.meta.dir + "/../../apps/desktop"));
const { Window } = await dep("happy-dom");
const w = new Window();
for (const k of ["window", "document", "HTMLElement", "Element", "Node", "navigator", "CSS", "localStorage",
  "MutationObserver", "ResizeObserver", "getComputedStyle", "requestAnimationFrame", "cancelAnimationFrame",
  "addEventListener", "removeEventListener", "matchMedia"]) {
  const v = w[k];
  Object.defineProperty(globalThis, k, { configurable: true, writable: true,
    value: typeof v === "function" && /^[a-z]/.test(k) ? v.bind(w) : v });
}
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const { createElement: h, act } = await dep("react");
const { createRoot } = await dep("react-dom/client");
const { RecallMarks } = await import("../../apps/desktop/src/SkillPage");
const { HintProvider } = await import("../../apps/desktop/src/Hint");
const box = document.createElement("section");
box.className = "skill-note";
box.innerHTML = '<div class="note-editor"><h2>First</h2><p>A line.</p><h2>Second</h2><p>Another line.</p></div>';
const slot = document.createElement("div");
box.append(slot);
document.body.append(box);
for (const el of [box, ...box.querySelectorAll("h2")]) {
  el.getBoundingClientRect = () => new w.DOMRect(0, 10, 180, 20);
}
Object.getPrototypeOf(document.createRange()).getClientRects = () => [new w.DOMRect(0, 10, 60, 20)];
const host = { current: box };
const root = createRoot(slot);
const render = async (text: string) => {
  const props = { host, parts: noteParts(text), onRecall() {} };
  await act(async () => root.render(h(HintProvider, null, h(RecallMarks, props))));
  await act(async () => { await Bun.sleep(30); });
};
try {
  await render("## First\n\nA line.\n\n## Second\n\nAnother line.");
  assert.equal(slot.querySelectorAll(".part-recall-mark").length, 2);
  // The editor changes before it reports the new Markdown. Even if MutationObserver
  // has run in between, Second is still part 1 in the old parts list.
  await act(async () => {
    box.querySelector("h2")!.remove();
    box.querySelector("p")!.remove();
    await Bun.sleep(220);
  });
  console.log("Index before the edited text lands", slot.querySelector('[aria-label="Recall Second from memory"]')?.getAttribute("data-part"));
  await render("## Second\n\nAnother line.");
  assert.equal(slot.querySelectorAll(".part-recall-mark").length, 1);
  assert.equal(slot.querySelector(".part-recall-mark")?.getAttribute("aria-label"), "Recall Second from memory");
} finally {
  await act(async () => root.unmount());
  await w.happyDOM.close();
}
