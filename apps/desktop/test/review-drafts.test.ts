// F-new-review-restore-overwrite. A Restore step outlives both the view that
// offered it and edits from Quick Quiz. Read through a third store after each run.
import { afterAll, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { History, Stale } from "../src/history";
import type { Notify } from "../src/util";
import { sessionDrafts } from "../src/review-drafts";

const w = new Window();
const g = globalThis as Record<string, unknown>;
const keys = ["window", "document", "localStorage", "addEventListener"] as const;
const prior = Object.fromEntries(keys.map(k => [k, g[k]]));
afterAll(() => keys.forEach(k => (g[k] = prior[k])));
Object.assign(g, { window: w, document: w.document, localStorage: w.localStorage, addEventListener: w.addEventListener.bind(w) });
const { kept, flushKept, DRAFT_MS }: typeof import("../src/util") = await import("../src/util?review-drafts" as string);

const answer = (text: string, conf: number, revision?: string) => ({
  asked: "Which way?", text, conf, revision, drawingOpen: true,
  drawing: { v: 1, marks: [{ kind: "label", at: [30, 40], text }] },
});
type Draft = ReturnType<typeof answer> & { elapsedMs?: number };
const original = answer("Left", 1);
const restored = answer("Left", 1, "restored");
const newer = answer("Right", 3, "edited");
let n = 0;
async function open() {
  const key = "restore." + ++n, id = "question";
  const read = () => kept<Draft>(key, 30 * DRAFT_MS, { revision: a => a.revision });
  const old = Date.now() - 2 * DRAFT_MS;
  read().set(id, original, old);
  await flushKept(false);
  const review = sessionDrafts(read()), quick = read();
  review.remember(id);
  const errors: unknown[] = [], painted: boolean[] = [];
  let settled: () => void;
  const h = new History((_, error) => { errors.push(error); settled(); }, () => settled());
  const notify: Notify = (message, kind, undo, redo) => {
    if (kind === "error") errors.push(message);
    const step = { message, undo: undo!, redo };
    if (undo) h.push(step);
    return Object.assign(() => h.forget(step), { undo() {}, hold() {} });
  };
  const restore = () => review.restore(id, restored, notify, on => painted.push(on));
  const step = async (direction: "undo" | "redo") => {
    const done = new Promise<void>(resolve => { settled = resolve; });
    expect(h[direction]()?.message).toBe("Restore earlier answer");
    await done;
  };
  const event = () => w.dispatchEvent(Object.assign(new w.Event("storage"), { key }));
  return { review, quick, h, errors, painted, restore, step, event, read, id, old };
}

test("Restore, Undo and Redo preserve the earlier answer and its age, even after a timer save", async () => {
  const s = await open();
  expect(await s.restore()).toBe(true);
  await flushKept(false);
  const at = s.read().at(s.id);
  s.review.set(s.id, { ...restored, elapsedMs: 1200 }, at);
  await flushKept(false);
  s.event();
  await s.step("undo");
  await flushKept(false);
  expect(s.read().at(s.id)).toBe(s.old);
  expect(s.read().get(s.id)).toEqual(original);
  await s.step("redo");
  await flushKept(false);
  expect(s.read().get(s.id)).toEqual(restored);
  expect(s.painted).toEqual([true, false, true]);
  expect(s.errors).toEqual([]);
});

for (const action of ["restore", "undo", "redo"] as const) {
  test.each(["notified", "before storage event"] as const)(action + " leaves a newer Quick Quiz answer alone (%s)", async delivery => {
    const s = await open();
    if (action !== "restore") await s.restore();
    if (action === "redo") await s.step("undo");
    await flushKept(false);
    const at = Date.now() - 10_000; // A clock adjustment cannot give an older edit the win.
    const quick = s.read();
    quick.set(s.id, newer, at);
    await flushKept(false);
    if (delivery === "notified") s.event();
    expect(s.read().get(s.id)).toEqual(newer);
    const before = [...s.painted];
    if (action === "restore") await s.restore();
    else await s.step(action);
    await flushKept(false);
    expect(s.read().get(s.id)).toEqual(newer);
    expect(s.read().at(s.id)).toBe(at);
    expect(s.painted).toEqual(before);
    expect(s.errors).toHaveLength(1);
    if (action !== "restore") expect(s.errors[0]).toBeInstanceOf(Stale);
    expect(s.h.canUndo || s.h.canRedo).toBe(false);
  });
}

test("Undo Restore cannot remove a newer local edit, even before its first flush", async () => {
  const s = await open();
  await s.restore();
  s.review.set(s.id, newer);
  await s.step("undo");
  await flushKept(false);
  expect(s.read().get(s.id)).toEqual(newer);
  expect(s.painted).toEqual([true]);
  expect(s.errors[0]).toBeInstanceOf(Stale);
});

test("a stale Restore cannot bring back an answer already cleared by Quick Quiz", async () => {
  const s = await open();
  s.quick.delete(s.id);
  await flushKept(false);
  s.event();
  await s.restore();
  await flushKept(false);
  expect(s.read().get(s.id)).toBeUndefined();
  expect(s.painted).toEqual([]);
  expect(s.h.canUndo).toBe(false);
});

// F-new-review-restore-reword. A deliberate rewording moves the draft with it.
test("Undo Restore leaves the answer with a reworded question even when its revision and age were preserved", async () => {
  const s = await open();
  await s.restore();
  const other = s.read();
  const changed = { ...restored, asked: "Where next?" };
  other.set(s.id, changed, other.at(s.id));
  await flushKept(false);
  await s.step("undo");
  expect(s.read().get(s.id)).toEqual(changed);
  expect(s.errors[0]).toBeInstanceOf(Stale);
  expect(s.painted).toEqual([true]);
});

test.each(["read", "write"])("a failed storage %s leaves Undo Restore retryable and does not paint over the answer", async failure => {
  const s = await open();
  await s.restore();
  const storage = g.localStorage;
  try {
    g.localStorage = {
      getItem: (key: string) => {
        if (failure === "read") throw Error("unavailable");
        return w.localStorage.getItem(key);
      },
      setItem: () => { throw Error("full"); },
    };
    await s.step("undo");
  } finally { g.localStorage = storage; }
  expect(s.h.canUndo).toBe(true);
  expect(s.errors).toHaveLength(1);
  expect(s.read().get(s.id)).toEqual(restored);
  expect(s.painted).toEqual([true]);
  await s.step("undo");
  expect(s.read().get(s.id)).toEqual(original);
  expect(s.painted).toEqual([true, false]);
});
