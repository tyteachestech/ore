import { History } from "../src/history";
import { expect, setSystemTime, test } from "bun:test";
import * as fc from "fast-check";
import type { CardFull, Grade, ReviewEntry, SessionEnd, Today } from "../src/ore";
import type { Forget } from "../src/util";

// A review session (review-session.ts) through what the screen calls, with no screen: when one rating becomes the
// next exercise, with a save that is slow or fails, a second press, a close in the middle, and every step taken
// back. The order used to be kept by convention across seven handlers in Review.tsx (architecture reviews of
// 2026-11-13 and 2026-11-24); these pin it where it now lives. Review's journeys still check it through the screen.
const g = globalThis as Record<string, unknown>;
g.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const { ReviewSession } = await import("../src/review-session");
const { setPlayer } = await import("../src/sfx");
setPlayer(() => {});

const due = (id: string, over: Partial<ReviewEntry> = {}): ReviewEntry => ({ id, state: "live", skills: [], relearn: false, due: "2026-10-01T00:00:00Z", retrievability: 0.8, ...over });
const card = (id: string): CardFull => ({ id, kind: "card", state: "live", item: "I", question: "q", answer: "a", rubric: [] }) as unknown as CardFull;
const today = (over: Partial<Today> = {}): Today => ({ goal_minutes: 10, goal_ms: 600_000, active_ms: 0, counts: true, met: false, due: 3, exercises: 3, new_waiting: 0, skills: [], ...over }) as Today;
const receipt = { id: "S1", reviews: 1, kept: 1, rescued: 0 } as SessionEnd;
const tick = () => new Promise<void>((r) => setTimeout(r, 0));

/** A test's own library: given a command and the canned answer, when it lands and with what. */
type Route = (args: string[], canned: () => unknown) => Promise<unknown>;
type Call = { args: string[]; land: (v?: unknown) => void; fail: (why: string) => void };
/** A session on a fake library and a fake history. Commands in `slow` wait until the test lands or fails them. */
async function open(o: { queue?: ReviewEntry[]; first?: CardFull; quick?: boolean; slow?: string[]; today?: Today; begin?: boolean; asked?: string; failReopen?: boolean; retired?: string[]; deleted?: string[]; dueNext?: string; shown?: unknown; enrich?: () => unknown; failEnd?: number } = {}) {
  const calls: string[] = [];
  const waiting: Call[] = [];
  const slow = new Set(o.slow ?? []);
  let n = 0;
  const answer = (args: string[], override?: unknown): unknown => {
    if (args.includes("--with-today")) return { first: o.first, queue: override ?? o.queue ?? [due("a"), due("b"), due("c")], today: o.today ?? today() };
    if (override != null) return override;
    const [a, b] = args;
    if (a === "session" && b === "start") return { id: "S1" };
    if (a === "session" && b === "end") return receipt;
    if (a === "today") return o.today ?? today();
    if (a === "show") return o.shown ?? null;
    if (a === "enrich") return o.enrich?.() ?? null;
    if (a === "due") return o.queue ?? [due("a"), due("b"), due("c")];
    if (a === "review" && !args.some((x) => x.startsWith("--undo"))) return { ts: `t${++n}`, due_next: o.dueNext };
    if (a === "card" && b === "show") return o.retired?.includes(args[2]!) ? { ...card(args[2]!), state: "retired" } : card(args[2]!);
    return null;
  };
  let route: Route | null = null;
  const run = ((...args: string[]) => {
    calls.push(args.join(" "));
    if (route) return route(args, () => answer(args));
    if (args[0] === "session" && args[1] === "end" && (o.failEnd ?? 0) > 0) return o.failEnd!--, Promise.reject(new Error("Session disk unavailable"));
    if (o.failReopen && args[0] === "session" && args[1] === "reopen") return Promise.reject(new Error("reopen refused"));
    if (args[0] === "card" && args[1] === "show" && o.deleted?.includes(args[2]!)) return Promise.reject(new Error(`no card matches "${args[2]}"`));
    if (!slow.has(args[0]!)) return Promise.resolve(answer(args));
    return new Promise((ok, no) => waiting.push({ args, land: (v) => ok(answer(args, v)), fail: (why) => no(new Error(why)) }));
  }) as never;
  /** Every step put on the app history, oldest first: what ⌘Z and ⇧⌘Z would run. `gone`: taken off it. */
  const steps: { name: string; undo?: () => Promise<unknown>; redo?: () => Promise<unknown>; gone?: boolean }[] = [];
  const said: string[] = [];
  const pressed: unknown[] = [];
  /** The button a message came with (Try again), newest last. */
  const offered: (() => void)[] = [];
  const puts: string[] = [];
  let closed = 0, logged = 0;
  let shown: { id: string; shown: string; answered?: boolean } | null = null;
  const s = new ReviewSession<string>(!!o.quick, run);
  s.first = o.asked;
  s.screen = {
    notify: (name, kind, undo, redo, show) => {
      const step: (typeof steps)[number] = { name, undo, redo };
      if (show) offered.push(show);
      if (undo) steps.push(step);
      else said.push(`${kind === "error" ? "error: " : ""}${name}`);
      return Object.assign(() => void (step.gone = true), { undo: () => void undo?.(), hold() {} }) as Forget;
    },
    onClose: () => void closed++,
    onLogged: () => void logged++,
    shown: () => shown,
    unrated() {},
    putOff: (id, on) => void puts.push(`${id} ${on}`),
    press: (k) => void pressed.push(k),
  };
  const stop = o.begin === false ? () => {} : s.begin();
  await tick();
  return {
    s, calls, puts, waiting, steps, said, pressed, stop, offered,
    /** From here on every command goes through `r`, which says when it lands and what it answers. */
    route: (r: Route) => void (route = r),
    get closed() { return closed; },
    get logged() { return logged; },
    ids: () => s.queue?.map((e) => e.id) ?? null,
    on: (id: string | null, as = "as he had it", answered = false) => void (shown = id ? { id, shown: as, answered } : null),
    rate: (id: string, rating = 3) => s.rate({ card: card(id), rating, answer: "", grade: null, inHead: false, noteSeen: true }),
    wrote: (what: string) => calls.filter((c) => c.startsWith(what)),
  };
}

test("it starts a session, reads today and what is due, and names the session in every rating", async () => {
  const t = await open();
  expect(t.calls).toEqual(["session start", "due --review --start --with-today --with-first"]);
  expect(t.ids()).toEqual(["a", "b", "c"]);
  await t.rate("a");
  expect(t.wrote("review a")[0]).toContain("--session=S1");
  expect(t.ids()).toEqual(["b", "c"]);
  expect([t.s.done, t.s.reviewed, t.s.canUndo, t.s.busy]).toEqual([1, 1, true, false]);
  expect(t.steps.map((x) => x.name)).toEqual(["Rating"]);
});

test("a session opens on the exercise Home asked, wherever it stood; one no longer due changes nothing", async () => {
  expect((await open({ asked: "b" })).ids()).toEqual(["b", "a", "c"]);
  expect((await open({ asked: "gone" })).ids()).toEqual(["a", "b", "c"]);
});

// The rating lands on its day for a moment (DayLine): the exercise after it waits for that, what he rated never does.
test("a rating is saved as it is pressed, in its session, while it is still seen to land; closing then loses nothing", async () => {
  const t = await open();
  let down!: () => void;
  const rated = t.s.rate({ card: card("a"), rating: 3, answer: "", grade: null, inHead: false, noteSeen: true, landed: new Promise<void>((ok) => void (down = ok)) });
  await tick();
  expect(t.wrote("review a")[0]).toContain("--session=S1");
  expect(t.ids()).toEqual(["a", "b", "c"]);
  t.s.leave();
  down();
  await rated;
  expect(t.wrote("review a")).toHaveLength(1);
});

// F2306: a rating pressed while the check is still out was logged with no grade, so AI agreement never saw it.
test("a grade that lands after the rating is added to it, after Review closed too; one given again carries it", async () => {
  const t = await open();
  let land!: (g: Grade) => void;
  const late = new Promise<Grade>((ok) => void (land = ok));
  await t.s.rate({ card: card("a"), rating: 3, answer: "mine", grade: null, late, inHead: false, noteSeen: true });
  expect(t.wrote("review a")).toHaveLength(1);
  expect(t.wrote("review a")[0]).not.toContain("--ai-rating");
  t.s.leave();
  t.stop();
  land({ rating: 2, ai: { vendor: "claude", model: "m", prompt_version: "grade@5" } } as Grade);
  await tick();
  expect(t.wrote("review a")[1]).toBe("review a --grade=t1 --ai-rating=2 --ai-by=claude m grade@5");
  await t.steps[0]!.undo!();
  await t.steps[0]!.redo!();
  expect(t.wrote("review a").at(-1)).toContain("--rating=3 --answer=mine");
  expect(t.wrote("review a").at(-1)).toContain("--ai-rating=2 --ai-by=claude m grade@5");
});

// F2428: the button counts every exercise due, so it never opens a source with none left.
test("Keep going stays on the source he reviewed while it has exercises left, then opens all that is due", async () => {
  for (const left of [["b"], []]) {
    const t = await open({ queue: [due("a"), ...left.map((id) => due(id))] });
    t.s.source = "01S";
    await t.rate("a");
    if (left.length) await t.s.finish();
    for (let i = 0; i < 9 && !t.s.end; i++) await tick();
    expect(t.s.end?.again).toEqual({ pick: null, source: left.length ? "01S" : undefined });
  }
});

test("Keep going after leaving a source's early practice opens what is due, not that source again (F2428)", async () => {
  const t = await open({ queue: [] });
  t.s.source = "01S";
  t.s.queue = [due("a"), due("b")];
  Object.assign(t.s, { practising: true });
  await t.rate("a");
  await t.s.finish();
  expect(t.s.end?.again).toEqual({ pick: null, source: undefined });
});

// F2424: how sure is his to say; one he never picked is never written as Think so.
test("a rating with no confidence picked writes none, and one picked is written", async () => {
  const t = await open();
  await t.rate("a");
  expect(t.wrote("review a")[0]).not.toContain("--confidence");
  await t.s.rate({ card: card("b"), rating: 3, conf: 3, answer: "", grade: null, inHead: false, noteSeen: true });
  expect(t.wrote("review b")[0]).toContain("--confidence=3");
});

// F2075
test("a session uses only the first exercise returned for this queue, once", async () => {
  for (const quick of [false, true]) {
    const first = { ...card("a"), question: "A variant", variant: "v" };
    const t = await open({ first, quick });
    expect(t.calls[1]).toContain("--with-first");
    expect(await t.s.takeAhead("a")).toEqual(first);
    expect(t.s.takeAhead("a")).toBeUndefined();
    expect(t.wrote("card show")).toEqual([]);
  }
  const changed = await open({ first: card("b") });
  expect(changed.s.takeAhead("a")).toBeUndefined();
  const empty = await open({ first: card("a"), queue: [] });
  expect(empty.s.takeAhead("a")).toBeUndefined();
  const fallback = await open();
  expect(fallback.s.takeAhead("a")).toBeUndefined();
  expect((await fallback.s.load("a")).id).toBe("a");
});

// F2076
test("a replaced exercise cannot be shown under the ID in the queue", async () => {
  const t = await open();
  t.route(async () => card("b"));
  await expect(t.s.load("a")).rejects.toThrow(/exercise changed/i);
  expect(t.wrote("review ")).toEqual([]);
});

test("a failed lookup for early reviews still says nothing from the source is due", async () => {
  const t = await open({ begin: false, slow: ["due"] });
  t.s.source = "I";
  const stop = t.s.begin();
  await tick();
  t.waiting[0]!.land([]);
  await tick();
  t.waiting[1]!.fail("Early reviews unavailable");
  await tick();
  expect(t.s.error).toBeNull();
  expect(t.s.canPractise).toBe(false);
  expect(t.said).toEqual(["Nothing from this source is due right now."]);
  stop();
});

test("one skill with nothing due offers Practise anyway, as a source does; a pick of several does not (real-use round 13)", async () => {
  for (const [pick, offered] of [[["s"], true], [["s", "t"], false]] as const) {
    const t = await open({ begin: false, slow: ["due"] });
    t.s.pick = [...pick];
    const stop = t.s.begin();
    await tick();
    t.waiting[0]!.land([]);
    await tick();
    t.waiting[1]?.land([due("a")]);
    await tick();
    expect(t.s.canPractise).toBe(offered);
    if (offered) expect(t.calls.at(-1)).toBe("due --review --skill=s --early");
    stop();
  }
});

test("practice reads the same source and skill filters before and after it starts", async () => {
  const t = await open({ begin: false, slow: ["due"] });
  t.s.source = "I";
  t.s.pick = ["s"];
  const stop = t.s.begin();
  await tick();
  t.waiting[0]!.land([]);
  await tick();
  t.waiting[1]!.land([due("a")]);
  await tick();
  t.s.practise();
  const available = t.s.availableExercises();
  t.waiting[2]!.land([]);
  await tick();
  t.waiting[3]!.land([due("a")]);
  expect([...(await available).keys()]).toEqual(["a"]);
  expect(t.calls.filter((c) => c.endsWith("--early"))).toEqual(Array(2).fill("due --review --skill=s --source=I --early"));
  stop();
});

test("a practice miss keeps its single retry when the scheduler returns it as a future review", async () => {
  const next = "2026-11-29T00:00:00Z";
  const t = await open({ begin: false, slow: ["due"], dueNext: next });
  t.s.source = "I";
  const stop = t.s.begin();
  await tick();
  t.waiting[0]!.land([]);
  await tick();
  t.waiting[1]!.land([due("a"), due("b")]);
  await tick();
  t.s.practise();
  await t.rate("a", 1);

  const available = t.s.availableExercises();
  t.waiting[2]!.land([]);
  await tick();
  t.waiting[3]!.land([due("a", { due: next }), due("b")]);
  t.s.stillDue(await available, true, false);
  expect(t.ids()).toEqual(["b", "a"]);
  await t.rate("b");
  await t.rate("a", 1);
  expect(t.ids()).toEqual([]);
  stop();
});

test("an exercise rated on another device leaves the session, in practice too; the one he has started stays in front", async () => {
  const t = await open({ begin: false, slow: ["due"] });
  t.s.source = "I";
  const stop = t.s.begin();
  await tick();
  t.waiting[0]!.land([]);
  await tick();
  t.waiting[1]!.land([due("a"), due("b"), due("c")]);
  await tick();
  t.s.practise();
  const available = t.s.availableExercises();
  t.waiting[2]!.land([]);
  await tick();
  const later = "2026-11-29T00:00:00Z"; // a and b were rated on the iPhone
  t.waiting[3]!.land([due("a", { due: later }), due("b", { due: later }), due("c")]);
  const left = await available;
  expect([...left.keys()]).toEqual(["c"]);
  t.s.stillDue(left, true, true);
  expect(t.ids()).toEqual(["a", "c"]);
  t.s.stillDue(left, true, false);
  expect(t.ids()).toEqual(["c"]);
  stop();
});

test("a goal and a limit on new exercises changed while a session is open count from then on; the exercise on screen stays", async () => {
  const fresh = (id: string) => due(id, { due: undefined });
  const t = await open({ queue: [fresh("a"), fresh("b"), due("c"), due("miss", { due: undefined, relearn: true }), fresh("d")], today: today({ active_ms: 300_000 }) });
  expect(t.s.start).toMatchObject({ goal_ms: 600_000, met: false });
  const saved = today({ goal_minutes: 5, goal_ms: 300_000, active_ms: 300_000 });
  t.route((args, canned) => Promise.resolve(args[0] === "today" ? saved : args[0] === "due" ? [due("c"), fresh("d")] : canned()));
  t.s.settingsChanged();
  await tick();
  expect(t.s.start).toMatchObject({ goal_minutes: 5, goal_ms: 300_000, met: true });
  expect(t.ids()).toEqual(["a", "c", "miss", "d"]);
  t.stop();
});

test("a rating given before the session has started waits for it, so it never goes in unnamed", async () => {
  const t = await open({ slow: ["session"], begin: false });
  t.s.begin();
  const rating = t.rate("a");
  await tick();
  expect(t.wrote("review")).toEqual([]);
  t.waiting[0]!.land();
  await rating;
  expect(t.wrote("review a")[0]).toContain("--session=S1");
});

test("a second press while a rating saves does nothing: one review is written, one step moves on", async () => {
  const t = await open({ slow: ["review"] });
  void t.rate("a");
  void t.rate("a", 4);
  void t.s.later();
  await tick();
  expect(t.wrote("review")).toHaveLength(1);
  expect(t.s.busy).toBe(true);
  // Slow, it is still on that exercise.
  expect(t.ids()).toEqual(["a", "b", "c"]);
  t.waiting[0]!.land();
  await tick();
  expect(t.ids()).toEqual(["b", "c"]);
  expect([t.s.done, t.s.busy]).toEqual([1, false]);
});

test("a rating that fails to save says why and leaves the exercise, the count and the time as they were", async () => {
  const t = await open({ slow: ["review"] });
  let saved = 0;
  const rating = t.s.rate({ card: card("a"), rating: 3, answer: "", grade: null, inHead: false, noteSeen: true, saved: () => void saved++ });
  await tick();
  t.waiting[0]!.fail("The library is locked.");
  await rating;
  expect(t.said).toEqual(["error: The library is locked."]);
  expect(t.ids()).toEqual(["a", "b", "c"]);
  expect([t.s.done, t.s.reviewed, t.s.activeMs, t.s.canUndo, t.s.busy, saved]).toEqual([0, 0, 0, false, false, 0]);
  expect(t.steps).toEqual([]);
  // He can rate it again.
  void t.rate("a");
  await tick();
  t.waiting[1]!.land();
  await tick();
  expect(t.ids()).toEqual(["b", "c"]);
});

test("an exercise retired or deleted elsewhere while it was on screen (an agent, the iPhone) leaves the session when rated: no raw error, no exercise that can't be rated", async () => {
  for (const [how, o] of [["retired", { retired: ["a"] }], ["deleted", { deleted: ["a"] }]] as [string, { retired?: string[]; deleted?: string[] }][]) {
    const t = await open({ slow: ["review"], ...o });
    const rating = t.rate("a");
    await tick();
    t.waiting[0]!.fail("card a is retired: `ore card restore a` puts it back in review");
    await rating;
    expect(t.said).toEqual([`This exercise was ${how} elsewhere, so it left this review.`]);
    expect([how, t.ids()]).toEqual([how, ["b", "c"]]);
    expect([t.s.done, t.s.reviewed, t.s.canUndo, t.s.busy]).toEqual([0, 0, false, false]);
    expect(t.steps).toEqual([]);
  }
});

test("a miss comes back a few exercises on, and its second answer is one more step", async () => {
  const t = await open({ queue: [due("a"), due("b")] });
  await t.rate("a", 1);
  expect(t.s.queue?.map((e) => [e.id, e.relearn])).toEqual([["b", false], ["a", true]]);
  await t.rate("b");
  await t.rate("a", 1);
  expect(t.ids()).toEqual([]);
  expect(t.s.done).toBe(3);
});

test("⌘Z takes the newest rating back and shows that exercise again; ⇧⌘Z gives the same rating again", async () => {
  const t = await open();
  await t.rate("a");
  await t.rate("b", 2);
  await t.steps[1]!.undo!();
  expect(t.wrote("review b --undo")).toEqual(["review b --undo=t2"]);
  expect(t.ids()).toEqual(["b", "c"]);
  expect([t.s.done, t.s.reviewed]).toEqual([1, 1]);
  await t.steps[1]!.redo!();
  expect(t.wrote("review b --rating=2")).toHaveLength(2);
  expect(t.ids()).toEqual(["c"]);
  expect([t.s.done, t.s.reviewed]).toEqual([2, 2]);
  // Given again, its new line is the one a second ⌘Z takes back.
  await t.steps[1]!.undo!();
  expect(t.wrote("review b --undo").at(-1)).toBe("review b --undo=t3");
});

// Real-use round 4, newcomer: ⌘Z on an Explain rating brought the question back blank, so changing Good to Hard
// meant typing 116 characters again and a second 8 s check.
test("⌘Z on a rating brings the exercise back as he answered it (his words, the check), to rate again; one only revealed comes back unanswered", async () => {
  const t = await open();
  t.on("a", "typed and checked", true);
  await t.rate("a");
  t.on("b", "revealed in his head");
  await t.rate("b");
  await t.steps[1]!.undo!();
  expect(t.s.takeRestored("b")).toBeNull();
  await t.steps[0]!.undo!();
  expect(t.ids()).toEqual(["a", "b", "c"]);
  expect(t.s.takeRestored("a")).toBe("typed and checked");
  expect(t.s.takeRestored("a")).toBeNull();
});

test("a ⌘Z pressed while a rating saves waits, and goes to the history once it has", async () => {
  const t = await open({ slow: ["review"] });
  void t.rate("a");
  await tick();
  const key = { key: "z", metaKey: true };
  t.s.holdUndo(key);
  t.s.holdUndo(key);
  expect(t.pressed).toEqual([]);
  t.waiting[0]!.land();
  // One at a time: the second follows once the first has begun.
  await tick(); await tick();
  expect(t.pressed).toEqual([key, key]);
});

test("⌘Z then ⇧⌘Z pressed while a save is out go to the history in that order", async () => {
  const t = await open({ slow: ["review"] });
  void t.rate("a");
  await tick();
  const undo = { key: "z", metaKey: true };
  const redo = { key: "z", metaKey: true, shiftKey: true };
  t.s.holdUndo(undo);
  t.s.holdUndo(redo);
  t.waiting[0]!.land();
  await tick(); await tick();
  expect(t.pressed).toEqual([undo, redo]);
});

test("the last rating ends the session on the end screen, and ⌘Z there opens it again on that exercise", async () => {
  const t = await open({ queue: [due("a")] });
  await t.rate("a");
  await tick();
  expect(t.wrote("session end")).toEqual(["session end S1"]);
  expect(t.s.end?.session).toBe(receipt);
  expect(t.closed).toBe(0);
  await t.steps[0]!.undo!();
  expect(t.calls.slice(-2)).toEqual(["review a --undo=t1", "session reopen S1"]);
  expect(t.s.end).toBeNull();
  expect(t.ids()).toEqual(["a"]);
  // Open again, leaving ends it again, with nothing rated: it just closes.
  await t.s.finish();
  expect(t.wrote("session end")).toHaveLength(2);
  expect(t.closed).toBe(1);
});

test("a session whose ending fails to save says his ratings are kept and offers Try again, which ends the same session (real-use round 13)", async () => {
  const t = await open({ failEnd: 2 });
  await t.rate("a");
  await t.s.finish();
  expect(t.said).toEqual(["error: Your ratings are saved, but this session’s end wasn’t: Session disk unavailable"]);
  expect([t.closed, t.offered.length]).toEqual([1, 1]);
  // Still failing: said again, with another Try again.
  t.offered[0]!();
  await tick();
  expect([t.said.length, t.offered.length]).toEqual([2, 2]);
  t.offered[1]!();
  await tick();
  expect(t.wrote("session end")).toEqual(["session end S1", "session end S1", "session end S1"]);
  expect(t.said[2]).toBe("Session ended.");
});

test("while a session's end is being saved it says it is finishing, and no longer once it has (real-use round 13)", async () => {
  const t = await open({ slow: ["session"] });
  t.waiting[0]!.land();
  await tick();
  await t.rate("a");
  expect(t.s.finishing).toBe(false);
  const ending = t.s.finish();
  await tick();
  expect(t.s.finishing).toBe(true);
  t.waiting[1]!.land();
  await ending;
  expect(t.s.finishing).toBe(false);
});

test("Leave or Esc while a rating saves waits for the save, then ends the session once: the press is not lost (F1012)", async () => {
  const t = await open({ slow: ["review"] });
  void t.rate("a");
  await tick();
  await t.s.finish(false);
  await t.s.finish(false);
  expect(t.wrote("session end")).toEqual([]);
  t.waiting[0]!.land();
  await tick();
  await tick();
  expect(t.wrote("review")).toHaveLength(1);
  expect(t.wrote("session end")).toEqual(["session end S1"]);
  expect([t.closed, t.s.end]).toEqual([1, null]);
  // Pressed again after it has ended: nothing more.
  await t.s.finish(false);
  expect(t.wrote("session end")).toEqual(["session end S1"]);

  // The Leave button asks for the end screen: it shows once the rating has saved.
  const u = await open({ slow: ["review"] });
  void u.rate("a");
  await tick();
  await u.s.finish();
  u.waiting[0]!.land();
  await tick();
  await tick();
  expect(u.wrote("session end")).toEqual(["session end S1"]);
  expect(u.s.end).not.toBeNull();
});

test("closed mid-save (a click away from the quick quiz): the session ends by its id, the rating still lands, and its ⌘Z then only changes the log", async () => {
  const t = await open({ slow: ["review"], quick: true });
  void t.rate("a");
  await tick();
  t.stop();
  t.s.leave();
  t.s.gone();
  expect(t.wrote("session end")).toEqual(["session end S1"]);
  t.waiting[0]!.land();
  await tick();
  expect(t.steps.map((x) => x.name)).toEqual(["Rating"]);
  t.waiting.length = 0;
  void t.steps[0]!.undo!();
  await tick();
  t.waiting[0]!.land();
  await tick();
  expect(t.waiting[0]!.args).toEqual(["review", "a", "--undo=t1"]);
  expect(t.logged).toBe(1);
  // Given again after it closed, it goes in with no session: that one has ended.
  void t.steps[0]!.redo!();
  await tick();
  expect(t.waiting[1]!.args.some((a) => a.startsWith("--session"))).toBe(false);
});

test("closed before the session began: it ends at once, by its id, when it has", async () => {
  const t = await open({ slow: ["session"], begin: false });
  const stop = t.s.begin();
  stop();
  t.s.leave();
  t.waiting[0]!.land();
  await tick();
  expect(t.calls).toEqual(["session start", "due --review --start --with-today --with-first", "session end S1"]);
  expect(t.ids()).toBeNull();
});

test("the queue is asked for beside the session's start, and shown only once the session has its id", async () => {
  const t = await open({ slow: ["session"] });
  expect(t.calls).toEqual(["session start", "due --review --start --with-today --with-first"]);
  expect(t.ids()).toBeNull();
  t.waiting[0]!.land();
  await tick();
  expect(t.ids()).toEqual(["a", "b", "c"]);
  // A queue that fails to load says so, and Try again keeps the one session.
  const broken = await open({ slow: ["due"] });
  broken.waiting[0]!.fail("Library busy");
  await tick();
  expect(broken.s.error).toBe("Library busy");
  broken.s.begin();
  broken.waiting[1]!.land();
  await tick();
  expect([broken.ids(), broken.wrote("session start").length]).toEqual([["a", "b", "c"], 1]);
});

// F1837
test("a session opens on the queue What to review asked for, and asks itself for any other", async () => {
  const { askAhead } = await import("../src/ahead");
  const { openingArgs, pickArgs } = await import("../src/review-session");
  const w = g.window;
  g.window = { __TAURI_INTERNALS__: { invoke: async () => ({ queue: [due("ahead")], today: today() }) } };
  try {
    askAhead(...openingArgs(pickArgs(null)));
    const t = await open();
    await tick();
    expect(t.calls).toEqual(["session start"]);
    expect(t.ids()).toEqual(["ahead"]);
    askAhead(...openingArgs(pickArgs(["writing"])));
    expect((await open()).ids()).toEqual(["a", "b", "c"]);
    expect((await open()).wrote("due")).toHaveLength(1);
  } finally {
    g.window = w;
  }
});

test("left before rating anything: it closes with no end screen, and with nothing due it says why", async () => {
  const t = await open();
  await t.s.finish();
  expect([t.closed, t.s.end, t.said]).toEqual([1, null, []]);
  const none = await open({ queue: [], today: today({ due: 0, exercises: 4 }) });
  await tick();
  expect(none.closed).toBe(1);
  expect(none.said).toEqual(["All caught up. Nothing is due right now."]);
  // The quick quiz says so in its window and waits for Esc.
  const quick = await open({ queue: [], quick: true });
  await tick();
  expect([quick.closed, quick.wrote("session end")]).toEqual([0, []]);
});

test("Later puts the exercise at the end and records nothing; ⌘Z brings it back as he had it, its clock going on", async () => {
  const t = await open();
  t.on("a", "half typed");
  expect(t.s.later()).toBe(true);
  // The screen hears of it, so a session begun later that day does not open on this one.
  expect(t.puts).toEqual(["a true"]);
  expect(t.ids()).toEqual(["b", "c", "a"]);
  expect(t.wrote("review")).toEqual([]);
  expect([t.s.done, t.s.reviewed, t.s.activeMs]).toEqual([0, 0, 0]);
  await t.steps[0]!.undo!();
  expect(t.ids()).toEqual(["a", "b", "c"]);
  expect(t.s.takeRestored("a")).toBe("half typed");
  expect(t.s.takeRestored("a")).toBeNull();
  await t.steps[0]!.redo!();
  expect(t.ids()).toEqual(["b", "c", "a"]);
  // No exercise on screen to put off (still loading, its editor open): nothing happens.
  t.on(null);
  expect(t.s.later()).toBe(false);
});

test("Later on every exercise left ends the session with them still due; ⌘Z opens it again on the last", async () => {
  const t = await open({ queue: [due("a"), due("b")] });
  await t.rate("a");
  t.on("b");
  expect(t.s.later()).toBe(true);
  await tick();
  expect(t.s.end).not.toBeNull();
  expect(t.ids()).toEqual(["b"]);
  await t.steps[1]!.undo!();
  expect(t.calls.at(-1)).toBe("session reopen S1");
  expect(t.s.end).toBeNull();
});

test("a Later whose exercise has left the session leaves the history, and the press goes on to the step before", async () => {
  const t = await open();
  t.on("a");
  t.s.later();
  t.s.stillDue(new Map(["b", "c"].map((id) => [id, due(id)])), true, false);
  expect(t.ids()).toEqual(["b", "c"]);
  await t.steps[0]!.undo!();
  await tick();
  expect(t.steps[0]!.gone).toBe(true);
  expect(t.pressed).toEqual(["undo"]);
});

test("Move on leaves the exercise in front with no rating; not while a rating is out, and not once another is in front", async () => {
  // Real-use round 19: answered here, rated in another window. A press while a rating was still saving skipped the next one too.
  const t = await open();
  t.on("a");
  expect(t.s.passBy("b")).toBe(false);
  t.s.busy = true;
  expect(t.s.passBy("a")).toBe(false);
  t.s.busy = false;
  expect(t.ids()![0]).toBe("a");
  const done = t.s.done;
  expect(t.s.passBy("a")).toBe(true);
  expect(t.ids()![0]).toBe("b");
  expect(t.s.done).toBe(done);
});

test("an exercise retired since stays out when an older rating is taken back", async () => {
  const t = await open();
  await t.rate("a");
  expect(await t.s.retire({ id: "b", state: "live" }, false)).toBe(true);
  expect(t.ids()).toEqual(["c"]);
  expect(t.steps.map((x) => x.name)).toEqual(["Rating", "Exercise retired"]);
  await t.steps[0]!.undo!();
  expect(t.ids()).toEqual(["a", "c"]);
  await t.steps[1]!.undo!();
  expect(t.wrote("card restore")).toEqual(["card restore b --state=live"]);
});

test("Undo of a retired or deleted exercise puts it in front of him again as he had it, from the end screen too, and Redo takes it out", async () => {
  const t = await open({ queue: [due("a"), due("b")] });
  await t.rate("a");
  t.on("b", "half an answer");
  expect(await t.s.retire({ id: "b", state: "draft" }, true)).toBe(true);
  expect(t.ids()).toEqual([]);
  await tick();
  expect(t.s.end).not.toBeNull();
  await t.steps[1]!.undo!();
  expect(t.s.end).toBeNull();
  expect(t.wrote("session reopen")).toEqual(["session reopen S1"]);
  expect(t.ids()).toEqual(["b"]);
  expect(t.s.takeRestored("b")).toBe("half an answer");
  expect(t.said).toEqual([]);
  const redone = t.steps[1]!.redo!();
  expect(t.s.busy).toBe(true); // nothing else is retired or rated until it is out
  await redone;
  expect(t.ids()).toEqual([]);
});

test("the day's goal closing is said once and the session goes on; taking that rating back opens it again", async () => {
  const t = await open({ today: today({ goal_ms: 1, active_ms: 0 }) });
  t.s.clock(5000);
  await t.rate("a");
  expect(t.s.goalSaid).toBe(true);
  expect(t.ids()).toEqual(["b", "c"]);
  expect(t.wrote("session end")).toEqual([]);
  // The next rating takes the note down, and it is not said again.
  await t.rate("b");
  expect(t.s.goalSaid).toBe(false);
  await t.steps[1]!.undo!();
  await t.steps[0]!.undo!();
  expect(t.s.activeMs).toBe(0);
  t.s.clock(5000);
  await t.rate("a");
  expect(t.s.goalSaid).toBe(true);
});

test("the rating that closed the goal, taken back and given again (⇧⌘Z), closes it again: said in Review, the quick quiz ends (real-use round 17)", async () => {
  const t = await open({ today: today({ goal_ms: 1 }) });
  t.s.clock(5000);
  await t.rate("a");
  expect(t.s.goalSaid).toBe(true);
  await t.steps[0]!.undo!();
  expect(t.s.goalSaid).toBe(false);
  await t.steps[0]!.redo!();
  expect(t.ids()).toEqual(["b", "c"]);
  expect(t.s.goalSaid).toBe(true);

  const q = await open({ today: today({ goal_ms: 1 }), quick: true });
  q.s.clock(5000);
  await q.rate("a");
  await tick();
  expect(q.s.end).not.toBeNull();
  await q.steps[0]!.undo!();
  expect(q.s.end).toBeNull();
  await q.steps[0]!.redo!();
  await tick();
  expect(q.s.end).not.toBeNull();
});

test("a goal that closes on a miss gets one likely recall first (D177); the quick quiz ends at its goal", async () => {
  const t = await open({ today: today({ goal_ms: 1 }), queue: [due("a"), due("b", { retrievability: 0.5 }), due("c", { retrievability: 0.9 })] });
  t.s.clock(5000);
  await t.rate("a", 1);
  expect(t.s.goalSaid).toBe(false);
  expect(t.ids()).toEqual(["c", "b", "a"]);
  await t.rate("c");
  expect(t.s.goalSaid).toBe(true);

  const q = await open({ today: today({ goal_ms: 1 }), quick: true });
  q.s.clock(5000);
  await q.rate("a");
  await tick();
  expect(q.wrote("session end")).toEqual(["session end S1"]);
  expect(q.s.end).not.toBeNull();
});

test("the rating that ends a session never shows the next exercise first: the quick quiz at its goal, two minutes at their end (F997)", async () => {
  const q = await open({ today: today({ goal_ms: 1 }), quick: true });
  q.s.clock(5000);
  await q.rate("a");
  await tick();
  expect(q.s.end).not.toBeNull();
  // The exercise he just rated stayed the one on screen while the ending was fetched: the queue never moved on.
  expect(q.ids()![0]).toBe("a");
  // A rating that does not end it moves on as ever.
  const on = await open({ quick: true });
  on.s.clock(5000);
  await on.rate("a");
  expect(on.ids()![0]).toBe("b");
});

test("a queue held by the rating that ended the session is dropped when that rating is taken back: the next rating's own queue shows, its miss coming back", async () => {
  const q = await open({ today: today({ goal_ms: 3000 }), quick: true });
  q.s.clock(5000);
  await q.rate("a");
  await tick();
  expect(q.s.end).not.toBeNull();
  await q.steps[0]!.undo!();
  expect(q.ids()).toEqual(["a", "b", "c"]);
  // Rated again, faster and as a miss: the goal stays open, and the miss is due again in this session.
  q.s.clock(1000);
  await q.rate("a", 1);
  await tick();
  expect(q.s.end).toBeNull();
  expect(q.ids()).toContain("a");
  expect(q.ids()![0]).not.toBe("a");
});

test("Leave pressed while a rating saves is let go when that save fails: the exercise stays, to rate again", async () => {
  const t = await open({ slow: ["review"] });
  const rating = t.s.rate({ card: card("a"), rating: 3, answer: "", grade: null, inHead: false, noteSeen: true, saved: () => {} });
  await tick();
  await t.s.finish(false);
  t.waiting[0]!.fail("The library is locked.");
  await rating;
  await tick();
  expect(t.wrote("session end")).toEqual([]);
  expect(t.closed).toBe(0);
  expect(t.ids()).toEqual(["a", "b", "c"]);
});

test("a two-minute session ends itself at the rating that passes two minutes, after one likely recall if that was a miss (D365)", async () => {
  const t = await open({ queue: [due("a"), due("b"), due("c"), due("d")] });
  t.s.short = 120_000;
  t.s.clock(50_000);
  await t.rate("a");
  await tick();
  expect(t.s.end).toBeNull();
  t.s.clock(80_000);
  await t.rate("b");
  await tick();
  expect(t.wrote("session end")).toEqual(["session end S1"]);
  expect(t.s.end).not.toBeNull();

  // Past two minutes on a miss: one he will likely recall first, so the session doesn't end on a failure (D177).
  const m = await open({ queue: [due("a"), due("b", { retrievability: 0.5 }), due("c", { retrievability: 0.9 })] });
  m.s.short = 120_000;
  m.s.clock(130_000);
  await m.rate("a", 1);
  await tick();
  expect(m.s.end).toBeNull();
  expect(m.ids()![0]).toBe("c");
  m.s.clock(5000);
  await m.rate("c");
  await tick();
  expect(m.s.end).not.toBeNull();

  // Given again with ⇧⌘Z after ⌘Z took it back from the end screen, the rating ends the session again.
  await t.steps.at(-1)!.undo!();
  await tick();
  expect(t.s.end).toBeNull();
  t.on("b");
  await t.steps.at(-1)!.redo!();
  await tick();
  expect(t.s.end).not.toBeNull();

  // A session without it flows on.
  const f = await open();
  f.s.clock(130_000);
  await f.rate("a");
  await tick();
  expect(f.s.end).toBeNull();
});

test("one write at a time on the exercise on screen: an edit holds a rating off until it has saved", async () => {
  const t = await open();
  let done!: () => void;
  const edit = t.s.hold(() => new Promise<void>((r) => (done = r)));
  await t.rate("a");
  expect(t.wrote("review")).toEqual([]);
  expect(await t.s.hold(async () => {})).toBe(false);
  done();
  expect(await edit).toBe(true);
  await t.rate("a");
  expect(t.wrote("review")).toHaveLength(1);
});

test("the next exercise loads ahead and is used only when a rating or a Later moved on to it", async () => {
  const t = await open();
  t.s.loadAhead("b");
  t.s.loadAhead("b");
  expect(t.wrote("card show b")).toHaveLength(1);
  // Something else moved the session (an undo, an edit): it loads afresh.
  expect(t.s.takeAhead("b")).toBeUndefined();
  t.s.loadAhead("b");
  await t.rate("a");
  expect((await t.s.takeAhead("b"))?.id).toBe("b");
  expect(t.s.takeAhead("b")).toBeUndefined();
});

// Code review of #533: the held ⌘Z goes on as soon as the rating has landed, which can be before the screen has
// drawn the exercise after it. The exercise then comes back as the same entry, and a screen that only compared
// entries would leave it answered and marked, its rating gone.
test("an exercise ⌘Z brings back is a new showing, even when the screen never drew the one between", async () => {
  const t = await open({ slow: ["review"] });
  const shownAs = t.s.turn;
  void t.rate("a");
  await tick();
  t.s.holdUndo({ key: "z" });
  t.waiting[0]!.land();
  await tick();
  expect(t.pressed).toHaveLength(1);
  void t.steps[0]!.undo!();
  await tick();
  t.waiting[1]!.land();
  await tick();
  expect(t.ids()).toEqual(["a", "b", "c"]);
  expect(t.s.turn).toBe(shownAs + 2);
});

// F617
test("a rating's undo that arrives while another rating saves is refused, not counted as done", async () => {
  const t = await open({ slow: ["review"] });
  void t.rate("a");
  await tick();
  t.waiting[0]!.land();
  await tick();
  void t.rate("b");
  await tick();
  // Past Review's own keys (the palette open over it, the phone's shake): the history asks for a's rating back.
  expect(t.steps[0]!.undo!()).rejects.toThrow("Still saving. Try again in a moment.");
  expect(t.wrote("review a --undo")).toEqual([]);
  t.waiting[1]!.land();
  await tick();
  expect([t.s.done, t.s.reviewed]).toEqual([2, 2]);
});

// Use the real window history: its queued callbacks can run after a step entered Redo.
function withHistory(t: Awaited<ReturnType<typeof open>>) {
  const h = new History();
  t.s.screen.notify = (message, kind, undo, redo) => {
    const step = { message, undo: undo!, redo };
    if (undo) h.push(step);
    return Object.assign(() => h.forget(step), { undo: () => h.take(step), hold: (p: Promise<unknown>) => h.hold(step, p) });
  };
  const press = () => t.s.busy ? t.s.holdUndo({ key: "z", metaKey: true }) : h.undo();
  t.s.screen.press = press;
  return { h, press };
}

test("two Undos held during review saving can both be redone in the same session", async () => {
  const t = await open({ slow: ["review"] });
  const { h, press } = withHistory(t);
  void t.rate("a");
  await tick(); t.waiting[0]!.land(); await tick();
  void t.rate("b");
  await tick(); t.waiting[1]!.land(); await tick();
  press();
  await tick();
  press();
  t.waiting[2]!.land();
  await tick(); t.waiting[3]!.land(); await tick();
  expect(t.s.done).toBe(0);
  h.redo();
  await tick(); t.waiting[4]!.land(); await tick();
  h.redo();
  await tick();
  expect(t.waiting).toHaveLength(6);
  t.waiting[5]!.land(); await tick();
  expect(t.s.done).toBe(2);
  expect(t.ids()).toEqual(["c"]);
  expect(t.wrote("review").slice(-2).every((c) => c.includes("--session=S1"))).toBe(true);
  t.stop(); t.s.gone();
});

test("end-screen Undo stays removed when reopening fails and can be redone after recovery", async () => {
  const options = { queue: [due("a")], failReopen: true };
  const t = await open(options);
  const { h } = withHistory(t);
  await t.rate("a"); await tick();
  expect(t.s.end).not.toBeNull();
  t.s.undoLast(); await tick();
  expect([t.s.done, t.s.reviewed, t.s.canUndo, h.canUndo]).toEqual([0, 0, false, false]);
  expect(t.s.end).toBeNull();
  expect(t.ids()).toEqual(["a"]);
  t.s.undoLast(); await tick();
  expect(t.wrote("review a --undo")).toHaveLength(1);
  options.failReopen = false;
  h.redo(); await tick();
  expect(t.s.done).toBe(1);
  expect(t.wrote("session reopen")).toHaveLength(2);
  expect(t.wrote("session end")).toHaveLength(2);
  t.stop(); t.s.gone();
});

test("a session that can't be opened again after an end-screen Undo still takes his next rating, in no session (F618)", async () => {
  const options = { queue: [due("a")], failReopen: true };
  const t = await open(options);
  withHistory(t);
  await t.rate("a"); await tick();
  t.s.undoLast(); await tick();
  await t.rate("a"); await tick();
  const ratings = t.wrote("review a --rating");
  expect(ratings).toHaveLength(2);
  expect(ratings[1]).not.toContain("--session=");
  expect(t.s.done).toBe(1);
  t.stop(); t.s.gone();
});

test("time in a source opened from Review is reading, not review: two minutes there add nothing to the exercise's clock (F996)", async () => {
  const t = await open();
  const real = Date.now;
  let now = real();
  Date.now = () => now;
  try {
    t.s.clock();
    now += 19_000;
    t.s.aside(true); // Open in source: Review is paused under the Reader
    now += 120_000;
    t.s.aside(false); // Back to Review
    now += 1_000;
    await t.rate("a");
    expect(t.wrote("review")[0]).toContain("--elapsed-ms=20000");
    // The window hidden and shown again while he reads the source never restarts the clock.
    t.s.clock();
    t.s.aside(true);
    t.s.away(true);
    now += 60_000;
    t.s.away(false);
    now += 60_000;
    t.s.aside(false);
    now += 3_000;
    await t.rate("b");
    expect(t.wrote("review")[1]).toContain("--elapsed-ms=3000");
  } finally {
    Date.now = real;
  }
});

test("time with Ore out of sight is not review time: an hour in the background adds nothing to the exercise's clock (F730)", async () => {
  const t = await open();
  const real = Date.now;
  let now = real();
  Date.now = () => now;
  try {
    t.s.clock();
    now += 20_000;
    t.s.away(true);
    now += 3_600_000;
    t.s.away(false);
    now += 10_000;
    await t.rate("a");
    expect(t.wrote("review")[0]).toContain("--elapsed-ms=30000");
    expect(t.s.activeMs).toBe(30_000);
    // Rated while still out of sight (a key from a script, the quick quiz closing): the time away so far is left out too.
    t.s.clock();
    now += 5_000;
    t.s.away(true);
    now += 600_000;
    await t.rate("b");
    expect(t.wrote("review")[1]).toContain("--elapsed-ms=5000");
    // The next exercise showed while he was away: its clock starts when he is back.
    t.s.clock();
    now += 600_000;
    t.s.away(false);
    now += 2_000;
    await t.rate("c");
    expect(t.wrote("review")[2]).toContain("--elapsed-ms=2000");
  } finally {
    Date.now = real;
  }
});

test("⌘Z from the end screen after a Later doesn't count the time spent there: the exercise's clock goes on from the Later (D192, F916)", async () => {
  const t = await open({ queue: [due("a"), due("b")] });
  const real = Date.now;
  let now = real();
  Date.now = () => now;
  try {
    await t.rate("a");
    t.s.clock();
    t.on("b");
    now += 2_000;
    expect(t.s.later()).toBe(true); // the last one put off: the session ends
    await tick();
    expect(t.s.end).not.toBeNull();
    now += 180_000; // three minutes on the end screen
    await t.steps[1]!.undo!();
    expect(t.s.end).toBeNull();
    now += 1_000;
    await t.rate("b");
    expect(t.wrote("review b")[0]).toContain("--elapsed-ms=3000");
  } finally {
    Date.now = real;
  }
});

// A session across midnight (F184, F365, F373). These were three iPhone journeys that moved a faked page clock and
// then waited real seconds for the end ring; the rule is the session's, so it is pinned here on a set clock, and
// lap.test.tsx draws the ring from what the session hands it.
const MIN = 60_000;
/** A session begun at 23:55 on a day with five minutes already reviewed, whose `today` answers what the test says
 *  the day holds; `fail` makes that read fail. */
async function late(queue = ["a", "b", "c", "d"], quick = false) {
  setSystemTime(new Date(2026, 0, 5, 23, 55));
  const day = { now: today({ active_ms: 5 * MIN }), fail: false };
  const t = await open({ queue: queue.map((id) => due(id)), today: day.now, quick });
  t.route((args, canned) => (args[0] !== "today" ? Promise.resolve(canned()) : day.fail ? Promise.reject(new Error("The library is busy.")) : Promise.resolve(day.now)));
  /** `ms` more on the clock, then a rating of the exercise in front. */
  const rate = async (id: string, ms: number) => {
    t.s.clock();
    setSystemTime(new Date(Date.now() + ms));
    await t.rate(id);
  };
  return { t, day, rate };
}

test("a session across midnight counts only the new day's minutes toward its goal: 4 before and 6 after never meet a goal of 10 (F184)", async () => {
  try {
    const { t, day, rate } = await late();
    await rate("a", 2 * MIN);
    await rate("b", 2 * MIN);
    expect(t.s.activeMs).toBe(4 * MIN);
    // 00:02: the new day holds only what is rated in it.
    day.now = today({ active_ms: 3 * MIN });
    await rate("c", 3 * MIN);
    expect(t.s.activeMs).toBe(3 * MIN);
    day.now = today({ active_ms: 6 * MIN });
    await rate("d", 3 * MIN);
    await tick();
    expect(t.s.activeMs).toBe(6 * MIN);
    expect(t.s.goalSaid).toBe(false);
    expect(t.s.end).toMatchObject({ turned: true, before: { active_ms: 0, met: false } });
    // The same minutes in one day do meet it.
    setSystemTime(new Date(2026, 0, 5, 12, 0));
    const one = await open({ queue: ["a", "b", "c", "d", "e"].map((id) => due(id)) });
    for (const id of ["a", "b", "c", "d"]) {
      one.s.clock();
      setSystemTime(new Date(Date.now() + (id < "c" ? 2 : 3) * MIN));
      await one.rate(id);
    }
    expect(one.s.goalSaid).toBe(true);
  } finally {
    setSystemTime();
  }
});

test("a review left after midnight with no rating since shows the new day's minutes in its end ring, and the quick quiz's ring starts the new day at midnight (F365)", async () => {
  try {
    const { t, day, rate } = await late();
    await rate("a", 2 * MIN);
    // The next exercise stays open past midnight; nothing is rated on the new day, which holds none of this session.
    setSystemTime(new Date(2026, 0, 6, 0, 9));
    day.now = today({ active_ms: 0 });
    await t.s.finish();
    expect(t.s.end).toMatchObject({ turned: true, today: { active_ms: 0 }, before: { active_ms: 0 } });
    expect(t.s.activeMs).toBe(0);

    const q = await late(undefined, true);
    await q.rate("a", 2 * MIN);
    setSystemTime(new Date(2026, 0, 6, 0, 1));
    q.day.now = today({ active_ms: 0 });
    q.t.s.dayChanged();
    await tick();
    expect(q.t.s.activeMs).toBe(0);
    expect(q.t.s.start).toMatchObject({ active_ms: 0 });
  } finally {
    setSystemTime();
  }
});

test("ratings after midnight whose day could not be read still count as this session's on the end ring (F373, review of #443)", async () => {
  try {
    const { t, day, rate } = await late(["a", "b", "c", "d", "e"]);
    // 23:58, then two ratings on the new day while its read fails.
    await rate("a", 3 * MIN);
    day.fail = true;
    await rate("b", 3 * MIN);
    await rate("c", 3 * MIN);
    day.fail = false;
    day.now = today({ active_ms: 6 * MIN });
    await t.s.finish();
    // The ring runs up from the day without them, never from the day's whole count.
    expect(t.s.end).toMatchObject({ turned: true, today: { active_ms: 6 * MIN }, before: { active_ms: 0 } });
    expect(t.s.activeMs).toBe(6 * MIN);
  } finally {
    setSystemTime();
  }
});

test("Review this source on a source with no exercises says it has none and what makes them, not that none are due (real-use round 5)", async () => {
  const { nothingDue } = await import("../src/review-session");
  expect(nothingDue(null, null, "K")).toBe("Nothing from this source is due right now.");
  expect(nothingDue(null, null, "K", true)).toBe("This source has no exercises yet. Mark Key points in it and Finish it: they start the next day.");
  // Only for a source: the whole library's own line stands.
  expect(nothingDue(null, null, undefined, true)).toBe("All caught up. Nothing is due right now.");
});

test("Review this source while its exercises are still being drafted says so, not that nothing is due (F734)", async () => {
  const { nothingDue } = await import("../src/review-session");
  const { drafting } = await import("../src/drafting");
  expect(nothingDue(null, null, "I")).toBe("Nothing from this source is due right now.");
  const done = drafting("I", new Promise<void>((r) => setTimeout(r, 5)));
  expect(nothingDue(null, null, "I")).toBe("This source’s exercises are still being drafted.");
  expect(nothingDue(null, null, "J")).toBe("Nothing from this source is due right now.");
  await done;
  // Drafted, or failed (which says so itself, with Try again): the plain line again.
  expect(nothingDue(null, null, "I")).toBe("Nothing from this source is due right now.");
  await drafting("I", Promise.reject(new Error("no"))).catch(() => {});
  expect(nothingDue(null, null, "I")).toBe("Nothing from this source is due right now.");
});

for (const fails of [false, true]) test(`F660: closing during a ${fails ? "failed" : "successful"} rating leaves an accurate stored receipt`, async () => {
  const { tempLibrary } = await import("../../../packages/core/test/helpers");
  const { createItem } = await import("../../../packages/core/src/items");
  const { writeNewCard } = await import("../../../packages/core/src/cards");
  const { startSession, endSession, readSessions, openSessionIds } = await import("../../../packages/core/src/sessions");
  const { recordReview } = await import("../../../packages/core/src/study");
  const { readReviews } = await import("../../../packages/core/src/reviews");
  const { rmSync } = await import("node:fs");
  const lib = await tempLibrary();
  try {
    const item = await createItem(lib, { type: "article", title: "Memory", body: "Testing helps memory." });
    const c = writeNewCard(lib, { kind: "card", item: item.meta.id, skills: [], topics: [], content_type: "fact", question: "What helps?", answer: "Testing", rubric: [] });
    let release!: () => void;
    const held = new Promise<void>((r) => { release = r; });
    let began!: () => void;
    const started = new Promise<void>((r) => { began = r; });
    let writing!: () => void;
    const writeStarted = new Promise<void>((r) => { writing = r; });
    const ends: Promise<unknown>[] = [];
    let id = "";
    const run = (async (...args: string[]) => {
      if (args[0] === "session" && args[1] === "start") {
        const s = await startSession(lib); id = s.id; return s;
      }
      if (args[0] === "session" && args[1] === "end") {
        const end = endSession(lib, new Date(), false, args[2]); ends.push(end); return end;
      }
      if (args[0] === "today") return today();
      if (args[0] === "card" && args[1] === "show") return { state: "active" };
      if (args[0] === "due") { began(); const queue = [due(c.meta.id)]; return args.includes("--with-today") ? { today: today(), queue } : queue; }
      if (args[0] === "review") {
        writing(); await held;
        if (fails) throw new Error("save failed");
        return recordReview(lib, c.meta.id, { rating: 3, confidence: 2, session: args.find((a) => a.startsWith("--session="))!.slice(10) });
      }
      return null;
    }) as never;
    const s = new ReviewSession(true, run);
    s.screen = { notify: () => Object.assign(() => {}, { undo() {}, hold() {} }), onClose() {}, shown: () => null, unrated() {}, press() {} };
    const stop = s.begin();
    await started;
    const rating = s.rate({ card: card(c.meta.id), rating: 3, answer: "", grade: null, inHead: true, noteSeen: true });
    await writeStarted;
    stop(); s.leave(); s.gone();
    expect(ends).toHaveLength(1); // End is issued before releasing the held save, as the existing guard requires.
    await ends[0];
    expect(openSessionIds(lib)).not.toContain(id);
    release(); await rating; await tick(); await Promise.all(ends);
    expect(readReviews(lib)).toHaveLength(fails ? 0 : 1);
    expect(readSessions(lib).find((r) => r.type === "end" && r.id === id)?.reviews).toBe(fails ? 0 : 1);
    expect(openSessionIds(lib)).not.toContain(id);
  } finally { rmSync(lib.root, { recursive: true, force: true }); }
});

// History recovery pass: Review tells a rating Undo that can never apply by core's words, so the two must agree.
test("RATING_GONE matches both of core's words for a rating Undo that can never apply", async () => {
  const { RATING_GONE } = await import("../src/review-session");
  const core = await Bun.file(new URL("../../../packages/core/src/study.ts", import.meta.url)).text();
  const said = [...core.slice(core.indexOf("export async function undoReview")).matchAll(/throw new Error\("([^"]+)"\)/g)].slice(0, 2).map((m) => m[1]!);
  expect(said.sort()).toEqual(["it was rated again after that", "that rating is no longer in the library"]);
  for (const s of said) expect(RATING_GONE.test(s)).toBe(true);
});

test("Review this source on a finished source with no exercises offers to draft them, and says how that went (real-use round 12)", async () => {
  let fail = true;
  const t = await open({ begin: false, queue: [], shown: { title: "DNS", status: "done" }, enrich: () => (fail ? Promise.reject(new Error("codex took too long")) : { item: "K", cards: [{}] }) });
  t.s.source = "K";
  const stop = t.s.begin();
  for (let i = 0; i < 6; i++) await tick();
  expect(t.closed).toBe(1);
  expect(t.said).toEqual(["error: “DNS” is finished, but no exercises were drafted from it."]);
  // Try again drafts them; a failure says why, with the way back still there.
  t.offered.at(-1)!();
  for (let i = 0; i < 6; i++) await tick();
  expect(t.calls.filter((c) => c.startsWith("enrich"))).toEqual(["enrich K"]);
  expect(t.said.at(-1)).toBe("error: Exercises for “DNS” weren’t drafted: codex took too long");
  fail = false;
  t.offered.at(-1)!();
  for (let i = 0; i < 6; i++) await tick();
  expect(t.said.at(-1)).toBe("Exercises for “DNS” drafted.");
  stop();
  // Not finished yet: the advice, as before.
  const u = await open({ begin: false, queue: [], shown: { title: "DNS", status: "toread" } });
  u.s.source = "K";
  u.s.begin();
  for (let i = 0; i < 6; i++) await tick();
  expect(u.said).toEqual(["This source has no exercises yet. Mark Key points in it and Finish it: they start the next day."]);
});

test("a finished source whose questions his exercises already ask says so, on the Mac and the iPhone", async () => {
  // Nothing failed, and there is nothing to draft. The iPhone promised exercises after a Finish he had done.
  const v = await open({ begin: false, queue: [], shown: { title: "DNS", status: "done", all_asked: true } });
  v.s.source = "K";
  v.s.begin();
  for (let i = 0; i < 6; i++) await tick();
  expect(v.said).toEqual(["“DNS” needs no new exercises: ones you have already ask its questions."]);
  // The iPhone's build is another program: the same test there.
  if (process.env.VITE_PHONE === "1") return;
  const p = Bun.spawn([process.execPath, "test", import.meta.path, "-t", "on the Mac and the iPhone"], { env: { ...process.env, VITE_PHONE: "1" }, stdout: "ignore", stderr: "pipe" });
  const said = await new Response(p.stderr).text();
  expect(await p.exited, said).toBe(0);
  expect(said).toContain("1 pass");
});

// Found by the test below (2026-12-04), its shortest failing order: held presses go to the history one after the
// other with no draw between them, so the screen still names the exercise from before. Later again (⇧⌘Z) asked the
// screen what was in front, was told the old one, gave up its step and passed the press on to the rating under it,
// which then went into the log with no session while Review still showed that exercise unrated.
test("⌘Z, ⌘Z, ⇧⌘Z held while a rating saves: Later is put off again by ⇧⌘Z, and no rating goes in behind the session's back (F1219)", async () => {
  const t = await open({ slow: ["review"] });
  const { h } = withHistory(t);
  const key = (redo: boolean) => (t.s.busy ? t.s.holdUndo({ key: "z", metaKey: true, shiftKey: redo }) : redo ? h.redo() : h.undo());
  t.s.screen.press = (k) => void key(k === "redo" || (typeof k === "object" && !!k.shiftKey));
  t.on("a");
  t.s.later();
  t.on("b");
  void t.rate("b", 1);
  await tick();
  key(false); key(false); key(true);
  t.waiting[0]!.land();
  await tick(); await tick();
  t.waiting[1]!.land();
  await tick(); await tick(); await tick();
  // The rating is taken back, Later is taken back and put off again: where he was before he rated.
  expect(t.wrote("review")).toEqual([expect.stringContaining("review b --rating=1"), "review b --undo=t1"]);
  expect(t.ids()).toEqual(["b", "c", "a"]);
  expect([t.s.done, t.s.reviewed]).toEqual([0, 0]);
  t.stop(); t.s.gone();
});

// Also found by the test below. Held presses were all sent to the history at once, and it starts each a moment
// later, so every one of them saw a session at rest: the ⇧⌘Z gave the last rating again, which ended the session,
// and the ⌘Z behind it arrived mid-ending and was refused with "Still saving. Try again in a moment."
test("⌘Z, ⇧⌘Z, ⌘Z held while the session ends: each waits for the one before, none is refused (F1220)", async () => {
  // Ended by its last exercise, and by the day's goal in the quick quiz with more still to come.
  for (const o of [{ queue: [due("a")] }, { quick: true, today: today({ goal_ms: 1 }) }]) {
    const t = await open({ ...o, slow: ["session"], begin: false });
    const failed: string[] = [];
    const h = new History((step, e) => void failed.push(`${step.message}: ${e instanceof Error ? e.message : e}`));
    t.s.screen.notify = (message, _kind, undo, redo) => {
      const step = { message, undo: undo!, redo };
      if (undo) h.push(step);
      return Object.assign(() => h.forget(step), { undo: () => h.take(step), hold: (p: Promise<unknown>) => h.hold(step, p) });
    };
    const key = (redo: boolean) => (t.s.busy ? t.s.holdUndo({ key: "z", metaKey: true, shiftKey: redo }) : redo ? h.redo() : h.undo());
    t.s.screen.press = (k) => void key(k === "redo" || (typeof k === "object" && !!k.shiftKey));
    // Every save to the session (its start, each end, each reopening) lands when the test says, oldest first.
    const land = async () => { t.waiting.shift()!.land(); for (let i = 0; i < 6; i++) await tick(); };
    const stop = t.s.begin();
    await tick();
    await land();
    t.s.clock(5000);
    t.on("a");
    await t.rate("a");
    await tick();
    // The session is ending by itself, its end still out.
    expect(t.s.busy).toBe(true);
    key(false); key(true); key(false);
    // The end, then ⌘Z's reopening, then the end ⇧⌘Z's rating brings, then the last ⌘Z's reopening.
    while (t.waiting.length) await land();
    stop();
    expect(failed).toEqual([]);
    // Taken back, given again, taken back: the exercise is up again and the log holds no rating of it.
    expect(t.wrote("review a")).toEqual([expect.stringContaining("--rating=3"), "review a --undo=t1", expect.stringContaining("--rating=3"), "review a --undo=t2"]);
    expect([t.ids()![0], t.s.reviewed, !!t.s.end]).toEqual(["a", 0, false]);
    t.s.gone();
  }
});

// A Later given again before the screen has drawn its exercise keeps what the step held, its clock too; once
// drawn, it takes what he has done to it since (code review of #694).
test("Later given again (⇧⌘Z) keeps the exercise as the step held it while another is still drawn, and as it is now once it is drawn", async () => {
  const t = await open();
  t.on("a", "as he had it");
  t.s.clock(4000);
  t.s.later();
  await t.steps[0]!.undo!();
  // Still drawn: b, which Later had moved on to.
  t.on("b", "b, untouched");
  t.s.clock(90_000);
  await t.steps[0]!.redo!();
  expect(t.ids()).toEqual(["b", "c", "a"]);
  await t.steps[0]!.undo!();
  expect(t.s.takeRestored("a")).toBe("as he had it");
  // Its own four seconds, not the ninety on the clock of the one that was drawn.
  await t.rate("a");
  const ms = Number(/--elapsed-ms=(\d+)/.exec(t.wrote("review a")[0]!)![1]);
  expect(ms).toBeGreaterThanOrEqual(4000);
  expect(ms).toBeLessThan(60_000);

  // Drawn, and answered since the ⌘Z: that is what Later again keeps.
  const d = await open();
  d.on("a", "as he had it");
  d.s.later();
  await d.steps[0]!.undo!();
  d.on("a", "answered since");
  await d.steps[0]!.redo!();
  await d.steps[0]!.undo!();
  expect(d.s.takeRestored("a")).toBe("answered since");
});

// Every order his presses and the saves can fall in (fast-check's scheduler, trial of 2026-12-04): rate, Later, ⌘Z
// and ⇧⌘Z pressed in any order, each press free to come before or after any save still out lands. The cases above
// each pin one order someone thought of; this looks for the ones nobody did, and a failure prints the shortest.
// The library here keeps a log as core does: a rating adds a line, its undo takes that line off, or is refused
// when it isn't that exercise's newest.
// The deep run asks for fifty times the normal number of schedules. Keep each test under
// the same 30-second hang guard, including a failed property and its shrinking.
const orders = Number(process.env.ORE_ORDERS ?? 300);
if (!Number.isSafeInteger(orders) || orders < 1) throw new Error("ORE_ORDERS must be a positive whole number");
// F1737
for (let from = 0; from < orders; from += 300) test("in any order of presses and saves, the session and the log agree once all is still" + (orders > 300 ? ` (batch ${1 + from / 300})` : ""), async () => {
  const press = fc.oneof(
    fc.record({ do: fc.constant("rate" as const), rating: fc.integer({ min: 1, max: 4 }) }),
    fc.constant({ do: "later" as const }),
    fc.constant({ do: "undo" as const }),
    fc.constant({ do: "redo" as const }),
  );
  await fc.assert(
    fc.asyncProperty(fc.scheduler(), fc.array(press, { minLength: 1, maxLength: Number(process.env.ORE_ORDERS_LEN ?? 8) }), async (sched, presses) => {
      const t = await open();
      const failed: string[] = [];
      const h = new History((step, e, what) => void failed.push(`${what} of ${step.message}: ${e instanceof Error ? e.message : e}`));
      t.s.screen.notify = (message, kind, undo, redo) => {
        const step = { message, undo: undo!, redo };
        if (undo) h.push(step);
        else if (kind === "error") failed.push(message);
        return Object.assign(() => h.forget(step), { undo: () => h.take(step), hold: (p: Promise<unknown>) => h.hold(step, p) });
      };
      // Review's keys: ⌘Z and ⇧⌘Z wait while a write is out, and go to the history otherwise.
      const key = (redo: boolean) => (t.s.busy ? t.s.holdUndo({ key: "z", metaKey: true, shiftKey: redo }) : redo ? h.redo() : h.undo());
      t.s.screen.press = (k) => void key(k === "redo" || (typeof k === "object" && !!k.shiftKey));

      const log: { id: string; ts: string; rating: number }[] = [];
      let n = 0, out = 0, together = 0;
      t.route((args, canned) => {
        const write = args[0] === "review";
        if (write) together = Math.max(together, ++out);
        return sched.schedule(Promise.resolve(), args.slice(0, 2).join(" ")).then(() => {
          if (!write) return canned();
          out--;
          const id = args[1]!;
          const undo = args.find((a) => a.startsWith("--undo="))?.slice(7);
          if (!undo) {
            const ts = `t${++n}`;
            log.push({ id, ts, rating: Number(args.find((a) => a.startsWith("--rating="))!.slice(9)) });
            return { ts };
          }
          const at = log.findIndex((l) => l.ts === undo);
          if (at < 0) throw new Error("that rating is no longer in the library");
          if (log.findLast((l) => l.id === id)!.ts !== undo) throw new Error("it was rated again after that");
          log.splice(at, 1);
          return null;
        });
      });

      const act = (p: (typeof presses)[number]) => {
        // Review has closed (every exercise put off before any was rated): nothing of it is left to press.
        if (t.closed) return;
        const id = t.s.queue?.[0]?.id;
        if (p.do === "undo" || p.do === "redo") return key(p.do === "redo");
        if (!id || t.s.end) return;
        t.on(id);
        if (p.do === "later") return void t.s.later();
        void t.s.rate({ card: card(id), rating: p.rating, answer: "", grade: null, inHead: false, noteSeen: true });
      };
      sched.scheduleSequence(presses.map((p, i) => ({ label: `${i}: ${p.do}${p.do === "rate" ? ` ${p.rating}` : ""}`, builder: async () => void act(p) })));
      // A press held while a save is out, and the session ending by itself, go on a timer.
      // A held press follows the one before on a timer of its own, so three quiet turns in a row.
      for (let quiet = 0; quiet < 3; quiet = sched.count() ? 0 : quiet + 1) {
        await sched.waitIdle();
        await tick();
      }

      expect(failed).toEqual([]);
      expect(together).toBeLessThanOrEqual(1);
      expect(t.s.busy).toBe(false);
      expect([t.s.reviewed, t.s.done]).toEqual([log.length, log.length]);
      // An exercise is still to come exactly when the log holds no rating of it, or one alone that is a miss: a
      // miss comes back once, and whatever he answers then, it has had its turn (D59).
      const left = ["a", "b", "c"].filter((id) => {
        const of = log.filter((l) => l.id === id);
        return !of.length || (of.length === 1 && of[0]!.rating === 1);
      });
      expect([...(t.s.queue ?? [])].map((e) => e.id).sort()).toEqual(left);
      // With none left the session has ended. (It may also end with some left: every one of them put off.)
      if (!left.length) expect(!!t.s.end || !!t.closed).toBe(true);
      t.stop();
      t.s.gone();
    }),
    { numRuns: Math.min(300, orders - from) },
  );
});

test("an empty return selection never names the backlog in the other skills", async () => {
  const { nothingDue } = await import("../src/review-session");
  expect(nothingDue(today({ returning: true, due: 900 }), ["one"])).toBe("Nothing is due in the skills you picked today. Exercises are ready in the others.");
  expect(nothingDue(today({ returning: false, due: 900 }), ["one"])).toContain("900 exercises wait");
});

// Month 7, all three learners: "Don't ask me these" was followed by another question about a plan in the same session.
test("the end asks for no plan once he has turned those questions off", async () => {
  for (const ask_plans of [true, false]) {
    const t = await open({ queue: [due("a")] });
    t.route((args, canned) => Promise.resolve(args[0] === "tries" ? [{ id: "t1" }] : args[0] === "settings" ? { review: { ask_plans } } : canned()));
    await t.rate("a");
    for (let i = 0; i < 9 && !t.s.end; i++) await tick();
    expect(t.s.end?.tries).toEqual(ask_plans ? [{ id: "t1" }] as never : []);
  }
});

// The Astra swarm of 2026-12-30: what an Undo, a Redo or a read of what is due meets when something else crosses it.

test("⌘Z held behind one that fails tries that one again, never the rating under it", async () => {
  const t = await open({ slow: ["review"] });
  const { h, press } = withHistory(t);
  for (const id of ["a", "b"]) {
    void t.rate(id);
    await tick(); t.waiting.shift()!.land(); await tick();
  }
  press();
  await tick();
  press();
  t.waiting.shift()!.fail("Disk full");
  await tick(); await tick(); await tick();
  expect(t.wrote("review").slice(2)).toEqual(["review b --undo=t2", "review b --undo=t2"]);
  t.waiting.shift()!.land();
  await tick();
  expect([t.ids(), t.s.done, h.undoName, h.redoName]).toEqual([["b", "c"], 1, "Rating", "Rating"]);
  t.stop(); t.s.gone();
});

test("Undo leaves out an exercise answered elsewhere since, and brings back the one it is for", async () => {
  const t = await open();
  await t.rate("a");
  t.s.stillDue(new Map([["c", due("c")]]), true, false); // b answered in the quick quiz
  expect(t.ids()).toEqual(["c"]);
  await t.steps[0]!.undo!();
  expect(t.ids()).toEqual(["a", "c"]);
});

test("a miss after one elsewhere is the retry: the exercise doesn't come a third time, and the one on screen stays", async () => {
  const t = await open();
  const turn = t.s.turn;
  t.s.stillDue(new Map(["a", "b", "c"].map((id) => [id, due(id, { relearn: id === "a" })])), true, false);
  expect([t.ids(), t.s.turn]).toEqual([["a", "b", "c"], turn]);
  await t.rate("a", 1);
  expect(t.ids()).toEqual(["b", "c"]);
});

test("an older rating's own Undo is refused while a newer one stands, and an older Redo while another exercise is open", async () => {
  const t = await open();
  await t.rate("a");
  await t.rate("b");
  await expect(t.steps[0]!.undo!()).rejects.toThrow("Undo the newer ratings first.");
  await t.steps[1]!.undo!();
  await t.steps[0]!.undo!();
  await expect(t.steps[1]!.redo!()).rejects.toThrow("Another exercise is open.");
  expect(t.wrote("review").filter((c) => c.includes("--rating"))).toHaveLength(2);
  expect([t.ids(), t.s.done]).toEqual([["a", "b", "c"], 0]);
});

test("what is still due, read before an Undo landed, is read again: the exercise it brought back stays", async () => {
  const t = await open({ slow: ["due"], begin: false });
  const stop = t.s.begin();
  await tick(); t.waiting.shift()!.land(); await tick();
  await t.rate("a");
  const available = t.s.availableExercises();
  await tick();
  await t.steps[0]!.undo!();
  t.waiting.shift()!.land([due("b"), due("c")]); // as it stood before the Undo
  await tick();
  t.waiting.shift()!.land([due("a"), due("b"), due("c")]);
  t.s.stillDue(await available, false, false);
  expect(t.ids()).toEqual(["a", "b", "c"]);
  stop();
});

test("a new exercise retired after a miss goes back to the draft its file held", async () => {
  const t = await open();
  t.route(async (args, canned) => (args[0] === "card" && args[1] === "retire" ? { was: "draft" } : canned()));
  await t.s.retire({ id: "a", state: "live" }, false);
  await t.steps[0]!.undo!();
  expect(t.wrote("card restore")).toEqual(["card restore a --state=draft"]);
});

test("leaving the end screen while an Undo saves keeps the session ended", async () => {
  for (const leaveAt of ["review", "session"]) {
    const t = await open({ queue: [due("a")], slow: [leaveAt], begin: false });
    const stop = t.s.begin();
    const land = async () => { t.waiting.shift()?.land(); await tick(); await tick(); };
    if (leaveAt === "session") await tick(), await land();
    else await tick();
    void t.rate("a");
    await tick();
    while (!t.s.end) await land();
    void t.steps[0]!.undo!();
    await tick();
    t.s.leave(); stop(); t.s.gone(); // the Undo, or the session's reopening, still out
    while (t.waiting.length) await land();
    const sessions = t.wrote("session").filter((c) => !c.startsWith("session start"));
    expect([leaveAt, sessions.at(-1)]).toEqual([leaveAt, "session end S1"]);
  }
});

test("a check that lands while its rating is given again goes on the new one", async () => {
  const t = await open({ slow: ["review"] });
  let land!: (g: Grade) => void;
  void t.s.rate({ card: card("a"), rating: 3, answer: "mine", grade: null, late: new Promise<Grade>((ok) => void (land = ok)), inHead: false, noteSeen: true });
  await tick(); t.waiting.shift()!.land(); await tick();
  void t.steps[0]!.undo!();
  await tick(); t.waiting.shift()!.land(); await tick();
  void t.steps[0]!.redo!();
  await tick();
  land({ rating: 2, ai: { vendor: "claude", model: "m", prompt_version: "grade@5" } } as Grade);
  await tick();
  t.waiting.shift()!.land();
  await tick();
  expect(t.wrote("review a").at(-1)).toBe("review a --grade=t2 --ai-rating=2 --ai-by=claude m grade@5");
});

test("Undo last rating is offered only while the window's history still holds that rating", async () => {
  const t = await open();
  let held = true;
  const { notify } = t.s.screen;
  t.s.screen.notify = (...a) => Object.assign(notify(...a), { live: () => held });
  await t.rate("a");
  expect(t.s.canUndo).toBe(true);
  held = false;
  expect(t.s.canUndo).toBe(false);
});

test("the Undo button stays while an undo saves, when its step is off the history", async () => {
  const t = await open();
  let held = true;
  const { notify } = t.s.screen;
  t.s.screen.notify = (...a) => Object.assign(notify(...a), { live: () => held });
  await t.rate("a");
  let land = () => {};
  t.route((_, canned) => new Promise((ok) => (land = () => ok(canned()))));
  held = false;
  const undoing = t.steps[0]!.undo!();
  await tick();
  expect([t.s.busy, t.s.canUndo]).toEqual([true, true]);
  land();
  await undoing;
  expect([t.s.busy, t.s.canUndo]).toEqual([false, false]);
});

for (const quick of [false, true]) test(`midnight drops yesterday's prefetched rating dates (${quick ? "quick quiz" : "Review"})`, async () => {
  try {
    const { t } = await late(undefined, quick);
    t.s.loadAhead("b");
    setSystemTime(new Date(2026, 0, 6, 0, 1));
    t.s.dayChanged();
    t.on("a");
    t.s.later();
    expect(t.s.takeAhead("b")).toBeUndefined();
  } finally { setSystemTime(); }
});

test("a new day's forecast belongs only to the same turn, including after undoing Later", async () => {
  try {
    setSystemTime(new Date(2026, 2, 7, 23, 59));
    const first = { ...card("a"), history: { next: { 1: "yesterday's forecast" } } } as CardFull;
    const t = await open({ first, slow: ["card"] });
    const a = (await t.s.takeAhead("a"))!;
    expect(t.s.forecast(a)?.next[1]).toBe("yesterday's forecast");
    setSystemTime(new Date(2026, 2, 8, 9, 0));
    t.s.dayChanged();
    const stale = t.s.refreshForecast(a);
    expect(t.s.forecast(a)).toBeUndefined();
    t.on("a", "typed and checked");
    t.s.later();
    await t.steps.at(-1)!.undo!();
    expect(t.s.takeRestored("a")).toBe("typed and checked");
    const fresh = t.s.refreshForecast(a);
    t.waiting[1]!.land({ ...a, history: { next: { 1: "tomorrow" } } });
    await fresh;
    t.waiting[0]!.land({ ...a, history: { next: { 1: "stale" } } });
    await stale;
    expect(t.s.forecast(a)?.next[1]).toBe("tomorrow");
    expect(t.wrote("card show a --review")).toHaveLength(2);
  } finally { setSystemTime(); }
});

test("an edit or the original after Bad version keeps the forecast from the command's starting day", async () => {
  const t = await open();
  const saved = { ...card("a"), answer: "Corrected", history: { next: { 1: "tomorrow" } } } as CardFull;
  try {
    setSystemTime(new Date(2026, 2, 7, 23, 59));
    const edited = await t.s.load("a", async () => saved);
    expect(t.s.forecast(edited)).toEqual(saved.history);
    await t.s.refreshForecast(edited);
    expect(t.wrote("card show")).toHaveLength(0);

    const reply = Promise.withResolvers<CardFull>();
    const pending = t.s.load("a", () => reply.promise);
    setSystemTime(new Date(2026, 2, 8, 0, 1));
    reply.resolve({ ...saved });
    const original = await pending;
    expect(t.s.forecast(original)).toBeUndefined();
    await t.s.refreshForecast(original);
    expect(t.wrote("card show a --review")).toHaveLength(1);
  } finally { setSystemTime(); }
});

test("a wording saved in the passage while paused reopens only that exercise and drops a stale prefetch", async () => {
  const { touches } = await import("../../../packages/cli/src/answers");
  const { store } = await import("../src/store");
  const edit = (id: string, save = Promise.resolve()) => store.writing(touches(["card", "set", id, "--answer=Correction"]), save);
  const t = await open();
  t.on("a");
  t.s.later();
  const turn = t.s.turn;
  t.s.loadAhead("c");
  const leave = t.s.aside(true);
  try {
    await edit("a");
    await edit("b", Promise.reject(new Error("failed"))).catch(() => {});
    expect(t.s.turn).toBe(turn);
    await edit("c");
    expect(t.s.turn).toBe(turn);
    await edit("b");
    expect(t.s.turn).toBeGreaterThan(turn);
    expect(t.ids()).toEqual(["b", "c", "a"]);
  } finally {
    leave?.();
    t.s.aside(false);
  }
  await t.rate("b");
  expect(t.s.takeAhead("c")).toBeUndefined();
  expect(t.wrote("session start")).toHaveLength(1);
});

test("an exercise retired from the passage leaves the paused session; one retired and brought back stays", async () => {
  const { touches } = await import("../../../packages/cli/src/answers");
  const { store } = await import("../src/store");
  const t = await open({ retired: ["a"] });
  const leave = t.s.aside(true);
  for (const id of ["a", "b"]) await store.writing(touches(["card", "retire", id]), Promise.resolve());
  await store.writing(touches(["card", "restore", "b"]), Promise.resolve());
  leave?.();
  t.s.aside(false);
  await tick();
  expect(t.ids()).toEqual(["b", "c"]);
  await t.rate("b");
  expect(t.ids()).toEqual(["c"]);
});

test("the exercise on screen, retired and brought back in the passage, keeps its checked answer", async () => {
  const { touches } = await import("../../../packages/cli/src/answers");
  const { store } = await import("../src/store");
  const t = await open();
  const turn = t.s.turn;
  t.s.aside(true);
  for (const sub of ["retire", "restore"]) await store.writing(touches(["card", sub, "a"]), Promise.resolve());
  t.s.aside(false);
  await tick();
  expect(t.ids()).toEqual(["a", "b", "c"]);
  expect(t.s.turn).toBe(turn);
});

test("one retired from the passage leaves once a write that was out is done, and an Undo back in Review returns it", async () => {
  const { touches } = await import("../../../packages/cli/src/answers");
  const { store } = await import("../src/store");
  const rig: { retired: string[] } = { retired: ["b"] };
  const t = await open(rig);
  t.s.aside(true);
  await store.writing(touches(["card", "retire", "b"]), Promise.resolve());
  const write = Promise.withResolvers<void>();
  const held = t.s.hold(() => write.promise);
  t.s.aside(false);
  await tick();
  expect(t.ids()).toEqual(["a", "b", "c"]);
  write.resolve();
  await held;
  await tick();
  expect(t.ids()).toEqual(["a", "c"]);
  await t.rate("a");
  rig.retired = [];
  await store.writing(touches(["card", "restore", "b"]), Promise.resolve());
  await tick();
  expect(t.ids()).toEqual(["c", "b"]);
  await t.steps.at(-1)!.undo!(); // and it stays when he takes back the rating he gave without it
  expect(t.ids()).toEqual(["a", "b", "c"]);
});

test("a new exercise the queue dropped as it was retired in the passage comes back with its Undo, in the passage or after", async () => {
  const { touches } = await import("../../../packages/cli/src/answers");
  const { store } = await import("../src/store");
  for (const inPassage of [true, false]) {
    const fresh = { ...due("b"), due: undefined } as never as ReviewEntry;
    const rig: { retired: string[]; queue: ReviewEntry[] } = { retired: [], queue: [due("a"), fresh, due("c")] };
    const t = await open(rig);
    const write = async (sub: string) => {
      rig.retired = sub === "retire" ? ["b"] : [];
      rig.queue = sub === "retire" ? [due("a"), due("c")] : [due("a"), fresh, due("c")];
      await store.writing(touches(["card", sub, "b"]), Promise.resolve());
      t.s.settingsChanged(); // as the write wakes Review
      await tick();
    };
    t.s.aside(true);
    await write("retire");
    expect(t.ids()).toEqual(["a", "c"]);
    if (inPassage) await write("restore");
    t.s.aside(false);
    await tick();
    if (!inPassage) await write("restore");
    expect(t.ids()).toEqual(["a", "b", "c"]);
  }
});

test("one retired and brought back in the passage never returns once it was answered, here or elsewhere", async () => {
  const { touches } = await import("../../../packages/cli/src/answers");
  const { store } = await import("../src/store");
  const there = async (t: Awaited<ReturnType<typeof open>>, inside = async () => {}) => {
    t.s.aside(true);
    for (const sub of ["retire", "restore"]) await store.writing(touches(["card", sub, "b"]), Promise.resolve());
    await inside();
    t.s.aside(false);
    await tick();
  };
  const here = await open();
  await there(here);
  await here.rate("a");
  await here.rate("b");
  await there(here);
  expect(here.ids()).toEqual(["c"]);

  const rig = { queue: [due("a"), due("b"), due("c")] };
  const elsewhere = await open(rig);
  await there(elsewhere, async () => {
    rig.queue = [due("a"), due("c")];
    elsewhere.s.stillDue(await elsewhere.s.availableExercises(), true, true);
  });
  expect(elsewhere.ids()).toEqual(["a", "c"]);
});

test("in a practice session too, one brought back after the passage comes back", async () => {
  const { touches } = await import("../../../packages/cli/src/answers");
  const { store } = await import("../src/store");
  const all = [due("a"), due("b"), due("c")];
  const rig: { retired: string[]; queue: ReviewEntry[] } = { retired: [], queue: [] };
  const t = await open(rig);
  t.route(async (args, canned) => (args[0] === "due" ? (args.includes("--early") ? all.filter((e) => !rig.retired.includes(e.id)) : []) : canned()));
  (t.s as unknown as { practiceQueue: ReviewEntry[] }).practiceQueue = all;
  t.s.practise();
  expect(t.ids()).toEqual(["a", "b", "c"]);
  t.s.aside(true);
  rig.retired = ["b"];
  await store.writing(touches(["card", "retire", "b"]), Promise.resolve());
  t.s.aside(false);
  await tick();
  expect(t.ids()).toEqual(["a", "c"]);
  rig.retired = [];
  await store.writing(touches(["card", "restore", "b"]), Promise.resolve());
  await tick();
  expect(t.ids()).toEqual(["a", "b", "c"]);
});

test("a rating taken back never brings an exercise retired in the passage since", async () => {
  const { touches } = await import("../../../packages/cli/src/answers");
  const { store } = await import("../src/store");
  const rig: { retired: string[] } = { retired: [] };
  const t = await open(rig);
  await t.rate("a");
  t.s.aside(true);
  rig.retired = ["a"];
  await store.writing(touches(["card", "retire", "a"]), Promise.resolve());
  t.s.aside(false);
  await tick();
  await t.steps[0]!.undo!();
  expect(t.ids()).toEqual(["b", "c"]);
});

test("one rated, retired in the passage and brought back returns with its rating taken back, in either order", async () => {
  const { touches } = await import("../../../packages/cli/src/answers");
  const { store } = await import("../src/store");
  for (const first of ["rating", "retire"]) {
    const rig: { retired: string[] } = { retired: [] };
    const t = await open(rig);
    const write = async (sub: string) => {
      rig.retired = sub === "retire" ? ["a"] : [];
      await store.writing(touches(["card", sub, "a"]), Promise.resolve());
    };
    const visit = async (...subs: string[]) => {
      t.s.aside(true);
      for (const sub of subs) await write(sub);
      t.s.aside(false);
      await tick();
    };
    if (first === "rating") await visit("retire", "restore"); // followed since before it was rated
    await t.rate("a");
    await visit("retire");
    const back = async () => (await write("restore"), tick());
    if (first === "retire") await back();
    await t.steps[0]!.undo!();
    if (first === "rating") {
      expect(t.ids()).toEqual(["b", "c"]);
      await back();
    }
    expect(t.ids()!.toSorted()).toEqual(["a", "b", "c"]);
  }
});

test("an Undo in the passage's wake never puts an exercise in twice, and a failed read asks again", async () => {
  const { touches } = await import("../../../packages/cli/src/answers");
  const { store } = await import("../src/store");
  const all = [due("a"), due("b"), due("c")];
  const rig: { retired: string[]; queue: ReviewEntry[] } = { retired: [], queue: all };
  const t = await open(rig);
  const write = async (sub: string) => (await store.writing(touches(["card", sub, "b"]), Promise.resolve()), tick());
  await t.rate("a");
  t.s.aside(true);
  rig.retired = ["b"];
  await write("retire");
  t.s.aside(false);
  await tick();
  expect(t.ids()).toEqual(["c"]);
  rig.retired = [];
  let fail = true;
  const held = Promise.withResolvers<void>();
  t.route(async (args, canned) => {
    if (args[0] !== "due") return canned();
    if (fail) throw new Error("database is locked");
    await held.promise;
    return canned();
  });
  await write("restore");
  expect(t.ids()).toEqual(["c"]);
  fail = false;
  t.s.aside(true);
  t.s.aside(false);
  await tick();
  const undone = t.steps[0]!.undo!(); // ⌘Z while the queue is read
  await undone;
  held.resolve();
  await tick();
  expect(t.ids()!.filter((id) => id === "b").length).toBe(1);
  expect(t.ids()![0]).toBe("a");
});

test("one the queue let go while it was retired stays when he brings it back and takes back a rating", async () => {
  const { touches } = await import("../../../packages/cli/src/answers");
  const { store } = await import("../src/store");
  const rig = { queue: [due("a"), due("c")], retired: ["b"] };
  const t = await open({ ...rig, queue: [due("a"), due("b"), due("c")] });
  t.route(async (args, canned) => (args[0] === "due" ? rig.queue : args[0] === "card" && args[1] === "show" ? { ...card(args[2]!), ...(rig.retired.includes(args[2]!) && { state: "retired" }) } : canned()));
  t.s.aside(true);
  await store.writing(touches(["card", "retire", "b"]), Promise.resolve());
  t.s.stillDue(await t.s.availableExercises(), true, true); // Ore came back to the front
  expect(t.ids()).toEqual(["a", "c"]);
  rig.queue = [due("a"), due("b"), due("c")];
  rig.retired = [];
  await store.writing(touches(["card", "restore", "b"]), Promise.resolve());
  t.s.aside(false);
  await tick();
  expect(t.ids()).toEqual(["a", "b", "c"]);
  await t.rate("a");
  await t.steps.at(-1)!.undo!();
  expect(t.ids()).toEqual(["a", "b", "c"]);
});
