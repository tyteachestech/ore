// What a rating showed leaves on its own, but never while he looks at it: its hover says how long the memory should
// stay strong (D479). MomentChip runs headless.
import { afterAll, expect, jest, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";

const w = new Window();
w.document.write("<!doctype html><html><body></body></html>");
const g = globalThis as Record<string, unknown>;
const globals = ["window", "document", "HTMLElement", "Element", "Node", "MutationObserver", "ResizeObserver", "getComputedStyle",
  "navigator", "localStorage", "addEventListener", "removeEventListener", "requestAnimationFrame", "cancelAnimationFrame", "matchMedia", "CustomEvent", "Event", "KeyboardEvent"];
const prior = globals.map((k) => Object.getOwnPropertyDescriptor(g, k));
for (const k of globals) {
  const v = (w as unknown as Record<string, unknown>)[k];
  Object.defineProperty(g, k, { configurable: true, writable: true, value: typeof v === "function" && /^[a-z]/.test(k) ? v.bind(w) : v });
}
g.IS_REACT_ACT_ENVIRONMENT = true;
afterAll(async () => {
  jest.useRealTimers();
  await w.happyDOM.close();
  globals.forEach((k, i) => (prior[i] ? Object.defineProperty(g, k, prior[i]!) : delete g[k]));
});
const { createRoot } = await import("react-dom/client");
const { MomentChip } = await import("../src/Timeline");
const { TooltipProvider } = await import("@radix-ui/react-tooltip");

const moment = { kind: "held" as const, line: "+3 months", total: "Strong for about 4 months", decay: -0.1542,
  reviews: [1, 15].map((d, i) => ({ ts: new Date(2026, 10, d).toISOString(), rating: 3 as const, strong: [14, 121][i]! })) };

test("the chip leaves by itself, and waits while the pointer is on it", async () => {
  jest.useFakeTimers();
  let gone = 0;
  const box = document.body.appendChild(document.createElement("div"));
  const root = createRoot(box);
  await act(async () => root.render(<TooltipProvider><MomentChip moment={moment} short={false} onGone={() => gone++} /></TooltipProvider>));
  const chip = box.querySelector(".review-moment")!;
  expect(chip.querySelector(".moment-why")!.textContent).toBe("+3 months");
  const point = (type: string) => act(async () => void chip.dispatchEvent(new w.PointerEvent(type, { bubbles: true, pointerType: "mouse" }) as unknown as Event));
  await act(async () => void jest.advanceTimersByTime(2000));
  await point("pointerover");
  await act(async () => void jest.advanceTimersByTime(20_000));
  expect(gone).toBe(0);
  await point("pointerout");
  await act(async () => void jest.advanceTimersByTime(3400));
  expect([gone, chip.hasAttribute("data-leaving")]).toEqual([0, true]);
  await act(async () => void jest.advanceTimersByTime(200));
  expect(gone).toBe(1);
  await act(async () => root.unmount());
});
