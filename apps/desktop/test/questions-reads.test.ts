import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { createStore } from "../src/store";
import { HUNG } from "../src/reads";
import { touches } from "../../../packages/cli/src/answers";
import { wakes } from "../src/ore";

// A skill page's questions (and the Reader's Collected), read through the window's store: the hook's own code, run by
// a small stand-in for React (state, refs, callbacks and effects by their deps), with `ore questions` held.
type Q = { id: string; status: string };
function questions(store = createStore()) {
  const source = readFileSync(new URL("../src/Questions.tsx", import.meta.url), "utf8");
  const start = source.indexOf("export function useQuestions");
  const end = source.indexOf("/** Mark answered / Reopen", start);
  if (start < 0 || end < 0) throw new Error("useQuestions not found");
  const code = new Bun.Transpiler({ loader: "tsx" }).transformSync(source.slice(start, end).replace("export ", ""));
  const slots: unknown[] = [];
  const effects: { deps?: unknown[]; cleanup?: void | (() => void) }[] = [];
  const queued: (() => void | (() => void))[] = [];
  let at = 0;
  let owed = false;
  const same = (a?: unknown[], b?: unknown[]) => !!a && !!b && a.length === b.length && a.every((x, i) => Object.is(x, b[i]));
  const rerender = () => { if (!owed) { owed = true; queueMicrotask(() => { owed = false; render(); }); } };
  const deps = {
    useState(initial: unknown) {
      const n = at++;
      if (!(n in slots)) slots[n] = [typeof initial === "function" ? initial() : initial, (v: unknown) => {
        const box = slots[n] as [unknown];
        const next = typeof v === "function" ? (v as (c: unknown) => unknown)(box[0]) : v;
        if (!Object.is(next, box[0])) { box[0] = next; rerender(); }
      }];
      const box = slots[n] as [unknown, unknown];
      return [box[0], box[1]];
    },
    useRef(current: unknown) { const n = at++; if (!(n in slots)) slots[n] = { current }; return slots[n]; },
    useCallback(fn: unknown, d: unknown[]) {
      const n = at++;
      const was = slots[n] as { fn: unknown; d: unknown[] } | undefined;
      if (!was || !same(was.d, d)) slots[n] = { fn, d };
      return (slots[n] as { fn: unknown }).fn;
    },
    useEffect(fn: () => void | (() => void), d?: unknown[]) {
      const n = at++;
      const was = effects[n];
      if (was && same(was.deps, d)) return;
      queued.push(() => { if (typeof was?.cleanup === "function") was.cleanup(); effects[n] = { deps: d, cleanup: fn() }; });
    },
    useLibraryChanges: () => 0, wakeOnLanding: () => () => {}, rereadLocal: async () => {},
    store,
    opt: (k: string, v: string) => `--${k}=${v}`,
    ore: (...args: string[]) => new Promise<{ questions: Q[]; warning: null }>((resolve) => replies.push({ args, resolve: (qs) => resolve({ questions: qs, warning: null }) })),
    errorText: (e: Error) => e.message,
  };
  const replies: { args: string[]; resolve: (qs: Q[]) => void }[] = [];
  const hook = new Function(...Object.keys(deps), code + "; return useQuestions;")(...Object.values(deps));
  let out: { qs: Q[] | null; writing: (w: Promise<unknown>) => void };
  const render = () => {
    at = 0;
    out = hook("skill", "s1");
    for (const run of queued.splice(0)) run();
  };
  render();
  return {
    store, asked: () => replies.length,
    reply: async (n: number, qs: Q[]) => { replies[n]!.resolve(qs); await settle(); },
    shown: () => out.qs,
    writing: (w: Promise<unknown>) => out.writing(w),
  };
}
const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); await new Promise((r) => setTimeout(r)); };
const later = () => { let done!: () => void; const p = new Promise<void>((r) => (done = r)); return { p, done }; };
const open: Q = { id: "q1", status: "open" };
const done: Q = { id: "q1", status: "done" };

test("a skill page opened while an answer from the Reader still saves waits for it, never showing the question open first", async () => {
  const store = createStore();
  const save = later();
  void store.writing(["questions"], save.p); // answered in the Reader's Collected, which has since closed
  const h = questions(store);
  await settle();
  expect(h.asked()).toBe(0);
  save.done();
  await settle();
  expect(h.asked()).toBe(1);
  await h.reply(0, [done]);
  expect(h.shown()).toEqual([done]);
});

test("a questions read crossed by a question write from another screen never lands, and is read again once it saved", async () => {
  const h = questions();
  await settle();
  expect(h.asked()).toBe(1);
  const save = later();
  void h.store.writing(["questions"], save.p);
  await h.reply(0, [open]);
  expect(h.shown()).toBeNull();
  save.done();
  await settle();
  expect(h.asked()).toBe(2);
  await h.reply(1, [done]);
  expect(h.shown()).toEqual([done]);
});

test("the page's own question write counts in the window's store, so another screen's read waits for it too", async () => {
  const h = questions();
  await settle();
  await h.reply(0, [open]);
  const save = later();
  h.writing(save.p);
  const reader = h.store.reader().begin(["questions"]);
  save.done();
  await settle();
  expect(reader.lands()).toBe(false);
  // The page reads its own list again after its write saved.
  expect(h.asked()).toBe(2);
});

test("a question save that hangs holds a page's first read back only HUNG", async () => {
  const store = createStore();
  const realNow = Date.now;
  let now = realNow();
  Date.now = () => now;
  try {
    void store.writing(["questions"], new Promise(() => {}));
    now += HUNG;
    const h = questions(store);
    await settle();
    expect(h.asked()).toBe(1);
  } finally {
    Date.now = realNow;
  }
});

test("every question write counts, whichever screen made it: an answer's Undo, Ask a question and its Undo", async () => {
  const writes = [
    ["annotate", "q1", "--field=question", "--status", "open"], // ⌘Z after answering, from the toast's history
    ["answer", "q1", "--remove=2026-12-20T10:00:00Z"],
    ["snippet", "--text=Why?", "--intent=question", "--skill=s1"],
    ["match", "it1", "q1"],
    ["annotate", "q1", "--status", "deleted"], // Ask a question taken back
  ];
  for (const args of writes) {
    const store = createStore();
    const save = later();
    void store.writing(touches(args), save.p);
    // Counted on the store only: a question write wakes no screen that isn't on it.
    expect(wakes(touches(args))).toBe(false);
    const h = questions(store);
    await settle();
    expect([args[0], h.asked()]).toEqual([args[0], 0]);
    save.done();
    await settle();
    expect(h.asked()).toBe(1);
  }
});

test("a try removed, and put back either way, has the skill's counts read again", () => {
  for (const args of [["annotate", "t1", "--field=apply", "--status", "deleted"], ["annotate", "t1", "--mark=apply", "--enabled", "true"], ["annotate", "t1", "--status", "open"]])
    expect(touches(args)).toContain("tries");
});
