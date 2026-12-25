import { afterEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { inTextField, is, keepKeysIn, rebind, resetKeys, reviewDigit } from "../src/keys";

// Execute the production callbacks with explicit component state. No React effects, browser,
// AI or library writes. This tests dispatch; native composition delivery needs a device check.
function callback(file: string, start: string, end: string, scope: Record<string, unknown>, after = "") {
  const source = readFileSync(new URL(`../src/${file}.tsx`, import.meta.url), "utf8");
  const anchor = source.indexOf(after);
  if (anchor < 0) throw Error(`Missing ${file} control ${after}`);
  const from = source.indexOf(start, anchor);
  const to = source.indexOf(end, from + start.length);
  if (from < 0 || to < 0) throw Error(`Missing ${file} callback`);
  const js = new Bun.Transpiler({ loader: "tsx" }).transformSync(`const fn = ${source.slice(from + start.length, to + (start === "onKeyDown={" ? 1 : 0))};`);
  return new Function(...Object.keys(scope), `${js}; return fn;`)(...Object.values(scope));
}
function event(key: string, extra: Record<string, unknown> = {}) {
  const e = { key, code: key, keyCode: 0, repeat: false, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false,
    isComposing: false, defaultPrevented: false, stopPropagation() {}, preventDefault() { this.defaultPrevented = true; }, ...extra };
  return Object.assign(e, { nativeEvent: e });
}
// No other test has to install a DOM first. The actual callback uses
// instanceof Element before asking whether the drawing board owns the key.
class KeyTarget {
  readonly tagName = "DIV";
  constructor(private readonly inDrawing = false) {}
  contains() { return false; }
  closest(selector: string) { return this.inDrawing && selector === "[data-answer-drawing]" ? this : null; }
}
const surface = new KeyTarget();
function review(scope: Record<string, unknown> = {}) {
  return callback("Review", "keyRef.current = ", ";\n  useEffect", {
    Element: KeyTarget, paused: false, under: false, root: { current: surface }, document: { body: surface, querySelectorAll: () => [] },
    is, inTextField, reviewDigit, s: { busy: false }, showFactStatus: false, phase: "checked", asking: false, end: null, quick: false,
    card: { id: "A", kind: "card" }, shownAnswerAt: { current: Date.now() - 1000 }, lastKey: { current: "" }, suggested: 3, PHONE: false, passage: null,
    ...scope,
  });
}
afterEach(() => resetKeys());

describe("KEYS-01 composition stays in text editing", () => {
  for (const composition of [{ isComposing: true, keyCode: 13 }, { isComposing: false, keyCode: 229 }]) {
    test(`Add, Tutor, Review and TitleField ignore composition commands ${JSON.stringify(composition)}`, () => {
      const calls: string[] = [];
      const add = callback("Add", "onKeyDown={", "}}\n", { is, go: () => calls.push("add"), skillsRef: { current: null }, onClose: () => calls.push("close add") }, 'aria-label={following ? "Link" : "Link, file path or text"}');
      const tutor = callback("Tutor", "onKeyDown={", "}}\n", { at: null, input: "日本", send: () => calls.push("send"), files: [], busy: false, lastTurn: null }, 'aria-label="Message the tutor"');
      const settled = { current: false };
      const title = callback("TitleField", "onKeyDown={", "}}\n", { keepKeysIn, busy: { current: false }, settled, onClose: () => calls.push("close title"), commit: () => calls.push("save") });
      const onReview = review({ phase: "answer", s: { busy: false, finish: () => calls.push("finish") } });
      for (const key of ["Enter", "Escape"]) {
        for (const on of [add, tutor, title, onReview]) {
          const e = event(key, { ...composition, target: { tagName: "TEXTAREA" } });
          on(e);
          expect(e.defaultPrevented).toBe(false);
        }
      }
      expect(settled.current).toBe(false);
      expect(calls).toEqual([]);
      add(event("Enter"));
      tutor(event("Enter"));
      title(event("Enter"));
      onReview(event("Escape"));
      expect(calls).toEqual(["add", "send", "save", "finish"]);
    });
  }
  test("Tutor's mention picker leaves composing navigation and confirmation to the IME", () => {
    const calls: string[] = [];
    const on = callback("Tutor", "onKeyDown={", "}}\n", {
      at: {}, matches: ["source"], active: 0, input: "日本", files: [], busy: false, lastTurn: null,
      setPick: () => calls.push("pick"), choose: () => calls.push("choose"), setAt: () => calls.push("close"), send: () => calls.push("send"),
    }, 'aria-label="Message the tutor"');
    for (const key of ["Enter", "Tab", "ArrowDown", "Escape"]) on(event(key, { keyCode: 229 }));
    expect(calls).toEqual([]);
    on(event("Enter"));
    expect(calls).toEqual(["choose"]);
  });
});

describe("KEYS-03 modified Review shortcuts", () => {
  for (const [modifier, flag] of [["Meta", "metaKey"], ["Ctrl", "ctrlKey"], ["Alt", "altKey"], ["Shift", "shiftKey"]]) {
    test(`accepted ${modifier} shortcuts reach every checked-answer action`, () => {
      for (const id of ["edit-card", "ask", "bad-version", "passage-next", "passage-prev"] as const) {
        resetKeys();
        expect(rebind(id, `${modifier}+KeyE`, true)).toBeNull();
        const calls: string[] = [];
        const on = review({ card: { id: "A", kind: "card", variant: "v1" }, passage: { quotes: [1, 2, 3] },
          edit: () => calls.push("edit-card"), setAsking: () => calls.push("ask"), badVersion: () => calls.push("bad-version"),
          setQuoteAt: (next: (i: number) => number) => calls.push(next(1) === 2 ? "passage-next" : "passage-prev"),
        });
        on(event("e", { code: "KeyE", [flag!]: true, target: surface }));
        expect(calls).toEqual([id]);
      }
    });
  }
  test("modified shortcuts keep text focus, repeat and answer-delay protection; fixed ratings stay unmodified", () => {
    resetKeys();
    expect(rebind("edit-card", "Meta+KeyE")).toBeNull();
    let edits = 0, ratings = 0;
    const scope = { edit: () => edits++, rate: () => ratings++ };
    const on = review(scope);
    on(event("e", { code: "KeyE", metaKey: true, target: { tagName: "TEXTAREA" } }));
    on(event("e", { code: "KeyE", metaKey: true, repeat: true, target: surface }));
    // Right after the answer shows, the key that showed it is let go once more; another key acts (F1005).
    review({ ...scope, shownAnswerAt: { current: Date.now() }, lastKey: { current: "e" } })(event("e", { code: "KeyE", metaKey: true, target: surface }));
    expect(edits).toBe(0);
    review({ ...scope, shownAnswerAt: { current: Date.now() }, lastKey: { current: "Backspace" } })(event("1", { code: "Digit1", target: surface }));
    expect(ratings).toBe(1);
    ratings = 0;
    for (const flag of ["metaKey", "ctrlKey", "altKey"]) {
      on(event("3", { code: "Digit3", [flag]: true, target: surface }));
      on(event("Enter", { [flag]: true, target: surface }));
    }
    expect(edits).toBe(0);
    expect(ratings).toBe(0);
    expect(rebind("edit-card", "Meta+Digit3")).toBeNull();
    on(event("3", { code: "Digit3", metaKey: true, target: surface }));
    expect(edits).toBe(1);
    expect(ratings).toBe(0);
  });
});

test("KEYS-04 one held Retire press removes only one exercise after its save completes", async () => {
  const { ReviewSession } = await import("../src/review-session");
  resetKeys();
  const calls: string[] = [];
  const s = new ReviewSession(false, (async (...args: string[]) => { calls.push(args.join(" ")); return null; }) as never);
  s.queue = ["A", "B", "C"].map((id) => ({ id, state: "live", kind: "card", skills: [] })) as never;
  s.screen = { notify: () => Object.assign(() => {}, { undo() {}, hold() {} }), shown: () => null, unrated() {}, press() {}, onClose() {} };
  async function press(repeat: boolean) {
    const card = { id: s.queue![0]!.id, state: "live" };
    let write = Promise.resolve(false);
    const on = review({ s, phase: "answer", card, retire: () => { write = s.retire(card, false); } });
    const e = event("Backspace", { code: "Backspace", metaKey: true, shiftKey: true, repeat, target: surface });
    on(e);
    await write;
    expect(e.defaultPrevented).toBe(true);
  }
  await press(false);
  expect(s.busy).toBe(false);
  await press(true);
  await press(true);
  expect(calls).toEqual(["card retire A"]);
  // `s.queue` was narrowed by the assignment above; the presses changed it since.
  expect((s.queue as { id: string }[] | null)?.map((c) => c.id)).toEqual(["B", "C"]);
  await press(false);
  expect(calls).toEqual(["card retire A", "card retire B"]);
  expect((s.queue as { id: string }[] | null)?.map((c) => c.id)).toEqual(["C"]);
});

describe("Review: a held key belongs to the step where he pressed it", () => {
  test("holding Return cannot reveal the next blank Fact or use up a retry", () => {
    const calls: [boolean, boolean][] = [];
    for (const tried of [false, true]) {
      const field = callback("Review", "onKeyDown={", "}}\n", {
        tried, drawing: undefined, answer: tried ? "wrong" : "",
        check: (noIdea: boolean, show: boolean) => calls.push([noIdea, show]),
      }, 'className="field quiz-answer quiz-answer-line"');
      field(event("Enter", { repeat: true }));
      field(event("Enter"));
    }
    expect(calls).toEqual([[true, false], [false, true]]);
  });

  // F-new-review-held-reveal
  test("a key held on the board cannot reveal an answer when Text takes focus", () => {
    const calls: string[] = [];
    const field = { tagName: "TEXTAREA" };
    const on = review({
      phase: "answer", card: { kind: "prompt", in_head_ok: true }, tried: false, drawing: undefined,
      check: (noIdea: boolean) => calls.push(noIdea ? "No idea" : "Check"),
      answerInHead: () => calls.push("In my head"),
    });
    for (const key of ["Backspace", "Enter"]) {
      const modifier = key === "Backspace" ? { metaKey: true } : { altKey: true };
      on(event(key, { ...modifier, target: new KeyTarget(true) }));
      const held = event(key, { ...modifier, target: field, repeat: true });
      on(held);
      expect(held.defaultPrevented).toBe(true);
      const plain = event(key, { target: field, repeat: true });
      on(plain);
      expect(plain.defaultPrevented).toBe(false);
      on(event(key, { ...modifier, target: field }));
    }
    const retry = review({
      phase: "answer", tried: true, drawing: undefined,
      check: (_: boolean, show: boolean) => { if (show) calls.push("Show answer"); },
    });
    for (const repeat of [true, false]) retry(event("Backspace", { metaKey: true, target: { tagName: "INPUT" }, repeat }));
    expect(calls).toEqual(["No idea", "In my head", "Show answer"]);
  });

  test("holding Check or a rating cannot check the retry or choose confidence on the next exercise", () => {
    const calls: string[] = [];
    const retry = review({ phase: "answer", tried: true, showFactStatus: true, check: () => calls.push("check") });
    const next = review({ phase: "answer", pickSure: () => calls.push("confidence") });
    for (const repeat of [true, false]) {
      retry(event("Enter", { metaKey: true, target: { tagName: "INPUT" }, repeat }));
      next(event("3", { code: "Digit3", target: surface, repeat }));
    }
    expect(calls).toEqual(["check", "confidence"]);
  });
});

describe("KEYS-05 Review accepts keypad confidence and ratings", () => {
  test("top-row and keypad digits choose confidence 1–3 and ratings 1–4", () => {
    resetKeys();
    for (const prefix of ["Digit", "Numpad"]) {
      const confidence: number[] = [], ratings: number[] = [];
      const answer = review({ phase: "answer", pickSure: (n: number) => confidence.push(n) });
      const checked = review({ rate: (n: number) => ratings.push(n) });
      for (let n = 0; n <= 5; n++) {
        const e = event(String(n), { code: `${prefix}${n}`, target: surface });
        answer(e);
        checked(e);
      }
      expect(confidence).toEqual([1, 2, 3]);
      expect(ratings).toEqual([1, 2, 3, 4]);
    }
  });
  test("the drawing board and a hidden confidence choice leave digits alone", () => {
    const confidence: number[] = [];
    const answer = { phase: "answer", pickSure: (n: number) => confidence.push(n) };
    for (const prefix of ["Digit", "Numpad"]) {
      for (const target of [surface, new KeyTarget(true)]) {
        const e = event("2", { code: prefix + "2", target });
        review({ ...answer, showFactStatus: target === surface })(e);
        expect(e.defaultPrevented).toBe(false);
      }
    }
    expect(confidence).toEqual([]);
  });
  test("keypad navigation, modifiers, typing and held ratings do not rate", () => {
    const ratings: number[] = [], confidence: number[] = [];
    const on = review({ rate: (n: number) => ratings.push(n) });
    const answer = review({ phase: "answer", pickSure: (n: number) => confidence.push(n) });
    for (const extra of [{ key: "PageDown" }, { metaKey: true }, { ctrlKey: true }, { altKey: true }, { target: { tagName: "INPUT" } }, { keyCode: 229 }]) {
      const e = event("3", { code: "Numpad3", target: surface, ...extra });
      on(e);
      answer(e);
    }
    on(event("3", { code: "Numpad3", target: surface, repeat: true }));
    expect(ratings).toEqual([]);
    expect(confidence).toEqual([]);
    on(event("Enter", { code: "NumpadEnter", target: surface }));
    expect(ratings).toEqual([3]);
  });
  test("a shifted number bound to Edit still edits instead of rating or choosing confidence", () => {
    resetKeys();
    expect(rebind("edit-card", "Shift+Digit3")).toBeNull();
    const calls: string[] = [];
    const answer = review({ phase: "answer", pickSure: (n: number) => calls.push("confidence " + n) });
    const checked = review({ edit: () => calls.push("edit"), rate: (n: number) => calls.push("rate " + n) });
    const edit = (target: unknown) => event("#", { code: "Digit3", shiftKey: true, target });
    for (const field of [{ tagName: "INPUT" }, { tagName: "TEXTAREA" }]) {
      const typing = edit(field);
      answer(typing);
      checked(typing);
      expect(typing.defaultPrevented).toBe(false);
    }
    answer(edit(surface));
    checked(edit(surface));
    // The plain 3 still works, as does Shift on a layout that needs it to type a number.
    checked(event("3", { code: "Digit3", target: surface }));
    answer(event("2", { code: "Digit2", shiftKey: true, target: surface }));
    expect(calls).toEqual(["edit", "rate 3", "confidence 2"]);
  });
  test("an existing custom keypad shortcut still runs instead of rating or choosing confidence", () => {
    resetKeys();
    expect(rebind("edit-card", "Numpad3")).toBeNull();
    let edits = 0, ratings = 0, confidence = 0;
    const e = event("3", { code: "Numpad3", target: surface });
    review({ phase: "answer", pickSure: () => confidence++ })(e);
    review({ edit: () => edits++, rate: () => ratings++ })(e);
    expect(edits).toBe(1);
    expect(ratings).toBe(0);
    expect(confidence).toBe(0);
  });
});
