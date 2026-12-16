import { afterAll, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import type { Skill } from "../src/ore";

// The actual plan, command bridge, and window history. A write and the list read
// it starts can each finish after another edit or after the skill has reopened.
const w = new Window();
const g = globalThis as Record<string, unknown>;
const globals = ["window", "document", "HTMLElement", "Element", "Node", "MutationObserver", "ResizeObserver", "getComputedStyle",
  "navigator", "HTMLTextAreaElement", "localStorage", "addEventListener", "removeEventListener", "requestAnimationFrame",
  "cancelAnimationFrame", "matchMedia", "IS_REACT_ACT_ENVIRONMENT"];
const previous = globals.map(k => Object.getOwnPropertyDescriptor(g, k));
for (const k of globals) {
  const v = (w as unknown as Record<string, unknown>)[k];
  Object.defineProperty(g, k, { configurable: true, writable: true,
    value: k === "IS_REACT_ACT_ENVIRONMENT" ? true : typeof v === "function" && /^[a-z]/.test(k) ? v.bind(w) : v });
}
afterAll(async () => {
  await w.happyDOM.close();
  globals.forEach((k, i) => previous[i] ? Object.defineProperty(g, k, previous[i]!) : delete g[k]);
});
const { createRoot } = await import("react-dom/client");
const { TooltipProvider } = await import("@radix-ui/react-tooltip");
const { useToast } = await import("../src/Toast");
const { TryPage, useTries } = await import("../src/Forge");

async function editor() {
  const id = crypto.randomUUID();
  const skill = { id: "learning", name: "Learning" } as Skill;
  let plan = { id, item: "book", note: "Original", status: "open", active: true, point: true, rev: 1 };
  const writes: string[] = [];
  const pending = new Map<string, Promise<void>>();
  const hold = (cmd: "try" | "tries") => {
    const { promise, resolve, reject } = Promise.withResolvers<void>();
    expect(pending.has(cmd)).toBe(false);
    pending.set(cmd, promise);
    return async (fail = false) => act(async () => {
      expect(pending.get(cmd)).not.toBe(promise);
      if (fail) reject("Disk full");
      else resolve();
    });
  };
  Object.assign(w, { __TAURI_INTERNALS__: { invoke: async (_: string, { args }: { args: string[] }) => {
    const cmd = args[0]!;
    const next = pending.get(cmd);
    pending.delete(cmd);
    if (cmd === "tries") {
      const snapshot = plan;
      await next;
      return { tries: [snapshot], warning: null };
    }
    if (cmd === "try") {
      const note = args.find(a => a.startsWith("--plan="))!.slice(7);
      await next;
      writes.push(note);
      return plan = { ...plan, rev: plan.rev + 1, note };
    }
    return [];
  } } });
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  let toasts!: ReturnType<typeof useToast>;
  function Page() {
    const tries = useTries(skill.id, toasts.notify, id);
    const t = tries.open;
    return t && <TryPage skill={skill} t={t} tries={tries} onSub={() => {}} onPassage={() => {}} onReview={() => {}} />;
  }
  function Host({ turn }: { turn: number }) {
    toasts = useToast();
    return <TooltipProvider><Page key={turn} />{toasts.view}</TooltipProvider>;
  }
  let turn = 0;
  const open = () => act(async () => root.render(<Host turn={++turn} />));
  await open();
  const field = () => host.querySelectorAll<HTMLTextAreaElement>(".plan-line textarea")[1]!;
  const type = (value: string) => act(async () => {
    field().focus();
    Object.getOwnPropertyDescriptor(w.HTMLTextAreaElement.prototype, "value")!.set!.call(field(), value);
    field().dispatchEvent(new w.Event("input", { bubbles: true }) as never);
  });
  const save = async (value: string) => {
    await type(value);
    await act(async () => { field().dispatchEvent(new w.KeyboardEvent("keydown", { key: "Enter", bubbles: true }) as never); });
  };
  const close = async () => {
    await act(async () => root.unmount());
    host.remove();
  };
  return { open, close, hold, writes, type, save, field,
    undo: () => act(async () => toasts.undo()), redo: () => act(async () => toasts.redo()) };
}

for (const next of ["Second", "Original"]) test(`Undo during a plan refresh restores the last successful edit before ${next}`, async () => {
  const e = await editor();
  try {
    const read = e.hold("tries");
    await e.save("First");
    await e.save(next);
    await e.undo();
    expect(e.writes).toEqual(["First", next, "First"]);
    await read();
    expect(e.field().value).toBe("First");
    await e.redo();
    expect(e.writes.at(-1)).toBe(next);
  } finally { await e.close(); }
});

test("a failed second save keeps the next plan draft through the first refresh", async () => {
  const e = await editor();
  try {
    const read = e.hold("tries");
    await e.save("First");
    const fail = e.hold("try");
    await e.save("Second");
    await fail(true);
    await e.type("Third");
    await read();
    expect(e.writes).toEqual(["First"]);
    expect(e.field().value).toBe("Third");
    await e.open();
    expect(e.field().value).toBe("Third");
    await e.save("Third");
    await e.undo();
    expect(e.writes).toEqual(["First", "Third", "First"]);
  } finally { await e.close(); }
});

test("continuing a draft on a reopened plan survives the old editor's write and the new editor's read", async () => {
  const e = await editor();
  try {
    const write = e.hold("try");
    await e.save("First");
    await e.open();
    await e.type("Another");
    const read = e.hold("tries");
    await write();
    await e.type("Another word");
    await read();
    expect(e.writes).toEqual(["First"]);
    expect(e.field().value).toBe("Another word");
    expect(document.activeElement).toBe(e.field());
    await e.open();
    expect(e.field().value).toBe("Another word");
  } finally { await e.close(); }
});

test("a failed list refresh leaves the saved edit available to Undo", async () => {
  const e = await editor();
  try {
    const read = e.hold("tries");
    await e.save("First");
    await read(true);
    await e.save("Second");
    await e.undo();
    expect(e.writes).toEqual(["First", "Second", "First"]);
    expect(e.field().value).toBe("First");
  } finally { await e.close(); }
});

for (const reject of [false, true]) test(`a queued plan save keeps the next draft and Undo after the previous write ${reject ? "fails" : "lands"}`, async () => {
  const e = await editor();
  try {
    const first = e.hold("try");
    await e.save("First");
    const second = e.hold("try");
    await e.save("Second");
    await e.type("Third");
    await first(reject);
    expect(e.field().value).toBe("Third");
    await second(!reject);
    expect(e.field().value).toBe("Third");
    await e.open();
    expect(e.field().value).toBe("Third");
    await e.save("Third");
    await e.undo();
    const saved = reject ? "Second" : "First";
    expect(e.writes).toEqual([saved, "Third", saved]);
    await e.undo();
    expect(e.writes.at(-1)).toBe("Original");
  } finally { await e.close(); }
});
