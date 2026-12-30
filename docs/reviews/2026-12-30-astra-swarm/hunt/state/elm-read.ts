// bun codex-out/state/elm-read.ts
import assert from "node:assert/strict";
import type { Item } from "../../apps/desktop/src/ore";
const { Window } = await import(Bun.resolveSync("happy-dom", import.meta.dir + "/../../apps/desktop"));
const w = new Window();
for (const k of ["window", "document", "HTMLElement", "Element", "Node", "CustomEvent", "navigator", "CSS", "localStorage",
  "MutationObserver", "ResizeObserver", "getComputedStyle", "requestAnimationFrame", "cancelAnimationFrame",
  "dispatchEvent", "addEventListener", "removeEventListener", "matchMedia"]) {
  const v = w[k];
  Object.defineProperty(globalThis, k, { configurable: true, writable: true,
    value: typeof v === "function" && /^[a-z]/.test(k) ? v.bind(w) : v });
}
try {
  const { continueReading } = await import("../../apps/desktop/src/Home");
  const { readOn } = await import("../../apps/desktop/src/skill/Strip");
  const { inListOrder } = await import("../../apps/desktop/src/ore");
  const { takePlaces } = await import("../../apps/desktop/src/places");
  const at = (day: number) => "2026-12-" + day + "T01:00:00.000Z";
  const items = ["A", "B"].map((id, i) => ({
    id, status: "reading", skills: ["writing"], captured_at: at(15), opened_at: at(20 + i)
  })) as Item[];
  const shown = () => ({ home: continueReading(items)[0]?.id, skill: readOn(inListOrder(items))?.id });
  assert.deepEqual(shown(), { home: "B", skill: "B" });
  // The first article stayed open on the other device. Read further in it after B.
  takePlaces([{ id: "A", at: at(22), pos: 0.6, place: "para:0.5" }]);
  console.log("After reading A on the other device", shown());
  assert.deepEqual(shown(), { home: "A", skill: "A" });
} finally {
  await w.happyDOM.close();
}
