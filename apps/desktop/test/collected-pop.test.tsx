import { afterAll, expect, jest, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import type { Annotation } from "../src/ore";

const w = new Window();
w.document.write("<!doctype html><html><body></body></html>");
const g = globalThis as Record<string, unknown>;
const globals = ["window", "document", "HTMLElement", "Element", "Node", "MutationObserver", "ResizeObserver", "getComputedStyle",
  "navigator", "localStorage", "addEventListener", "removeEventListener", "requestAnimationFrame", "cancelAnimationFrame", "matchMedia", "CustomEvent", "Event", "KeyboardEvent", "IS_REACT_ACT_ENVIRONMENT"];
const prior = globals.map((k) => Object.getOwnPropertyDescriptor(g, k));
for (const k of globals) {
  const v = (w as unknown as Record<string, unknown>)[k];
  Object.defineProperty(g, k, { configurable: true, writable: true, value: k === "IS_REACT_ACT_ENVIRONMENT" ? true : typeof v === "function" && /^[a-z]/.test(k) ? v.bind(w) : v });
}
afterAll(async () => {
  await w.happyDOM.close();
  globals.forEach((k, i) => (prior[i] ? Object.defineProperty(g, k, prior[i]!) : delete g[k]));
});
const { createRoot } = await import("react-dom/client");
const { Collected } = await import("../src/Collected");
const { TooltipProvider } = await import("@radix-ui/react-tooltip");

for (const fit of ["all", "one"] as const) test(`Collected (${fit}) keeps the focused button through repeated +1 and expiry`, async () => {
  jest.useFakeTimers();
  const box = document.body.appendChild(document.createElement("div"));
  const root = createRoot(box);
  const opens: (string | undefined)[] = [];
  const show = (n: number) => {
    const anns = Array.from({ length: n }, (_, i) => ({ id: String(i), intent: "card" } as Annotation));
    return act(async () => root.render(<TooltipProvider>
      <Collected ready anns={anns} rectOf={() => undefined} fit={fit} onOpen={(kind) => opens.push(kind)} />
    </TooltipProvider>));
  };
  try {
    await show(1);
    await show(2);
    const button = box.querySelector("button")!;
    const plus = button.querySelector(".plus");
    expect(plus !== null).toBe(true);
    await act(async () => button.focus());
    await show(3);
    expect(box.querySelector(".plus") !== plus).toBe(true);
    await act(async () => void jest.advanceTimersByTime(1800));
    expect(box.querySelector(".plus")).toBeNull();
    expect(button.isConnected && document.activeElement === button).toBe(true);
    expect(button.getAttribute("aria-label")).toBe(fit === "one" ? "3 collected" : "3 Key points");
    button.click();
    expect(opens).toEqual([fit === "one" ? undefined : "card"]);
  } finally {
    await act(async () => root.unmount());
    box.remove();
    jest.useRealTimers();
  }
});
