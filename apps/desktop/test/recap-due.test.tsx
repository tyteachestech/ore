import { afterAll, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import type { Skill } from "../src/ore";

// F2300: the recap after Recall or Ten minutes offered "Review only <skill>'s exercises · Its exercises that are
// due." with nothing due, and the press opened "All caught up". It reads the skill's due count first.
const w = new Window();
const g = globalThis as Record<string, unknown>;
const globals = ["window", "document", "HTMLElement", "Element", "Node", "MutationObserver", "ResizeObserver", "getComputedStyle",
  "navigator", "localStorage", "addEventListener", "removeEventListener", "requestAnimationFrame", "cancelAnimationFrame", "matchMedia", "IS_REACT_ACT_ENVIRONMENT"];
const previous = globals.map((k) => Object.getOwnPropertyDescriptor(g, k));
for (const k of globals) {
  const v = (w as unknown as Record<string, unknown>)[k];
  Object.defineProperty(g, k, { configurable: true, writable: true,
    value: k === "IS_REACT_ACT_ENVIRONMENT" ? true : typeof v === "function" && /^[a-z]/.test(k) ? v.bind(w) : v });
}
afterAll(async () => {
  await w.happyDOM.close();
  globals.forEach((k, i) => (previous[i] ? Object.defineProperty(g, k, previous[i]!) : delete g[k]));
});
const { createRoot } = await import("react-dom/client");
const { TooltipProvider } = await import("@radix-ui/react-tooltip");
const { RecallRecap, newRun } = await import("../src/PartRecall");

async function recap(due: number) {
  Object.assign(w, { __TAURI_INTERNALS__: { invoke: async (_: string, { args }: { args: string[] }) =>
    args[0] === "today" ? { skills: [{ skill: "story", due }], no_skill_due: 0 } : [] } });
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const skill = { id: "story", name: "Storytelling" } as Skill;
  await act(async () => root.render(<TooltipProvider><RecallRecap skill={skill} run={{ ...newRun(), recalled: ["Hooks"] }} onReview={() => {}} onOpenSource={() => {}} onClose={() => {}} /></TooltipProvider>));
  await act(async () => void (await Bun.sleep(20)));
  const choices = [...host.querySelectorAll(".recap-choice")].map((b) => b.textContent ?? "");
  await act(async () => root.unmount());
  host.remove();
  return choices;
}

test("the recap offers Review only a skill's exercises when some are due, and not when none are (F2300)", async () => {
  expect((await recap(0)).some((c) => c.startsWith("Review only"))).toBe(false);
  const due = (await recap(3)).find((c) => c.startsWith("Review only"));
  expect(due).toContain("3 due");
});

test("the recap keeps the keys when Review, its first choice, goes away with nothing due (F2300)", async () => {
  let answer = (_: unknown) => {};
  Object.assign(w, { __TAURI_INTERNALS__: { invoke: () => new Promise((r) => (answer = r)) } });
  localStorage.clear();
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const skill = { id: "none-due", name: "Storytelling" } as Skill;
  await act(async () => root.render(<TooltipProvider><RecallRecap skill={skill} run={newRun()} onReview={() => {}} onOpenSource={() => {}} onClose={() => {}} /></TooltipProvider>));
  expect(document.activeElement?.textContent).toContain("Review only");
  await act(async () => (answer({ skills: [{ skill: "none-due", due: 0 }], no_skill_due: 0 }), await Bun.sleep(5)));
  expect(document.activeElement?.textContent).toBe("Back to the note");
  await act(async () => root.unmount());
  host.remove();
});
