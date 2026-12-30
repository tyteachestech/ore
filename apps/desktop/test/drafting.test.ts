import { afterAll, beforeEach, expect, test } from "bun:test";
import { draftAgain, draftExercises, isDrafting, tellUndrafted } from "../src/drafting";
import { timesWoken, type Notify } from "../src/util";

/** What was said, and the last Try again it offered. */
const said: string[] = [];
let again = () => {};
const notify = ((message: string, _kind, _undo, _redo, show) => (said.push(message), show && (again = show), Object.assign(() => {}, { undo: async () => {}, hold: () => {} }))) as Notify;
const kept = new Map<string, string>();
const before = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
Object.defineProperty(globalThis, "localStorage", { configurable: true, writable: true, value: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) } });
afterAll(() => void (before ? Object.defineProperty(globalThis, "localStorage", before) : delete (globalThis as { localStorage?: unknown }).localStorage));
beforeEach(() => void (said.length = 0));
/** A busy machine runs the drafts late: wait for the last word said, never a set time. */
const says = async (last: string) => {
  for (let i = 0; i < 400 && said.at(-1) !== last; i++) await Bun.sleep(5);
  expect(said.at(-1)).toBe(last);
};

test("as Ore opens, finished sources whose exercises failed to draft say so, and Try again drafts them all", async () => {
  // Month rehearsal, course M27: the failure came after he had quit, and three days on nothing had said a word.
  const calls: string[] = [];
  let most = 0, out = 0;
  const ore = async (...args: string[]) => {
    calls.push(args.join(" "));
    most = Math.max(most, ++out);
    await Bun.sleep(1);
    out--;
    return { item: args[1], cards: [{}] };
  };
  const item = (id: string, undrafted?: string) => ({ id, title: id.toUpperCase(), undrafted });
  tellUndrafted([item("b")], ore, notify);
  expect(said).toEqual([]);
  const failed = [item("a", "Claude is signed out."), item("b"), item("c", "Claude is signed out.")];
  tellUndrafted(failed, ore, notify);
  expect(said).toEqual(["Exercises for 2 sources weren’t drafted: Claude is signed out."]);
  // One run at a time, and each counts as being drafted while it waits its turn.
  again();
  expect(isDrafting("c")).toBe(true);
  await says("Exercises for 2 sources drafted.");
  expect(calls).toEqual(["enrich a", "enrich c"]);
  expect(most).toBe(1);
  // The next day it has said this already; another failure is news.
  said.length = 0;
  tellUndrafted(failed, ore, notify);
  expect(said).toEqual([]);
  tellUndrafted([item("a", "Codex took too long."), failed[2]!], ore, notify);
  expect(said).toEqual(["Exercises for “A” weren’t drafted: Codex took too long."]);
  again();
  await says("Exercises for “A” drafted.");
});

test("Review this source drafts only that one, and what else failed is said again after it", async () => {
  const calls: string[] = [];
  const ore = async (...args: string[]) => (calls.push(args[1]!), args[1] === "k" ? { item: "k", cards: [{}] } : Promise.reject(new Error("Claude is signed out.")));
  draftAgain("k", "K", ore, notify);
  await says("Exercises for “K” drafted.");
  await draftExercises("x", "X", ore, notify);
  draftAgain("k", "K", ore, notify);
  await says("Exercises for “X” weren’t drafted: Claude is signed out.");
  expect(calls).toEqual(["k", "x", "k"]);
  said.length = 0;
  again();
  await says("Exercises for “X” weren’t drafted: Claude is signed out.");
  expect(calls).toEqual(["k", "x", "k", "x"]);
  // Drafted at last, so the tests after this one (another file's too) start with none left to say.
  await draftExercises("x", "X", async () => ({ item: "x", cards: [{}] }), notify);
});

test("exercises that land while Home stands open wake it, so its line counts them", async () => {
  // Month rehearsal, mind M11: "All caught up" stayed until he left Home and came back.
  const was = timesWoken();
  await draftExercises("a", "A", async () => Promise.reject(new Error("Claude is signed out.")), notify);
  expect(timesWoken()).toBe(was);
  await draftExercises("a", "A", async () => ({ item: "a", cards: [{}] }), notify);
  expect(timesWoken()).toBe(was + 1);
});

test("a finish whose questions he already has exercises for says so, not to mark a Key point", async () => {
  await draftExercises("k", "K", async () => ({ item: "k", cards: [], all_asked: true }), notify);
  await Bun.sleep(1);
  expect(said).toEqual(["“K” needs no new exercises: ones you have already ask its questions."]);
});
