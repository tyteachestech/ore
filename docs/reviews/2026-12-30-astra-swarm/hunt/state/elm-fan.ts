// bun codex-out/state/elm-fan.ts
import assert from "node:assert/strict";
const dep = (s: string) => import(Bun.resolveSync(s, import.meta.dir + "/../../apps/desktop"));
const { Window } = await dep("happy-dom");
const w = new Window();
for (const k of ["window", "document", "HTMLElement", "HTMLInputElement", "Element", "Node", "NodeFilter", "CustomEvent", "Event", "DOMRect",
  "navigator", "CSS", "localStorage", "MutationObserver", "ResizeObserver", "IntersectionObserver", "getComputedStyle",
  "requestAnimationFrame", "cancelAnimationFrame", "addEventListener", "removeEventListener", "matchMedia"]) {
  const v = w[k];
  Object.defineProperty(globalThis, k, { configurable: true, writable: true,
    value: typeof v === "function" && /^[a-z]/.test(k) ? v.bind(w) : v });
}
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const { createElement: h, act } = await dep("react");
const { createRoot } = await dep("react-dom/client");
const { Home } = await import("../../apps/desktop/src/Home");
const { HintProvider } = await import("../../apps/desktop/src/Hint");
const { wakeOpenScreens } = await import("../../apps/desktop/src/util");
const slot = document.createElement("div");
document.body.append(slot);
const app = createRoot(slot);
try {
  const queue = [{ id: "a", question: "First question?" }, { id: "b", question: "Second question?" }];
  const skill = { id: "writing", name: "Writing", priority: "P2" };
  const calls: string[] = [];
  w.__TAURI_INTERNALS__ = { invoke: async (_: string, { args }: { args: string[] }) => {
    calls.push(args.join(" "));
    if (args[0] === "due") return queue.slice();
    if (args[0] !== "today") return [];
    return { goal_minutes: 10, goal_ms: 600000, active_ms: 0, counts: true, due: queue.length,
      estimate_ms: 60000, no_skill_due: 0, week: [], unreadable: [],
      skills: [{ skill: skill.id, due: queue.length, shown: { explained: 0, applied: 0, used: 0, habit: 0, history: [] } }] };
  }};
  const noop = () => {};
  const render = (reload: number, blocked = false) => act(async () => app.render(h(HintProvider, null, h(Home, {
    items: [], skills: [skill], reload, blocked, onReview: noop, onOpenSkill: noop, onOpenSource: noop, notify: noop,
  }))));
  const preview = async () => {
    await act(async () => { slot.querySelector<HTMLButtonElement>(".home-skill-name")!.focus(); });
    await act(async () => { await Bun.sleep(360); });
    return [...document.querySelectorAll(".skill-fan-q")].map(e => e.textContent);
  };
  await render(0);
  assert.deepEqual(await preview(), queue.map(q => q.question));
  await act(async () => { slot.querySelector<HTMLButtonElement>(".home-go")!.focus(); });
  await act(async () => { await Bun.sleep(200); });
  await render(0, true);
  queue.shift(); // one exercise reviewed; another is still due for this skill
  await render(1);
  await act(async () => { wakeOpenScreens(); });
  const shown = await preview();
  console.log({ calls, shown, due: queue.map(q => q.question) });
  assert.deepEqual(shown, queue.map(q => q.question), "Home's preview must match what is still due after Review");
} finally {
  await act(async () => app.unmount());
  await w.happyDOM.close();
}
