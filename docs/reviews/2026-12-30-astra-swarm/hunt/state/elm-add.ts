// bun codex-out/state/elm-add.ts
import assert from "node:assert/strict";
const dep = (s: string) => import(Bun.resolveSync(s, import.meta.dir + "/../../apps/desktop"));
const { Window } = await dep("happy-dom");
const w = new Window();
for (const k of ["window", "document", "HTMLElement", "HTMLTextAreaElement", "Element", "Node", "CustomEvent", "Event",
  "navigator", "CSS", "localStorage", "MutationObserver", "ResizeObserver", "getComputedStyle", "requestAnimationFrame",
  "cancelAnimationFrame", "addEventListener", "removeEventListener", "matchMedia"]) {
  const v = w[k];
  Object.defineProperty(globalThis, k, { configurable: true, writable: true,
    value: typeof v === "function" && /^[a-z]/.test(k) ? v.bind(w) : v });
}
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const { createElement: h, act } = await dep("react");
const { createRoot } = await dep("react-dom/client");
const { AddTry } = await import("../../apps/desktop/src/Forge");
const { HintProvider } = await import("../../apps/desktop/src/Hint");
const { flushKept } = await import("../../apps/desktop/src/util");
const slot = document.createElement("div");
document.body.append(slot);
const app = createRoot(slot);
try {
  let finish!: (ok: boolean) => void;
  const sent: string[] = [];
  const onAdd = (plan: string) => { sent.push(plan); return new Promise<boolean>(res => finish = res); };
  const open = () => act(async () => app.render(h(HintProvider, null, h(AddTry, { skill: "writing", onAdd, onClose() {} }))));
  const close = () => act(async () => app.render(null));
  const field = () => slot.querySelector("textarea")!;
  const type = (text: string) => act(async () => {
    Object.getOwnPropertyDescriptor(w.HTMLTextAreaElement.prototype, "value")!.set!.call(field(), text);
    field().dispatchEvent(new w.Event("input", { bubbles: true }));
  });
  await open();
  await type("Original draft");
  await act(async () => slot.querySelector("button")!.click());
  assert.deepEqual(sent, ["Original draft"]);
  await type("Corrected draft");
  await act(async () => { finish(false); });
  console.log("Still in the field after the failure", field().value);
  assert.equal(field().value, "Corrected draft");
  await close();
  await flushKept();
  console.log("Stored", localStorage.getItem("ore.try-add-drafts"));
  await open();
  assert.equal(field().value, "Corrected draft", "Reopening Add must keep the latest words");
} finally {
  await act(async () => app.unmount());
  await w.happyDOM.close();
}
