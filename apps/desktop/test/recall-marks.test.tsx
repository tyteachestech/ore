import { afterAll, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { noteParts } from "../../../packages/core/src/note-parts";

const w = new Window();
const g = globalThis as Record<string, unknown>;
const KEYS = ["window", "document", "HTMLElement", "Element", "Node", "MutationObserver", "ResizeObserver", "getComputedStyle", "requestAnimationFrame", "cancelAnimationFrame", "matchMedia", "localStorage", "navigator", "IS_REACT_ACT_ENVIRONMENT"] as const;
// Put back what was there, so the browser stand-ins don't leak into the test files run after this one.
const prior = Object.fromEntries(KEYS.map((k) => [k, g[k]]));
afterAll(() => KEYS.forEach((k) => (g[k] = prior[k])));
for (const k of KEYS.slice(0, -1)) {
  const v = (w as unknown as Record<string, unknown>)[k];
  g[k] = typeof v === "function" && /^[a-z]/.test(k) ? (v as (...a: unknown[]) => unknown).bind(w) : v;
}
g.IS_REACT_ACT_ENVIRONMENT = true;
const { createRoot } = await import("react-dom/client");
const { RecallMarks } = await import("../src/SkillPage");
const { HintProvider } = await import("../src/Hint");

test("deleting a part of the note leaves the next one its Recall, and the page standing", async () => {
  const box = document.createElement("section");
  box.className = "skill-note";
  box.innerHTML = '<div class="note-editor"><h2>First</h2><p>A line.</p><h2>Second</h2><p>Another line.</p></div>';
  const slot = document.createElement("div");
  box.append(slot);
  document.body.append(box);
  const at = (width: number) => new w.DOMRect(0, 10, width, 20) as unknown as DOMRect;
  for (const el of [box, ...box.querySelectorAll("h2")]) el.getBoundingClientRect = () => at(180);
  Object.getPrototypeOf(document.createRange()).getClientRects = () => [at(60)];
  const host = { current: box };
  const root = createRoot(slot);
  const show = async (text: string) => {
    await act(async () => root.render(<HintProvider><RecallMarks host={host} parts={noteParts(text)} onRecall={() => {}} /></HintProvider>));
    await act(async () => Bun.sleep(30));
    return [...slot.querySelectorAll(".part-recall-mark")].map((b) => b.getAttribute("aria-label"));
  };
  expect(await show("## First\n\nA line.\n\n## Second\n\nAnother line.")).toEqual(["Recall First from memory", "Recall Second from memory"]);
  box.querySelector("h2")!.remove();
  box.querySelector("p")!.remove();
  expect(await show("## Second\n\nAnother line.")).toEqual(["Recall Second from memory"]);
  await act(async () => root.unmount());
});
