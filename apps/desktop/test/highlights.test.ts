import { afterEach, expect, test } from "bun:test";
import { draftKey, highlights, marksAfter, tintOf } from "../src/highlights";
import type { Annotation } from "../src/ore";
import { flushKept, type Forget } from "../src/util";

// One source's highlights as the Reader holds them (highlights.ts): the stand-in id a new highlight has until its
// save lands, every change he makes to one with a save that is slow or fails, and a read again that must not take
// any of it back. Headless: no page, no ranges; the Reader's part is the `page` it hands over.

// `whileOut` (ore.ts) lets go a frame after its write settles.
(globalThis as Record<string, unknown>).requestAnimationFrame ??= (fn: (t: number) => void) => setTimeout(() => fn(performance.now()), 0);

const ann = (id: string, over: Partial<Annotation> = {}): Annotation => ({ id, rev: 1, intent: "keep", exact: id, prefix: "", suffix: "", start: 0, end: 1, status: "open", ...over }) as Annotation;
const tick = () => new Promise((r) => setTimeout(r, 0));

// Writes to one highlight queue under its id for the whole app (util.ts `inOrder`), so a write a test leaves out
// would hold the next test's: each test's library answers what is still out as it ends.
const libraries: { ok: (v?: unknown) => void }[][] = [];
afterEach(async () => {
  // Three rounds: a write let go may send the one waiting behind it.
  for (let round = 0; round < 3; round++, await tick()) libraries.flat().forEach((w) => w.ok(ann("left-out")));
  libraries.length = 0;
});

/** The store over a library whose commands land when the test lets each go. */
function open(list: Annotation[] = []) {
  const sent: { args: string; ok: (v?: unknown) => void; fail: (why: string) => void }[] = [];
  libraries.push(sent);
  const steps: { message: string; kind?: string; undo?: () => Promise<unknown>; redo?: () => Promise<unknown>; forgotten: boolean; held?: Promise<unknown> }[] = [];
  const page: string[] = [];
  const unsaved = new Map<string, { note: string; was: string }>();
  let landed = 0;
  const hl = highlights({
    run: <T,>(...args: string[]) => new Promise<T>((ok, fail) => sent.push({ args: args.join(" "), ok: (v) => ok(v as T), fail: (why) => fail(new Error(why)) })),
    show: () => {},
    landed: () => landed++,
    notify: (message, kind, undo, redo) => {
      const step: (typeof steps)[number] = { message, kind, undo, redo, forgotten: false };
      steps.push(step);
      return Object.assign(() => void (step.forgotten = true), { undo: () => {}, hold: (w: Promise<unknown>) => void (step.held = w) }) as Forget;
    },
    label: (i) => ({ keep: "Highlight", card: "Key point", question: "Question", apply: "Try it" })[i],
    page: (id) => ({ off: () => page.push(`off ${id}`), on: (moved) => page.push(`on ${id}${moved ? " elsewhere" : ""}`) }),
    unsaved,
  });
  hl.read(list, false);
  const ids = () => hl.list().map((a) => a.id);
  /** The last command sent, which must be `args`; a write to a highlight goes out a moment after it is asked for. */
  const last = async (args: string) => {
    await tick();
    expect(sent.at(-1)?.args).toBe(args);
    return sent.at(-1)!;
  };
  return { hl, sent, steps, page, unsaved, landed: () => landed, ids, last, said: () => steps.map((s) => s.message) };
}

/** A highlight being made: its draft on the list, its save out. */
function making(t: ReturnType<typeof open>, tmp = "pending-1") {
  const seen: string[] = [];
  t.hl.create(["highlight", "src", "--exact=words"], ann(tmp, { rev: 0 }), {
    saved: (a, was) => seen.push(`saved ${a.id}${was ? " (was there)" : ""}, the list says ${t.ids().join()}`),
    shown: (a, existing) => seen.push(`shown ${a.id}${existing ? " existing" : ""}, the list says ${t.ids().join()}`),
    failed: (e) => seen.push(`failed: ${(e as Error).message}`),
  });
  return { seen, save: t.sent.at(-1)! };
}

test("a new highlight shows at once under a stand-in, and answers to either id once it is saved", async () => {
  const t = open([ann("a")]);
  const { seen, save } = making(t);
  expect(t.ids()).toEqual(["a", "pending-1"]);
  expect(t.said()).toEqual(["Highlighted"]);
  expect(t.hl.same("pending-1", "b")).toBe(false);

  save.ok(ann("b", { rev: 1 }));
  await tick();
  // The page is told before the list swaps: it still says the stand-in, and either id finds it.
  expect(seen).toEqual(["saved b, the list says a,pending-1", "shown b, the list says a,b"]);
  expect(t.hl.idOf("pending-1")).toBe("b");
  expect(t.hl.same("pending-1", "b")).toBe(true);
  expect(t.hl.find("pending-1")?.id).toBe("b");
  expect(await t.hl.realId("pending-1")).toBe("b");
  expect(await t.hl.realId("a")).toBe("a");
  expect(t.hl.same(null, "a")).toBe(false);
  expect(t.hl.find(null)).toBeUndefined();
  expect(t.steps[0]!.forgotten).toBe(false);
});

test("words selected inside a highlight he has answer as that one, never as a new one to drop", async () => {
  const t = open([ann("a", { note: "his words" })]);
  const { save } = making(t);
  save.ok({ ...ann("a"), had: ann("a", { note: "his words" }) });
  await tick();
  expect(await t.hl.realId("pending-1")).toBe("a");
  expect(t.hl.existed("a")).toBe(true);
  const fresh = making(t, "pending-2");
  fresh.save.ok(ann("b"));
  await tick();
  expect(t.hl.existed("b")).toBe(false);
});

test("words selected again wait for the ones he only pointed with to go, and are a new highlight", async () => {
  const t = open();
  const first = making(t);
  void t.hl.remove("pending-1", false);
  t.hl.create(["highlight", "src", "--exact=more words"], ann("pending-2"), { saved: () => {}, shown: () => {}, failed: () => {} });
  void t.hl.setNote("pending-2", "Mine");
  let quit = false;
  void flushKept().then(() => (quit = true));
  first.save.ok(ann("a"));
  (await t.last("annotate a --status deleted")).ok({});
  const more = await t.last("highlight src --exact=more words");
  expect(quit).toBe(false);
  more.ok(ann("b"));
  (await t.last("annotate b --field keep --note=Mine --note-was=")).ok({});
  await tick();
  expect([t.ids(), t.hl.find("b")?.note, t.steps[0]!.forgotten, t.steps[1]!.forgotten]).toEqual([["b"], "Mine", true, false]);
});

test("a mark still saving over the words he pointed with keeps the highlight it comes back as", async () => {
  const t = open([ann("a")]);
  const { save } = making(t, "pending-2");
  const gone = t.hl.remove("a", false);
  save.ok({ ...ann("a", { end: 9 }), had: ann("a") });
  await gone;
  expect([t.ids(), t.sent.length]).toEqual([["a"], 1]);
});

test("words he pointed with that he then wrote on, while another mark was saving, stay", async () => {
  const t = open([ann("a")]);
  const { save } = making(t, "pending-2");
  const gone = t.hl.remove("a", false);
  void t.hl.setNote("a", "Mine");
  save.ok(ann("b"));
  await gone;
  expect(t.hl.find("a")?.note).toBe("Mine");
});

test("Play from here on words inside a highlight he has takes nothing away", async () => {
  const t = open([ann("a", { note: "his" })]);
  const { save } = making(t);
  const gone = t.hl.remove("pending-1", false);
  save.ok({ ...ann("a", { note: "his" }), had: ann("a", { note: "his" }) });
  await gone;
  expect([t.ids(), t.sent.length]).toEqual([["a"], 1]);
});

test("a note and then its removal both refused: the highlight is back with the note that was saved", async () => {
  const t = open([ann("a", { note: "Old" })]);
  void t.hl.setNote("a", "New");
  await tick();
  void t.hl.remove("a");
  (await t.last("annotate a --field keep --note=New --note-was=Old")).fail("busy");
  await tick();
  (await t.last("annotate a --status deleted")).fail("busy");
  await tick();
  expect([t.hl.find("a")!.note, t.unsaved.get(draftKey("a", "keep"))]).toEqual(["Old", { note: "New", was: "Old" }]);
});

test("a type and a note given before the save lands are kept through it, and written to the saved highlight in order", async () => {
  const t = open();
  const { save } = making(t);
  void t.hl.setIntent("pending-1", "card");
  void t.hl.setNote("pending-1", "why it matters");
  expect(t.hl.list()[0]).toMatchObject({ id: "pending-1", intent: "card", note: "why it matters" });
  await tick();
  expect(t.sent.length).toBe(1); // both wait for the highlight's id

  save.ok(ann("b"));
  await tick();
  // The library's copy has neither yet: his stay on screen.
  expect(t.hl.list()[0]).toMatchObject({ id: "b", intent: "card", note: "why it matters" });
  (await t.last("annotate b --mark card --enabled true")).ok();
  await tick();
  (await t.last("annotate b --field keep --note=why it matters --note-was=")).ok();
  await tick();
  expect(t.said()).toEqual(["Highlighted", "Added Key point", "Highlight note saved"]);
  expect(t.landed()).toBe(2);
});

test("⌘Z right after a drag takes the new highlight back once its save is in, whole, and ⇧⌘Z brings it back", async () => {
  const t = open();
  const { save } = making(t);
  const undo = t.steps[0]!.undo!();
  await tick();
  expect(t.ids()).toEqual(["pending-1"]); // nothing to take back until it is saved
  save.ok(ann("b"));
  await tick();
  expect(t.ids()).toEqual([]);
  expect(t.page).toEqual(["off b"]);
  (await t.last("annotate b --status deleted")).ok();
  await undo;

  const redo = t.steps[0]!.redo!();
  await tick();
  expect(t.ids()).toEqual(["b"]);
  expect(t.page).toEqual(["off b", "on b"]);
  (await t.last("annotate b --status open --marks= --field keep --note=")).fail("offline");
  await expect(redo).rejects.toThrow("offline");
  await tick();
  // A Redo that fails leaves it gone again; the history says why.
  expect(t.ids()).toEqual([]);
});

test("a passage already highlighted gives that highlight back: no second one, its step resizes the original", async () => {
  const t = open([ann("a", { intent: "question", note: "why?", start: 10, end: 20 })]);
  const { seen, save } = making(t);
  save.ok(ann("a", { intent: "question", note: "why?", start: 5, end: 20, exact: "longer", rev: 2, had: t.hl.find("a") }));
  await tick();
  expect(seen).toEqual(["saved a (was there), the list says a,pending-1", "shown a existing, the list says a"]);
  expect(t.hl.list()[0]).toMatchObject({ id: "a", intent: "question", note: "why?", start: 5, exact: "longer", rev: 2 });
  expect(t.steps[0]!.forgotten).toBe(false);
});

test("a highlight whose save fails leaves the list and the history", async () => {
  const t = open([ann("a")]);
  const { seen, save } = making(t);
  save.fail("no such passage");
  await tick();
  expect(t.ids()).toEqual(["a"]);
  expect(seen).toEqual(["failed: no such passage"]);
  expect(t.steps[0]!.forgotten).toBe(true);
  await expect(t.hl.realId("pending-1")).rejects.toThrow("no such passage");
});

test("a type that fails to save goes back to what it was, off the history, and says why", async () => {
  const t = open([ann("a")]);
  let back: (() => void) | undefined;
  const done = t.hl.setIntent("a", "card", true, (b) => (back = b));
  expect(t.hl.list()[0]!.intent).toBe("card");
  expect(back).toBeDefined();
  (await t.last("annotate a --mark card --enabled true")).fail("offline");
  await done;
  expect(t.hl.list()[0]!.intent).toBe("keep");
  expect(t.steps[0]).toMatchObject({ message: "Added Key point", forgotten: true });
  expect(t.steps[1]).toMatchObject({ kind: "error" });
});

test("clearing every mark that fails to save brings them all back", async () => {
  const t = open([ann("a", { intent: "card", marks: ["card", "question"] })]);
  const done = t.hl.setIntent("a", "keep");
  expect(t.hl.list()[0]!.marks).toEqual([]);
  (await t.last("annotate a --marks=")).fail("offline");
  await done;
  expect(t.hl.list()[0]!.marks).toEqual(["card", "question"]);
});

test("a type's Undo writes the old type after it, and one that fails is the history's to report", async () => {
  const t = open([ann("a")]);
  void t.hl.setIntent("a", "question");
  const undo = t.steps[0]!.undo!();
  await tick();
  expect(t.hl.list()[0]!.intent).toBe("keep");
  (await t.last("annotate a --mark question --enabled true")).ok(); // the Undo's write waits its turn
  await tick();
  (await t.last("annotate a --mark question --enabled false")).fail("offline");
  await expect(undo).rejects.toThrow("offline");
  await tick();
  expect(t.hl.list()[0]!.intent).toBe("question");
  expect(t.said()).toEqual(["Added Question"]); // no second step, no toast of its own
});

test("the same type again changes nothing on the history", async () => {
  const t = open([ann("a", { intent: "card" })]);
  void t.hl.setIntent("a", "card");
  expect(t.steps).toEqual([]);
  (await t.last("annotate a --mark card --enabled true")).ok();
});

test("a note that fails to save is kept for the next time its highlight opens", async () => {
  const t = open([ann("a", { note: "old" })]);
  const done = t.hl.setNote("a", "new words");
  expect(t.hl.list()[0]!.note).toBe("new words");
  (await t.last("annotate a --field keep --note=new words --note-was=old")).fail("offline");
  await done;
  expect(t.hl.list()[0]!.note).toBe("old");
  expect(t.unsaved.get("a")).toEqual({ note: "new words", was: "old" });
  expect(t.steps.at(-1)).toMatchObject({ kind: "error" });
  expect(t.steps.at(-1)!.message).toContain("Your note is kept");

  // The failed step was forgotten. Retrying registers a held step immediately.
  const again = t.hl.setNote("a", "new words");
  expect(t.steps[0]!.forgotten).toBe(true);
  expect(t.steps.filter((s) => s.undo && !s.forgotten)).toHaveLength(1);
  expect(t.steps.at(-1)!.held).toBeInstanceOf(Promise);
  (await t.last("annotate a --field keep --note=new words --note-was=old")).ok();
  await again;
  expect(t.unsaved.has("a")).toBe(false);
  expect(t.steps.at(-1)!.message).toBe("Highlight note saved");
  void t.steps.at(-1)!.undo!();
  expect(t.hl.list()[0]!.note).toBe("old");
});

test("a removed highlight goes at once with its step held for the write, and comes back if the write fails", async () => {
  const t = open([ann("a", { intent: "card", note: "why" }), ann("b")]);
  const gone = t.hl.remove("a");
  expect(t.ids()).toEqual(["b"]);
  expect(t.page).toEqual(["off a"]);
  const write = (await t.last("annotate a --status deleted"));
  expect(t.steps[0]).toMatchObject({ message: "Highlight removed", kind: "info" });
  expect(t.steps[0]!.held).toBeDefined();
  write.fail("offline");
  await gone;
  expect(t.ids()).toEqual(["b", "a"]);
  expect(t.page).toEqual(["off a", "on a"]);
  expect(t.steps[1]).toMatchObject({ kind: "error" });

  // Removed for good, then ⌘Z: it comes back as it went, type and note too.
  const again = t.hl.remove("a");
  (await t.last("annotate a --status deleted")).ok();
  await again;
  void t.steps[2]!.undo!();
  expect(t.hl.find("a")).toMatchObject({ intent: "card", note: "why" });
  await tick();
  (await t.last("annotate a --status open --marks=card --field keep --note=why")).ok();
});

test("a fresh highlight he drops leaves no step behind", async () => {
  const t = open();
  const { save } = making(t);
  save.ok(ann("b"));
  await tick();
  void t.hl.remove("b", false);
  expect(t.ids()).toEqual([]);
  expect(t.steps).toHaveLength(1);
  expect(t.steps[0]).toMatchObject({ message: "Highlighted", forgotten: true });
  (await t.last("annotate b --status deleted")).ok();
});

test("a key point typed with nothing selected shows at once, then is the saved one with its step; a failed save takes it off", async () => {
  const t = open();
  const made = t.hl.point(["highlight", "src", "--at", "40", "--note=Say it aloud"], ann("pending-9", { intent: "card", point: true, note: "Say it aloud" }));
  expect(t.ids()).toEqual(["pending-9"]);
  expect(t.steps).toEqual([]);
  (await t.last("highlight src --at 40 --note=Say it aloud")).ok(ann("p", { intent: "card", point: true, note: "Say it aloud" }));
  expect((await made).id).toBe("p");
  expect(t.ids()).toEqual(["p"]);
  expect(t.said()).toEqual(["Key point added"]);
  // A read again before the page drew the swap lists it once.
  t.hl.read([ann("p", { intent: "card", point: true })], true);
  expect(t.ids()).toEqual(["p"]);

  const bad = t.hl.point(["highlight", "src", "--at", "50", "--note=x"], ann("pending-10", { point: true }));
  (await t.last("highlight src --at 50 --note=x")).fail("offline");
  await expect(bad).rejects.toThrow("offline");
  await tick();
  expect(t.ids()).toEqual(["p"]);
});

test("a looked-up mark shows at once and stays when its save fails", async () => {
  const t = open([ann("a")]);
  const done = t.hl.lookedUp("a");
  expect(t.hl.list()[0]!.looked_up).toBe(true);
  (await t.last("annotate a --looked-up")).fail("offline");
  await done;
  expect(t.hl.list()[0]!.looked_up).toBe(true);
  expect(t.steps).toEqual([]);
});

test("writes to one highlight go out one at a time, in the order he made them", async () => {
  const t = open([ann("a"), ann("b")]);
  const first = t.hl.annotate("a", "--intent", "card");
  const second = t.hl.annotate("a", "--note=why");
  void t.hl.annotate("b", "--intent", "question");
  await tick();
  // The second waits its turn; another highlight's write does not.
  expect(t.sent.map((s) => s.args)).toEqual(["annotate a --intent card", "annotate b --intent question"]);
  t.sent[0]!.fail("offline");
  await expect(first).rejects.toThrow("offline");
  await tick();
  // A write that failed still gives the next its turn, and counts as landed.
  expect(t.sent.map((s) => s.args)).toEqual(["annotate a --intent card", "annotate b --intent question", "annotate a --note=why"]);
  expect(t.landed()).toBe(1);
  t.sent[2]!.ok();
  await second;
  await tick();
  expect(t.landed()).toBe(2);
});

test("a read again keeps his copy of a highlight until every write to it has landed", async () => {
  const t = open([ann("a")]);
  void t.hl.setIntent("a", "card");
  void t.hl.setNote("a", "why");
  await tick();
  t.hl.read([ann("a")], true);
  expect(t.hl.list()[0]).toMatchObject({ intent: "card", note: "why" });
  t.sent[0]!.ok();
  await tick();
  // One of the two is still out.
  t.hl.read([ann("a", { intent: "card" })], true);
  expect(t.hl.list()[0]!.note).toBe("why");
  t.sent[1]!.ok();
  await tick();
  t.hl.read([ann("a", { intent: "card", note: "why", rev: 3 })], true);
  expect(t.hl.list()[0]!.rev).toBe(3);
});

test("a read again keeps a highlight still being made, and lists it once when its save has landed", async () => {
  const t = open([ann("a")]);
  const { save } = making(t);
  t.hl.read([ann("a")], true);
  expect(t.ids()).toEqual(["a", "pending-1"]);
  save.ok(ann("b"));
  await tick();
  t.hl.read([ann("a"), ann("b")], true);
  expect(t.ids()).toEqual(["a", "b"]);
});

// F624: the read was asked for before the save landed, so its answer doesn't have the highlight.
test("a highlight saved while the library was being read stays when that older read arrives", async () => {
  const t = open([ann("a")]);
  const since = t.hl.reading();
  const { save } = making(t);
  save.ok(ann("b", { exact: "words" }));
  await tick();
  t.hl.read([ann("a")], true, since);
  expect(t.ids()).toEqual(["a", "b"]);
  // So does a key point typed with nothing selected.
  const point = t.hl.point(["highlight", "src", "--at", "4", "--note=x"], ann("pending-2", { point: true }));
  (await t.last("highlight src --at 4 --note=x")).ok(ann("p", { point: true }));
  await point;
  t.hl.read([ann("a")], true, since);
  expect(t.ids()).toEqual(["a", "b", "p"]);
  // A read begun after they landed is the library's word: one it no longer has (removed on the phone) goes.
  t.hl.read([ann("a"), ann("p", { point: true })], true, t.hl.reading());
  expect(t.ids()).toEqual(["a", "p"]);
});

test("a highlight grown over a passage keeps its new span when an older read arrives", async () => {
  const t = open([ann("a", { start: 10, end: 20 })]);
  const since = t.hl.reading();
  const { save } = making(t);
  save.ok(ann("a", { start: 5, end: 20, exact: "longer", rev: 2 }));
  await tick();
  t.hl.read([ann("a", { start: 10, end: 20 })], true, since);
  expect(t.hl.list()[0]).toMatchObject({ start: 5, exact: "longer" });
});

// F625: a read that lands while the removal (or the ⌘Z that brings it back) is still saving.
test("a highlight he removed stays gone, and one ⌘Z brought back stays, when the library is read again before the write lands", async () => {
  const t = open([ann("a", { intent: "card" }), ann("b")]);
  const gone = t.hl.remove("a");
  t.hl.read([ann("a", { intent: "card" }), ann("b")], true, t.hl.reading());
  expect(t.ids()).toEqual(["b"]);
  (await t.last("annotate a --status deleted")).ok();
  await gone;

  void t.steps[0]!.undo!();
  expect(t.ids()).toEqual(["b", "a"]);
  t.hl.read([ann("b")], true, t.hl.reading()); // the library still has it deleted
  expect(t.ids()).toEqual(["b", "a"]);
  (await t.last("annotate a --status open --marks=card --field keep --note=")).ok();
  await tick();
  t.hl.read([ann("b"), ann("a", { intent: "card", rev: 3 })], true, t.hl.reading());
  expect(t.hl.find("a")!.rev).toBe(3);
});

test("⌘Z right after a drag over a passage already highlighted leaves that older highlight alone", async () => {
  const t = open([ann("a", { note: "mine" })]);
  const { save } = making(t);
  const undo = t.steps[0]!.undo!(); // before the save is back
  save.ok(ann("a", { note: "mine", rev: 2, had: ann("a", { note: "mine" }) })); // the core gives back the one already there
  await undo;
  await tick();
  expect(t.ids()).toEqual(["a"]);
  expect(t.sent.map((s) => s.args)).toEqual(["highlight src --exact=words"]);
});

test("a highlight removed from the list while it is still saving is removed under its saved id", async () => {
  const t = open();
  const { save } = making(t);
  const gone = t.hl.remove("pending-1");
  await tick();
  expect(t.sent.map((s) => s.args)).toEqual(["highlight src --exact=words"]); // waits for its id
  save.ok(ann("b"));
  (await t.last("annotate b --status deleted")).ok();
  await gone;
  expect(t.ids()).toEqual([]);
  expect(t.steps.filter((s) => s.kind === "error")).toEqual([]);
});

test("a typed key point still saving takes a change under its saved id", async () => {
  const t = open();
  const made = t.hl.point(["highlight", "src", "--at", "3", "--note=a line"], ann("pending-1", { point: true, intent: "card", note: "a line" }));
  const save = t.sent.at(-1)!;
  void t.hl.setIntent("pending-1", "question");
  await tick();
  expect(t.sent.length).toBe(1); // waits for its id
  let closed = false;
  void t.hl.allSaved().then(() => (closed = true));
  await tick();
  expect(closed).toBe(false); // the closing count waits for the key point's save
  save.ok(ann("b", { point: true, intent: "card", note: "a line" }));
  await made;
  (await t.last("annotate b --mark question --enabled true")).ok();
  await tick();
  expect(t.hl.list()[0]).toMatchObject({ id: "b", marks: ["card", "question"], note: "a line" });
  expect(t.steps.filter((s) => s.kind === "error")).toEqual([]);
});

test("a typed key point removed while it is still saving goes, and stays gone", async () => {
  const t = open();
  const made = t.hl.point(["highlight", "src", "--at", "3", "--note=a line"], ann("pending-1", { point: true, intent: "card", note: "a line" }));
  const save = t.sent.at(-1)!;
  const gone = t.hl.remove("pending-1");
  save.ok(ann("b", { point: true, intent: "card", note: "a line" }));
  await made;
  (await t.last("annotate b --status deleted")).ok();
  await gone;
  await tick();
  expect(t.ids()).toEqual([]);
  expect(t.said()).toEqual(["Highlight removed"]);
  // ⌘Z brings it back whole.
  void t.steps[0]!.undo!();
  expect(t.hl.list()[0]).toMatchObject({ id: "b", note: "a line" });
});

test("a highlight removed twice while it is still saving, or taken back with ⌘Z first, is removed once", async () => {
  const t = open();
  const { save } = making(t);
  const once = t.hl.remove("pending-1");
  const twice = t.hl.remove("pending-1");
  save.ok(ann("b"));
  (await t.last("annotate b --status deleted")).ok();
  await Promise.all([once, twice]);
  await tick();
  expect(t.sent.map((s) => s.args)).toEqual(["highlight src --exact=words", "annotate b --status deleted"]);
  expect(t.said()).toEqual(["Highlighted", "Highlight removed"]);
});

test("a typed key point takes what the library saved when he changed nothing meanwhile", async () => {
  const t = open();
  const made = t.hl.point(["highlight", "src", "--at", "3", "--note=a line "], ann("pending-1", { point: true, intent: "card", note: "a line " }));
  t.sent.at(-1)!.ok(ann("b", { point: true, intent: "card", note: "a line" }));
  await made;
  expect(t.hl.list()[0]!.note).toBe("a line");
});

test("a type set on a new highlight while it saves stays when the save gives back the highlight already there", async () => {
  const t = open([ann("a")]);
  const { save } = making(t);
  void t.hl.setIntent("pending-1", "question");
  save.ok(ann("a", { rev: 2, had: ann("a") }));
  await tick();
  expect(t.hl.list()).toMatchObject([{ id: "a", intent: "question" }]);
  (await t.last("annotate a --mark question --enabled true")).ok();
});

test("a change or a removal that landed while an older read was out stays when that read arrives", async () => {
  const t = open([ann("a"), ann("b")]);
  const since = t.hl.reading();
  void t.hl.setIntent("a", "question");
  (await t.last("annotate a --mark question --enabled true")).ok();
  const gone = t.hl.remove("b");
  (await t.last("annotate b --status deleted")).ok();
  await gone;
  await tick();
  t.hl.read([ann("a"), ann("b")], true, since);
  expect(t.hl.list()).toMatchObject([{ id: "a", intent: "question" }]);
  // A read asked for after they landed is the library's word again.
  t.hl.read([ann("a", { intent: "apply" })], true, t.hl.reading());
  expect(t.hl.list()).toMatchObject([{ id: "a", intent: "apply" }]);
});

test("another source opened takes the library's list whole", () => {
  const t = open([ann("a")]);
  making(t);
  t.hl.read([ann("z")], false);
  expect(t.ids()).toEqual(["z"]);
});

test("the closing count waits for every change still saving, the ones begun meanwhile too", async () => {
  const t = open([ann("a")]);
  void t.hl.setIntent("a", "card");
  let done = false;
  void t.hl.allSaved().then(() => (done = true));
  void t.hl.setNote("a", "why");
  await tick();
  t.sent[0]!.ok();
  await tick();
  expect(done).toBe(false);
  (await t.last("annotate a --field keep --note=why --note-was=")).fail("offline"); // a failed write has settled too
  await tick();
  await tick();
  expect(done).toBe(true);
});

test("Undo after removing a highlight restores it with the note that was still saving", async () => {
  const t = open([ann("a")]);
  const note = t.hl.setNote("a", "valuable note");
  await tick();
  const removed = t.hl.remove("a");
  t.sent[0]!.ok();
  (await t.last("annotate a --status deleted")).ok();
  await Promise.all([note, removed]);
  const newest = t.steps.filter((s) => s.undo && !s.forgotten).at(-1)!;
  expect(newest.message).toBe("Highlight removed");
  const undo = newest.undo!();
  (await t.last("annotate a --status open --marks= --field keep --note=valuable note")).ok();
  await undo;
  expect(t.hl.find("a")?.note).toBe("valuable note");
});

for (const field of ["intent", "note"] as const) {
  test(`a failed earlier highlight ${field} edit leaves the newer successful edit visible`, async () => {
    const t = open([ann("failure-" + field)]);
    const id = "failure-" + field;
    const first = field === "intent" ? t.hl.setIntent(id, "card") : t.hl.setNote(id, "first note");
    await tick();
    const second = field === "intent" ? t.hl.setIntent(id, "question") : t.hl.setNote(id, "final note");
    t.sent[0]!.fail("first annotation refused");
    await first; await tick();
    t.sent[1]!.ok(); await second;
    expect(t.hl.find(id)?.[field]).toBe(field === "intent" ? "question" : "final note");
    expect(t.unsaved.size).toBe(0);
  });
}

test("a failed highlight type edit cannot roll back a later choice of the same type", async () => {
  const t = open([ann("same-type")]);
  const first = t.hl.setIntent("same-type", "card"); await tick();
  const second = t.hl.setIntent("same-type", "question");
  const third = t.hl.setIntent("same-type", "card");
  t.sent[0]!.fail("first refused"); await first; await tick();
  t.sent[1]!.ok(); await second; await tick();
  t.sent[2]!.ok(); await third;
  expect(t.hl.find("same-type")?.intent).toBe("card");
});

test("an older note failure on a stand-in cannot hide an edit under its saved id", async () => {
  const t = open();
  const { save } = making(t, "pending-edit");
  const first = t.hl.setNote("pending-edit", "first note");
  save.ok(ann("saved-edit")); await tick();
  const second = t.hl.setNote("saved-edit", "latest note");
  t.sent[1]!.fail("first refused"); await first; await tick();
  t.sent[2]!.ok(); await second;
  expect(t.hl.find("saved-edit")?.note).toBe("latest note");
  expect(t.unsaved.size).toBe(0);
});

// History recovery pass (app-01): a highlight's note restored from the library's history and read in, then ⌘Z on
// the note change made before it wrote that change's older note over the restore.
test("Undo of a note change leaves a note restored since, and says so", async () => {
  const t = open([ann("a", { note: "B" })]);
  const done = t.hl.setNote("a", "C");
  (await t.last("annotate a --field keep --note=C --note-was=B")).ok(ann("a", { rev: 2, note: "C" }));
  await done;
  t.hl.read([ann("a", { rev: 1, note: "A" })], false); // git checkout <sha> -- annotations, then the window comes back
  expect(t.hl.list()[0]!.note).toBe("A");
  const sentBefore = t.sent.length;
  await expect(t.steps.at(-1)!.undo!()).rejects.toThrow("changed since");
  await tick();
  expect(t.sent.length).toBe(sentBefore);
  expect(t.hl.list()[0]!.note).toBe("A");
});

// Real-use round 9: the library kept another window's note above his words. The screen shows what was stored, and
// ⌘Z of that step leaves both rather than writing his older note over the other window's.
test("a note the library kept above another window's shows as stored, and its Undo leaves both and says so", async () => {
  const t = open([ann("a", { note: "old" })]);
  const done = t.hl.setNote("a", "mine");
  (await t.last("annotate a --field keep --note=mine --note-was=old")).ok({ ...ann("a", { rev: 3, note: "theirs\n\nmine" }), merged: true });
  await done;
  expect(t.hl.list()[0]!.note).toBe("theirs\n\nmine");
  expect(t.steps.some((s) => s.message.includes("Both are kept"))).toBe(true);
  const sentBefore = t.sent.length;
  await expect(t.steps.find((s) => s.undo)!.undo!()).rejects.toThrow("changed since");
  await tick();
  expect(t.sent.length).toBe(sentBefore);
  expect(t.hl.list()[0]!.note).toBe("theirs\n\nmine");
});

test("one passage can request practice, ask a question and plan a try before its first save lands", async () => {
  const t = open();
  const { save } = making(t);
  void t.hl.setIntent("pending-1", "card");
  void t.hl.setIntent("pending-1", "apply");
  void t.hl.setIntent("pending-1", "question");
  save.ok(ann("b"));
  await tick();
  expect(t.hl.list()).toHaveLength(1);
  expect(t.hl.find("b")).toMatchObject({ intent: "card", marks: ["card", "question", "apply"] });
  for (const mark of ["card", "apply", "question"]) (await t.last(`annotate b --mark ${mark} --enabled true`)).ok();
  await t.hl.allSaved();
  const undo = t.steps[3]!.undo!();
  (await t.last("annotate b --mark question --enabled false")).ok();
  await undo;
  expect(t.hl.find("b")!.marks).toEqual(["card", "apply"]);
});

test("a failed plan save and a merged question leave the note and each other alone, even after hiding the fields", async () => {
  const t = open([ann("a", { intent: "question", note: "What?", status: "done" })]);
  void t.hl.setIntent("a", "apply");
  void t.hl.setNote("a", "Remember this");
  void t.hl.setNote("a", "When?", "question");
  void t.hl.setNote("a", "On Friday", "apply");
  void t.hl.setIntent("a", "keep");
  expect(t.hl.find("a")).toMatchObject({ marks: [], note: "Remember this", questionText: "When?", plan: "On Friday", questionStatus: "done" });
  (await t.last("annotate a --mark apply --enabled true")).ok();
  (await t.last("annotate a --field keep --note=Remember this --note-was=")).ok();
  (await t.last("annotate a --field question --note=When? --note-was=What?")).ok({ ...t.hl.find("a"), questionText: "Where?\n\nWhen?", merged: true });
  (await t.last("annotate a --field apply --note=On Friday --note-was=")).fail("offline");
  (await t.last("annotate a --marks=")).ok();
  await t.hl.allSaved();
  const undo = t.steps[4]!.undo!();
  (await t.last("annotate a --marks=question,apply")).ok();
  await undo;
  expect(t.hl.find("a")).toMatchObject({ marks: ["question", "apply"], note: "Remember this", questionText: "Where?\n\nWhen?", status: "done" });
  expect(t.hl.find("a")?.plan).toBeUndefined();
  expect(t.unsaved.get("a:apply")).toEqual({ note: "On Friday", was: "" });
});

test("extending a try with a key point keeps the plan and shows the new mark from the save", async () => {
  const t = open([ann("older", { intent: "apply", note: "Try this today" })]);
  t.hl.create(["highlight", "src", "--intent", "card"], ann("pending-2", { intent: "card" }), {
    saved: () => {}, shown: () => {}, failed: () => {},
  });
  t.sent[0]!.ok(ann("older", { intent: "card", marks: ["card", "apply"], plan: "Try this today", rev: 2, had: t.hl.find("older") }));
  await t.hl.allSaved();
  expect(t.hl.list()).toMatchObject([{ id: "older", marks: ["card", "apply"], plan: "Try this today" }]);
});

test("undoing an extension by shortcut takes back its new Try it in the same step and preserves a later Question", async () => {
  const t = open([ann("a", { intent: "card", exact: "one", end: 3 })]);
  const ranges: boolean[] = [];
  t.hl.create(["highlight", "src", "--intent", "apply"], ann("pending-2", { intent: "apply" }), {
    saved: () => {}, shown: () => {}, failed: () => {}, moved: (on: boolean) => ranges.push(on),
  });
  t.sent[0]!.ok(ann("a", { intent: "card", exact: "one two", end: 7, marks: ["card", "apply"], rev: 2, had: t.hl.find("a") }));
  await t.hl.allSaved();
  t.hl.read([ann("a", { intent: "card", exact: "one two", end: 7, marks: ["card", "question", "apply"], rev: 3 })], true, t.hl.reading());
  const steps = t.steps.filter((s) => !s.forgotten);
  expect(steps).toHaveLength(1);
  const back = steps[0]!.undo!();
  (await t.last("annotate a --exact=one --start 0 --mark apply --enabled false")).ok();
  await back;
  expect(t.hl.find("a")).toMatchObject({ exact: "one", start: 0, end: 3, marks: ["card", "question"] });
  const again = steps[0]!.redo!();
  (await t.last("annotate a --exact=one two --start 0 --mark apply --enabled true")).ok();
  await again;
  expect(t.hl.find("a")).toMatchObject({ exact: "one two", start: 0, end: 7, marks: ["card", "question", "apply"] });
  expect(ranges).toEqual([false, true]);
});

test("the colour a highlight changes from and to is the one on the page: several marks read as plain", () => {
  const both = ann("a", { intent: "card", marks: ["card", "question"] }), one = ann("b", { intent: "card" });
  const tints = (a: Annotation, ...to: Parameters<typeof marksAfter> extends [unknown, ...infer R] ? R : never) => [tintOf(a.marks ?? ["card"]), tintOf(marksAfter(a, ...to))];
  expect(tints(both, "card", false)).toEqual(["keep", "question"]);
  expect(tints(both, "apply", true)).toEqual(["keep", "keep"]);
  expect(tints(one, "question", true)).toEqual(["card", "keep"]);
  expect(tints(one, "keep", true)).toEqual(["card", "keep"]);
});

test("words typed in a highlight opened again while its note saves stay kept, whether that save lands or fails", async () => {
  for (const lands of [true, false]) {
    const t = open([ann("a", { note: "" })]);
    t.unsaved.set("a", { note: "A", was: "" });
    const saved = t.hl.setNote("a", "A");
    const write = await t.last("annotate a --field keep --note=A --note-was=");
    t.unsaved.set("a", { note: "A and a new thought", was: "A" });
    if (lands) write.ok();
    else write.fail("offline");
    await saved;
    // Over what the library holds now, so the next opening offers them.
    expect(t.unsaved.get("a")).toEqual({ note: "A and a new thought", was: lands ? "A" : "" });
  }
});

// The Astra swarm of 2026-12-30: what another screen wrote meanwhile, and edits the library refused.

test("Undo of a drag over a passage highlighted elsewhere since leaves that highlight and its note", async () => {
  const t = open();
  const { seen, save } = making(t);
  const there = ann("a", { note: "Written on the iPhone", end: 5 });
  save.ok(ann("a", { note: "Written on the iPhone", exact: "a b", end: 9, rev: 3, had: there }));
  await tick();
  expect(seen[0]).toContain("(was there)");
  const undo = t.steps[0]!.undo!();
  (await t.last("annotate a --exact=a --start 0")).ok();
  await undo;
  expect(t.hl.list()).toMatchObject([{ id: "a", note: "Written on the iPhone" }]);
});

test("a new highlight a read again already holds is listed once, and ⌘Z takes it back", async () => {
  const t = open();
  const { save } = making(t);
  t.hl.read([ann("b")], true);
  save.ok(ann("b"));
  await tick();
  expect(t.ids()).toEqual(["b"]);
  expect(t.steps[0]!.forgotten).toBe(false);
  const undo = t.steps[0]!.undo!();
  (await t.last("annotate b --status deleted")).ok();
  await undo;
  expect(t.ids()).toEqual([]);
});

test("a typed key point a read again already holds is listed once", async () => {
  const t = open();
  const done = t.hl.point(["highlight", "src", "--at", "4", "--note=x"], ann("pending-3", { point: true }));
  t.hl.read([ann("p", { point: true })], true);
  (await t.last("highlight src --at 4 --note=x")).ok(ann("p", { point: true }));
  await done;
  expect(t.ids()).toEqual(["p"]);
});

test("a highlight brought back is as the library had it when it went, not as this screen last read it", async () => {
  const t = open([ann("a", { note: "Old words" })]);
  const removed = t.hl.remove("a");
  (await t.last("annotate a --status deleted")).ok(ann("a", { status: "deleted", had: ann("a", { note: "New words", intent: "card", marks: ["card"] }) }));
  await removed;
  const undo = t.steps[0]!.undo!();
  (await t.last("annotate a --status open --marks=card --field keep --note=New words")).ok();
  await undo;
  expect(t.hl.find("a")).toMatchObject({ note: "New words", marks: ["card"] });
});

test("two refused edits in a row go back to what was last saved, and the typed words stay kept over it", async () => {
  const t = open([ann("a", { note: "Saved" })]);
  const typed = [t.hl.setNote("a", "One"), t.hl.setNote("a", "Two")];
  const marks = [t.hl.setIntent("a", "card"), t.hl.setIntent("a", "card", false)];
  for (let i = 0; i < 4; i++) (await t.last(["annotate a --field keep --note=One --note-was=Saved", "annotate a --field keep --note=Two --note-was=Saved", "annotate a --mark card --enabled true", "annotate a --mark card --enabled false"][i]!)).fail("Disk full"), await tick();
  await Promise.all([...typed, ...marks]);
  expect(t.hl.find("a")).toMatchObject({ note: "Saved", intent: "keep" });
  expect(t.unsaved.get("a")).toEqual({ note: "Two", was: "Saved" });
});

test("Undo of an edit made over a refused one goes back to what was saved before both", async () => {
  const t = open([ann("a", { note: "Saved", intent: "card", marks: ["card"] })]);
  const all = [t.hl.setNote("a", "One"), t.hl.setNote("a", "Two"), t.hl.setIntent("a", "card", false), t.hl.setIntent("a", "keep")];
  for (const how of ["fail", "ok", "fail", "ok"] as const) await tick(), how === "ok" ? t.sent.at(-1)!.ok() : t.sent.at(-1)!.fail("Disk full"), await tick();
  await Promise.all(all);
  expect(t.hl.find("a")).toMatchObject({ note: "Two", marks: [] });
  const [note, marks] = t.steps.filter((s) => s.undo && !s.forgotten);
  const back = marks!.undo!();
  (await t.last("annotate a --marks=card")).ok();
  await back;
  const words = note!.undo!();
  (await t.last("annotate a --field keep --note=Saved --note-was=Two")).ok();
  await words;
  expect(t.hl.find("a")).toMatchObject({ note: "Saved", marks: ["card"] });
});

test("the closing count waits for a removal, and for its Undo", async () => {
  const t = open([ann("a")]);
  const settled = async () => {
    let done = false;
    void t.hl.allSaved().then(() => (done = true));
    await tick(); await tick();
    return done;
  };
  const removed = t.hl.remove("a");
  expect(await settled()).toBe(false);
  t.sent.at(-1)!.ok();
  await removed;
  expect(await settled()).toBe(true);
  const undo = t.steps[0]!.undo!();
  expect(await settled()).toBe(false);
  t.sent.at(-1)!.ok();
  await undo;
  expect(await settled()).toBe(true);
});

test("a highlight removed on two screens comes back open, where this screen had it, never as removed", async () => {
  const anchor = { start: 3, end: 4 };
  const t = open([ann("a", { note: "Mine", anchor } as Partial<Annotation>)]);
  const removed = t.hl.remove("a");
  (await t.last("annotate a --status deleted")).ok(ann("a", { status: "deleted", had: ann("a", { note: "Mine", status: "deleted" }) }));
  await removed;
  const undo = t.steps[0]!.undo!();
  (await t.last("annotate a --status open --marks= --field keep --note=Mine")).ok();
  await undo;
  expect(t.hl.find("a")).toMatchObject({ status: "open", anchor });
});

test("clearing marks over a refused one, taken back before it lands, shows the marks that were sent", async () => {
  const t = open([ann("a")]);
  const all = [t.hl.setIntent("a", "card"), t.hl.setIntent("a", "keep")];
  await tick();
  const undo = t.steps[1]!.undo!(); // while both are out: it shows Key point, which is then refused
  expect(t.hl.find("a")!.marks).toEqual(["card"]);
  (await t.last("annotate a --mark card --enabled true")).fail("Disk full");
  await tick(); await tick();
  (await t.last("annotate a --marks=")).ok();
  await tick(); await tick();
  if (t.sent.length > 2) t.sent.at(-1)!.ok();
  await Promise.all([...all, undo]);
  expect(t.hl.find("a")).toMatchObject({ marks: [] });
});

test("a passage read again since its save came back keeps the newer words, type and place", async () => {
  const t = open([ann("a")]);
  const { save } = making(t);
  t.hl.read([ann("a", { note: "Written on the iPhone", intent: "card", marks: ["card"], exact: "a b c", end: 5, rev: 5 })], true);
  save.ok(ann("a", { exact: "a b", end: 3, rev: 2, had: ann("a") }));
  await tick();
  expect(t.hl.list()).toMatchObject([{ id: "a", note: "Written on the iPhone", marks: ["card"], exact: "a b c", rev: 5 }]);
});

test("a question asked on a passage already highlighted is one step: its words, mark and reach, there and back", async () => {
  const had = ann("a", { intent: "card", marks: ["card"], questionText: "Before?" } as Partial<Annotation>);
  const now = ann("a", { intent: "question", marks: ["card", "question"], questionText: "Why?", exact: "a b", end: 3 } as Partial<Annotation>);
  const t = open([now]);
  const moved: boolean[] = [];
  const s = t.hl.spanStep("a", had, now, (on) => moved.push(on), "question", { from: "Before?", to: "Why?" });
  const back = s.remove();
  (await t.last("annotate a --exact=a --start 0 --mark question --enabled false --field question --note=Before? --if-note=Why?")).ok();
  await back;
  expect(t.hl.find("a")).toMatchObject({ marks: ["card"], exact: "a", questionText: "Before?" });
  const again = s.bring();
  (await t.last("annotate a --exact=a b --start 0 --mark question --enabled true --field question --note=Why? --if-note=Before?")).ok();
  await again;
  expect(moved).toEqual([false, true]);
  // Reworded since: the step says so and changes nothing.
  t.hl.set((l) => l.map((a) => ({ ...a, questionText: "Reworded" })));
  await expect(s.remove()).rejects.toThrow("changed since");
  expect(t.hl.find("a")).toMatchObject({ questionText: "Reworded", exact: "a b" });
});

test("Undo of a question reworded on another screen, not read here yet, leaves it as it is there", async () => {
  const had = ann("a", { marks: [] } as Partial<Annotation>), now = ann("a", { marks: ["question"], questionText: "Why?" } as Partial<Annotation>);
  const t = open([now]);
  const back = t.hl.spanStep("a", had, now, undefined, "question", { from: "", to: "Why?" }).remove();
  (await t.last("annotate a --mark question --enabled false --field question --note= --if-note=Why?")).ok({ ...now, rev: 3, questionText: "Why, there?", note: "read later", stands: true });
  await expect(back).rejects.toThrow("Left as it is");
  expect(t.hl.find("a")).toMatchObject({ marks: ["question"], questionText: "Why, there?", rev: 1 });
  expect(t.hl.find("a")!.note).toBeUndefined();
});

test("a highlight grown on another screen before it was removed here comes back where it was there", async () => {
  const t = open([ann("a")]);
  const removed = t.hl.remove("a");
  (await t.last("annotate a --status deleted")).ok(ann("a", { status: "deleted", had: ann("a", { exact: "a b", end: 3 }) }));
  await removed;
  const undo = t.steps[0]!.undo!();
  (await t.last("annotate a --status open --marks= --field keep --note=")).ok();
  await undo;
  expect(t.hl.find("a")).toMatchObject({ exact: "a b" });
  expect(t.page).toEqual(["off a", "on a elsewhere"]);
});

test("a passage marked again keeps where it is now, though the save says where it was", async () => {
  const anchor = { start: 40, end: 41 };
  const t = open([ann("a", { anchor } as Partial<Annotation>)]);
  const { save } = making(t);
  save.ok(ann("a", { rev: 2, had: ann("a") }));
  await tick();
  expect(t.hl.find("a")).toMatchObject({ rev: 2, anchor });
});

test("Undo during a resize waits for the edge, keeps the note and redoes just the edge", async () => {
  const a = ann("a", { exact: "one two", end: 7, note: "mine" });
  const t = open([a]);
  const moved: string[] = [];
  const save = t.hl.resize(a.id, { start: 0, exact: "one two" }, { start: 0, exact: "one" }, (at) => void moved.push(at.exact));
  const edge = t.steps.at(-1)!;
  expect(edge.message).toBe("Moved the highlight’s edge");
  expect(edge.held).toBeDefined();
  const undo = edge.held!.then(edge.undo!);
  (await t.last("annotate a --exact=one --start 0")).ok();
  await save;
  (await t.last("annotate a --exact=one two --start 0")).ok();
  await undo;
  expect(t.hl.find("a")).toMatchObject({ exact: "one two", note: "mine" });
  const redo = edge.redo!();
  (await t.last("annotate a --exact=one --start 0")).ok();
  await redo;
  expect(t.hl.find("a")).toMatchObject({ exact: "one", note: "mine" });
  expect(moved).toEqual(["one two", "one"]);
});

test("two quick edge moves wait for the real id and a failed second move restores the first", async () => {
  const t = open();
  const { save } = making(t);
  const first = { start: 0, exact: "one" };
  const one = t.hl.resize("pending-1", { start: 0, exact: "a" }, first, () => {});
  const two = t.hl.resize("pending-1", first, { start: 0, exact: "one two" }, () => {});
  expect(t.steps.length).toBe(3);
  save.ok(ann("real"));
  (await t.last("annotate real --exact=one --start 0")).ok();
  await one;
  expect(t.hl.find("real")?.exact).toBe("one two");
  (await t.last("annotate real --exact=one two --start 0")).fail("offline");
  await expect(two).rejects.toThrow("offline");
  expect(t.hl.find("real")?.exact).toBe("one");
  expect(t.steps[2]!.forgotten).toBe(true);
});

test("two edge moves refused go back to the edge last saved, on the page too, never to the first one", async () => {
  const t = open([ann("a", { exact: "one", end: 3 })]);
  const painted: string[] = [];
  const drag = (from: string, to: string) => t.hl.resize("a", { start: 0, exact: from }, { start: 0, exact: to }, (at, failed) => void painted.push(`${at.exact} ${failed ?? false}`));
  const one = drag("one", "one two"), two = drag("one two", "one two three");
  (await t.last("annotate a --exact=one two --start 0")).fail("disk full");
  await expect(one).rejects.toThrow("disk full");
  (await t.last("annotate a --exact=one two three --start 0")).fail("disk full");
  await expect(two).rejects.toThrow("disk full");
  expect(t.hl.find("a")?.exact).toBe("one");
  expect(painted).toEqual(["one true"]);
});

test("a highlight resized across a heading is filed by where it now starts, and by where it was once that is taken back or refused", async () => {
  // Opened from the library, a highlight says where its passage is now (`anchor`), here after text was added above it.
  const anchor = { start: 40, end: 47 };
  const t = open([ann("a", { exact: "one two", start: 10, end: 17, anchor } as Partial<Annotation>)]);
  // As Collected, the page and a copy read it.
  const at = () => { const a = t.hl.find("a")!; return a.anchor?.start ?? a.start; };
  const narrow = () => t.hl.resize("a", { start: 10, exact: "one two" }, { start: 44, exact: "two" }, () => {});
  const save = narrow();
  expect(at()).toBe(44);
  (await t.last("annotate a --exact=two --start 44")).fail("disk full");
  await expect(save).rejects.toThrow("disk full");
  expect(at()).toBe(40);
  const again = narrow();
  (await t.last("annotate a --exact=two --start 44")).ok();
  await again;
  const undo = t.steps.at(-1)!.undo!();
  expect(at()).toBe(40);
  (await t.last("annotate a --exact=one two --start 10")).ok();
  await undo;
  const redo = t.steps.at(-1)!.redo!();
  expect(at()).toBe(44);
  (await t.last("annotate a --exact=two --start 44")).ok();
  await redo;
});

test("a highlight made by ear takes the whole point when it comes back, quietly; an edge he moved or a removal meanwhile stands", async () => {
  const wide = { ...ann("a", { rev: 2, exact: "one two three", start: 0, end: 13, heard: true }), widened: { vendor: "claude", model: "m", prompt_version: "full-point@1" } } as Annotation;
  const heard = ann("a", { exact: "two", start: 4, end: 7, heard: true });
  const t = open([heard]);
  const grown = t.hl.fullPoint("a");
  (await t.last("full-point a")).ok(wide);
  expect((await grown)?.exact).toBe("one two three");
  expect(t.hl.find("a")).toMatchObject({ exact: "one two three", start: 0, end: 13 });
  expect(t.said()).toEqual([]);

  const m = open([heard]);
  const late = m.hl.fullPoint("a");
  const ask = await m.last("full-point a");
  const drag = m.hl.resize("a", { start: 4, exact: "two" }, { start: 4, exact: "two three" }, () => {});
  await tick();
  ask.ok(wide);
  expect(await late).toBeUndefined();
  expect(m.hl.find("a")!.exact).toBe("two three");
  m.sent.at(-1)!.ok(ann("a"));
  await drag;

  const f = open([heard]);
  const failed = f.hl.fullPoint("a");
  (await f.last("full-point a")).fail("claude returned invalid full-point output twice: too long");
  expect(await failed).toBeUndefined();
  // No AI at all: said to the caller, so it doesn't try the rest.
  const none = f.hl.fullPoint("a");
  (await f.last("full-point a")).fail("not signed in");
  await expect(none).rejects.toThrow("not signed in");
  expect(f.hl.find("a")!.exact).toBe("two");
  // He has hold of its edge as the answer lands: it waits, and let go where it was, the highlight grows.
  let hold = true;
  const held = f.hl.fullPoint("a", () => hold);
  (await f.last("full-point a")).ok(wide);
  await tick();
  expect(f.hl.find("a")!.exact).toBe("two");
  hold = false;
  expect((await held)?.exact).toBe("one two three");
});
