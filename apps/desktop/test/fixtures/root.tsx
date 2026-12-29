import { Window } from "happy-dom";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { lastToday, rememberToday } from "../../src/ReviewPick";

/** Runs `check` with a page of its own and a React root in it, and puts the globals back after. */
export async function withRoot(check: (w: Window, slot: HTMLDivElement, root: ReturnType<typeof createRoot>) => Promise<void>) {
  const w = new Window();
  const globals = [
    "window", "document", "Event", "CustomEvent", "HTMLElement", "HTMLFormElement", "Element", "Node", "navigator", "localStorage", "CSS", "ResizeObserver", "MutationObserver",
    "getComputedStyle", "addEventListener", "removeEventListener", "requestAnimationFrame", "cancelAnimationFrame",
    "matchMedia", "IS_REACT_ACT_ENVIRONMENT",
  ] as const;
  const g = globalThis as Record<string, unknown>;
  const previous = globals.map((key) => Object.getOwnPropertyDescriptor(g, key));
  for (const key of globals) {
    const value = (w as unknown as Record<string, unknown>)[key];
    Object.defineProperty(g, key, {
      configurable: true, writable: true,
      value: key === "IS_REACT_ACT_ENVIRONMENT" ? true : typeof value === "function" && /^[a-z]/.test(key) ? value.bind(w) : value,
    });
  }
  const remembered = lastToday();
  const slot = document.createElement("div");
  document.body.append(slot);
  const root = createRoot(slot);
  try {
    await check(w, slot, root);
  } finally {
    await act(async () => root.unmount());
    if (remembered) rememberToday(remembered);
    await w.happyDOM.close();
    globals.forEach((key, i) => {
      if (previous[i]) Object.defineProperty(g, key, previous[i]!);
      else delete g[key];
    });
  }
}
