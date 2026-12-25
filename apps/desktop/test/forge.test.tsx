import { afterAll, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { PLAN_CHANGED } from "../../../packages/core/src/marks";
import type { Skill, Try } from "../src/ore";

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
const { Did, Forge, TryPage, useTries } = await import("../src/Forge");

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
      const expected = args.find(a => a.startsWith("--if-fields="))?.slice("--if-fields=".length);
      await next;
      if (expected && JSON.parse(expected).plan !== plan.note) throw PLAN_CHANGED;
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
    elsewhere(note: string) { plan = { ...plan, rev: plan.rev + 1, note }; },
    undo: () => act(async () => toasts.undo()), redo: () => act(async () => toasts.redo()) };
}

// F2025
for (const action of ["undo", "redo"] as const) test(`a superseded plan ${action} leaves the other window's edit and retires the step`, async () => {
  const e = await editor();
  try {
    await e.save("First");
    await e.save("Second");
    if (action === "redo") await e.undo();
    const before = [...e.writes];
    e.elsewhere("New plan");
    await e[action]();
    expect(e.writes).toEqual(before);
    expect(e.field().value).toBe("New plan");
    // If the old step stayed on top it could apply again after another edit.
    e.elsewhere("First");
    await e[action]();
    expect(e.writes).toEqual(action === "undo" ? [...before, "Original"] : before);
  } finally { await e.close(); }
});

// F2026
test("queued plan saves cannot replace an intervening edit after the first save fails", async () => {
  const e = await editor();
  try {
    const first = e.hold("try");
    await e.save("First");
    await e.save("Second");
    e.elsewhere("New plan");
    await first(true);
    expect(e.writes).toEqual([]);
    expect(e.field().value).toBe("Second");
    await e.undo();
    expect(e.writes).toEqual([]);
    await e.open();
    expect(e.field().value).toBe("New plan");
  } finally { await e.close(); }
});

// F2007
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

// F2008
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

// F2009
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

// A use recorded from Forge, Ten minutes or the start of Review. Only the
// window bridge is in memory. Each round is saved by the real command.
async function checkIn() {
  const { tempLibrary } = await import("../../../packages/core/test/helpers");
  const { addTry, listTries, markTried, planTry } = await import("../../../packages/core/src/tries");
  const { itemCommands } = await import("../../../packages/cli/src/cmd-items");
  const { parseArgs } = await import("node:util");
  const { writeUse } = await import("../src/Forge");
  const lib = await tempLibrary();
  const { tried } = await addTry(lib, { skill: "learning", plan: "Look away before explaining", when: "After reading" });
  const env = { ORE_LIBRARY: process.env.ORE_LIBRARY, ORE_NO_ENRICH: process.env.ORE_NO_ENRICH };
  process.env.ORE_LIBRARY = lib.root;
  process.env.ORE_NO_ENRICH = "1";
  const read = () => listTries(lib)[0]!;
  const bridge = Object.getOwnPropertyDescriptor(w, "__TAURI_INTERNALS__");
  let writes = 0;
  Object.assign(w, { __TAURI_INTERNALS__: { invoke: async (_: string, { args }: { args: string[] }) => {
    expect(args[0]).toBe("tried");
    const cmd = itemCommands.tried!;
    const parsed = parseArgs({ args: args.slice(1), options: cmd.options, allowPositionals: true });
    const result = await cmd.run(parsed.positionals, parsed.values);
    writes++;
    return result.data;
  } } });
  return {
    read, lib,
    saves: () => writes,
    local: (text: string, mine = false) => writeUse(read(), text, mine),
    other: (text: string, mine = false) => markTried(lib, tried.id, { reflection: text, again: !mine }),
    edit: (plan: string) => planTry(lib, tried.id, { plan }),
    close: () => {
      for (const [key, value] of Object.entries(env)) if (value === undefined) delete process.env[key]; else process.env[key] = value;
      if (bridge) Object.defineProperty(w, "__TAURI_INTERNALS__", bridge); else Reflect.deleteProperty(w, "__TAURI_INTERNALS__");
    },
  };
}

for (const mine of [false, true]) test(`Forge: Undo keeps a later ${mine ? "final reflection" : "use from another device"}`, async () => {
  const e = await checkIn();
  try {
    const use = e.local("Local example", mine);
    await use.run();
    await e.other("Later example", mine);
    const current = e.read();
    const fail = await use.undo().then(() => "", (err: Error) => err.message);
    expect(e.read()).toEqual(current);
    expect(fail).toMatch(/changed/);
  } finally { e.close(); }
});

test("Forge: undoing one use is one write and leaves a newer plan in place", async () => {
  const e = await checkIn();
  try {
    const use = e.local("A pause helped");
    await use.run();
    const first = e.read().uses;
    await e.edit("Draw a timeline");
    const revision = e.read().rev;
    await use.undo();
    expect(e.read()).toMatchObject({ note: "Draw a timeline", status: "open", rev: revision + 1 });
    expect(e.read().uses?.length ?? 0).toBe(0);
    expect(e.saves()).toBe(2);
    await use.run();
    expect(e.read()).toMatchObject({ note: "Draw a timeline", status: "open", uses: first });
    await use.undo();
    await e.other("My new example");
    const current = e.read();
    await expect(use.run()).rejects.toThrow(/changed/);
    expect(e.read()).toEqual(current);
  } finally { e.close(); }
});

test("Forge: a Redo queued behind a failed Undo cannot take the saved use away", async () => {
  const e = await checkIn();
  try {
    const step = e.local("I drew the scene");
    await step.run();
    const saved = e.read();
    const ok = Object.getOwnPropertyDescriptor(w, "__TAURI_INTERNALS__")!;
    Object.assign(w, { __TAURI_INTERNALS__: { invoke: async () => { throw new Error("No room left"); } } });
    await expect(step.undo()).rejects.toThrow("No room left");
    Object.defineProperty(w, "__TAURI_INTERNALS__", ok);
    await step.run();
    expect(e.read()).toEqual(saved);
    await step.undo();
    expect(e.read().uses?.length ?? 0).toBe(0);
  } finally { e.close(); }
});

test("Forge: two uses, a completion and background feedback survive Undo and Redo in order", async () => {
  const e = await checkIn();
  try {
    const { findAnnotation, reviseAnnotation } = await import("../../../packages/core/src/annotations");
    const first = e.local("It was a slow cut");
    await first.run();
    const second = e.local("I shortened the pause");
    await second.run();
    const mine = e.local("A short pause worked", true);
    await mine.run();
    const { item, annotation } = findAnnotation(e.lib, e.read().id);
    const line = { text: "The example sounds different now.", ai: { vendor: "fixture", model: "demo", prompt_version: "try-line@1" } };
    reviseAnnotation(item, annotation, { line });
    const saved = e.read();
    for (const step of [mine, second, first]) await step.undo();
    expect(e.read().uses?.length ?? 0).toBe(0);
    expect(e.read().status).toBe("open");
    await e.edit("Add another beat");
    for (const step of [first, second, mine]) await step.run();
    expect(e.read()).toMatchObject({ status: "done", done_at: saved.done_at, reflection: saved.reflection, line, uses: saved.uses, note: "Add another beat" });
  } finally { e.close(); }
});

test("Forge: saving from an older check-in keeps another device’s completion", async () => {
  const e = await checkIn();
  try {
    const stale = e.local("Not yet done");
    await e.other("Done on the phone", true);
    const current = e.read();
    await expect(stale.run()).rejects.toThrow(/changed/);
    expect(e.read()).toEqual(current);
  } finally { e.close(); }
});

async function formKey(field: HTMLTextAreaElement, key: string, state: Partial<KeyboardEvent> = {}) {
  const event = new w.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
  for (const [k, v] of Object.entries(state)) Object.defineProperty(event, k, { value: v });
  await act(async () => { field.dispatchEvent(event as never); });
  return event.defaultPrevented;
}

test("Forge: held Return and composition cannot report having used a plan", async () => {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const t = { id: crypto.randomUUID(), status: "open" } as Try;
  let uses = 0, exits = 0;
  try {
    await act(async () => root.render(<TooltipProvider><Did t={t} onClose={() => exits++}
      onSave={async () => { uses++; return true; }} /></TooltipProvider>));
    const field = host.querySelector("textarea")!;
    expect(await formKey(field, "Enter", { repeat: true })).toBe(true);
    expect(uses).toBe(0);
    expect(await formKey(field, "Enter", { shiftKey: true })).toBe(false);
    expect(await formKey(field, "Enter", { isComposing: true })).toBe(false);
    expect(await formKey(field, "Enter", { keyCode: 229 })).toBe(false);
    expect(await formKey(field, "Escape", { isComposing: true })).toBe(false);
    expect(uses).toBe(0);
    expect(exits).toBe(0);
    await formKey(field, "Enter");
    expect(uses).toBe(1);
    expect(exits).toBe(1);
  } finally { await act(async () => root.unmount()); host.remove(); }
});

test("Forge: composing in a plan keeps the draft and caret until Return confirms the whole line", async () => {
  const e = await editor();
  try {
    await e.type("Paus");
    expect(await formKey(e.field(), "Enter", { keyCode: 229 })).toBe(false);
    expect(await formKey(e.field(), "Escape", { isComposing: true })).toBe(false);
    await formKey(e.field(), "Enter", { repeat: true });
    expect(e.field()).toBe(document.activeElement as HTMLTextAreaElement);
    expect(e.field().value).toBe("Paus");
    expect(e.writes).toEqual([]);
    await e.save("Pause here");
    expect(e.writes).toEqual(["Pause here"]);
  } finally { await e.close(); }
});

async function addForm() {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const skill = { id: crypto.randomUUID(), name: "Editing" } as Skill;
  const pending = Promise.withResolvers<boolean>();
  const adds: string[][] = [];
  const tries = { ts: [], error: null, add: (plan: string, when: string) => {
    adds.push([plan, when]);
    return pending.promise;
  } } as unknown as ReturnType<typeof useTries>;
  await act(async () => root.render(<TooltipProvider><Forge skill={skill} tries={tries} onSub={() => {}} /></TooltipProvider>));
  const open = () => act(async () => { host.querySelector<HTMLButtonElement>(".forge-head button[aria-label='Add something to try']")!.click(); });
  const field = (line = 0) => host.querySelectorAll<HTMLTextAreaElement>(".forge-add textarea")[line]!;
  const type = (value: string, line = 0) => act(async () => {
    const f = field(line);
    f.focus();
    Object.getOwnPropertyDescriptor(w.HTMLTextAreaElement.prototype, "value")!.set!.call(f, value);
    f.dispatchEvent(new w.Event("input", { bubbles: true }) as never);
  });
  await open();
  return { field, type, open, adds,
    settle: (ok: boolean) => act(async () => pending.resolve(ok)),
    close: async () => { await act(async () => root.unmount()); host.remove(); },
  };
}

test("Forge: composing a plan in Add leaves both lines open until a fresh Return", async () => {
  const f = await addForm();
  try {
    await f.type("Pose a question");
    await formKey(f.field(), "Enter", { isComposing: true });
    await formKey(f.field(), "Enter", { repeat: true });
    expect(f.adds).toEqual([]);
    await f.type("Before the demo", 1);
    await formKey(f.field(1), "Enter", { keyCode: 229 });
    expect(f.adds).toEqual([]);
    await formKey(f.field(1), "Enter");
    await f.settle(true);
    expect(f.adds).toEqual([["Pose a question", "Before the demo"]]);
    expect(f.field()).toBeUndefined();
  } finally { await f.close(); }
});

for (const reopened of [false, true]) {
  for (const ok of [false, true]) test(`Forge Add: a late ${ok ? "save" : "failure"} leaves newer work in the ${reopened ? "reopened" : "same"} form`, async () => {
    const f = await addForm();
    try {
      await f.type("Record the beginning");
      await formKey(f.field(), "Enter");
      if (reopened) {
        await formKey(f.field(), "Escape");
        await f.open();
        expect(f.field().value).toBe("");
      }
      await f.type("Record the ending");
      await f.type("At dusk", 1);
      await f.settle(ok);
      expect(f.adds).toEqual([["Record the beginning", ""]]);
      expect(f.field(1) === document.activeElement).toBe(true);
      await formKey(f.field(1), "Escape");
      await f.open();
      expect(f.field().value).toBe("Record the ending");
      expect(f.field(1).value).toBe("At dusk");
    } finally { await f.close(); }
  });
}

test("Forge Add: clearing the replacement while a save fails leaves an empty draft", async () => {
  const f = await addForm();
  try {
    await f.type("First plan");
    await formKey(f.field(), "Enter");
    await f.type("");
    await f.settle(false);
    await formKey(f.field(), "Escape");
    await f.open();
    expect(f.field().value).toBe("");
  } finally { await f.close(); }
});

test("Forge Add: a failure with no later typing returns both original lines", async () => {
  const f = await addForm();
  try {
    await f.type(" Record a scene ");
    await f.type(" At dawn ", 1);
    await formKey(f.field(1), "Enter");
    await formKey(f.field(1), "Escape");
    await f.settle(false);
    await f.open();
    expect(f.field().value).toBe(" Record a scene ");
    expect(f.field(1).value).toBe(" At dawn ");
  } finally { await f.close(); }
});
