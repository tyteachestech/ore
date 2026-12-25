// F-new-review-late-miss and F-new-review-late-comparison. Hold a grade in the actual Review component.
// Open a fresh module for each window so it has its own draft and checked state.
import { afterAll, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { quiet } from "./fixtures/stub";
import { History } from "../src/history";
import type { Notify } from "../src/util";

const w = new Window();
w.document.write("<!doctype html><html><body></body></html>");
const g = globalThis as Record<string, unknown>;
const globals = ["window", "document", "HTMLElement", "Element", "Node", "MutationObserver", "ResizeObserver", "getComputedStyle",
  "navigator", "NodeFilter", "HTMLInputElement", "CustomEvent", "Event", "KeyboardEvent", "dispatchEvent",
  "localStorage", "addEventListener", "removeEventListener", "requestAnimationFrame",
  "cancelAnimationFrame", "matchMedia", "IS_REACT_ACT_ENVIRONMENT"];
const prior = globals.map(k => Object.getOwnPropertyDescriptor(g, k));
for (const k of globals) {
  const v = (w as unknown as Record<string, unknown>)[k];
  Object.defineProperty(g, k, { configurable: true, writable: true,
    value: k === "IS_REACT_ACT_ENVIRONMENT" ? true : typeof v === "function" && /^[a-z]/.test(k) ? v.bind(w) : v });
}
afterAll(async () => {
  await w.happyDOM.close();
  globals.forEach((k, i) => prior[i] ? Object.defineProperty(g, k, prior[i]!) : delete g[k]);
});
const { createRoot } = await import("react-dom/client");
const { HintProvider } = await import("../src/Hint");
const { kept, flushKept, DRAFT_MS } = await import("../src/util");

const key = "ore.review-drafts", checked = "ore.review-checked";
const first = { text: "Plum", asked: "\nWhich fruit?", revision: "first", conf: 2 };
const newer = { ...first, text: "Pear", revision: "edit", conf: 3, drawingOpen: true,
  drawing: { v: 1, marks: [{ kind: "label", at: [10, 10], text: "New drawing" }] } };
let n = 0;
type Timing = "before event" | "after event" | "pending edit" | "alone";
type Scenario = { rating?: number; explain?: boolean; edit?: typeof newer | "timer"; correct?: boolean; compare?: "new" | "same" | "reworded" };
async function reviewWindow(explain: boolean, rating: number, initial: (typeof first & { drawingOpen?: boolean }) | null = first) {
  let card = { id: "fruit" + ++n, item: "source", kind: explain ? "prompt" : "card", question: "Which fruit?",
    answer: "Apple", shown: "token", skills: [], rubric: explain ? ["Apple"] : [], state: "live", evidence: [] };
  const openStore = () => kept<typeof first & { firstTry?: string; elapsedMs?: number }>(key, undefined, { revision: v => v.revision });
  const at = Date.now() - 1000;
  if (initial) openStore().set(card.id, initial, at);
  await flushKept(false);
  const grade = Promise.withResolvers<unknown>();
  let requests = 0;
  const ratings: string[][] = [];
  Object.assign(w, { __TAURI_INTERNALS__: { invoke: async (_: string, { args = [] }: { args?: string[] }) => {
    if (args[0] === "session") return { id: "review" };
    if (args[0] === "due") return { queue: [card], first: card };
    if (args[0] === "show") return { title: "Fruit", body: "An apple.", annotations: [] };
    if (args[0] === "review") { ratings.push(args); return { ts: new Date().toISOString() }; }
    if (args[0] === "grade") return ++requests === 1 ? grade.promise : { rating: 3, covered: [true], feedback: "", gaps: [] };
    return null;
  } } });
  const slot = document.createElement("div");
  document.body.append(slot);
  const root = createRoot(slot);
  const mount = async (target = root) => {
    const { Review }: typeof import("../src/Review") = await import("../src/Review?pending" + ++n);
    await act(async () => target.render(<HintProvider><Review quick pick={null} skills={[]} onOpenSource={() => {}} onClose={() => {}} notify={quiet} /></HintProvider>));
  };
  const field = (view = slot) => view.querySelector<HTMLInputElement | HTMLTextAreaElement>(".quiz-answer")!;
  const check = (view = slot) => act(async () => { [...view.querySelectorAll("button")].find(b => b.textContent?.startsWith("Check"))!.click(); });
  const type = (value: string, view = slot) => act(async () => {
    // React loaded before a document existed also needs a focused key event
    // to detect the edit. Exercise both event paths regardless of suite order.
    field(view).focus();
    const Input = explain ? w.HTMLTextAreaElement : w.HTMLInputElement;
    Object.getOwnPropertyDescriptor(Input.prototype, "value")!.set!.call(field(view), value);
    field(view).dispatchEvent(new w.Event("input", { bubbles: true }) as unknown as Event);
    field(view).dispatchEvent(new w.KeyboardEvent("keyup", { key: value.slice(-1), bubbles: true }) as unknown as Event);
  });
  const reply = (covered = [true]) => act(async () => grade.resolve({ rating, covered, feedback: "", gaps: [] }));
  const reword = () => { card = { ...card, question: "Name a fruit.", shown: "new token" }; };
  const close = async () => {
    await act(async () => root.unmount());
    slot.remove();
  };
  return { root, slot, ratings, openStore, mount, field, check, type, reply, reword, close, at, get card() { return card; }, get requests() { return requests; } };
}
// F-new-review-optional-marks. The same optional detail must not lower a rating
// when the learner corrects the automatic marks or checks the answer by hand.
for (const mode of ["corrected", "in my head"] as const) {
  test(`Review keeps full credit without an optional point (${mode})`, async () => {
    const view = await reviewWindow(true, 3, mode === "corrected" ? { ...first, text: "Apple" } : null);
    const { slot, mount, check, reply } = view;
    Object.assign(view.card, { in_head_ok: true, rubric: ["Names the apple", "Optionally: gives the color"] });
    try {
      await mount();
      const mark = (i: number) => act(async () => slot.querySelectorAll<HTMLButtonElement>("button.quiz-mark")[i]!.click());
      const suggestion = () => slot.querySelector(".review-rate .suggested")?.textContent;
      if (mode === "corrected") {
        await check();
        await reply([true, true]);
        expect(suggestion()).toBe("Good");
        await mark(1);
      } else {
        await act(async () => { [...slot.querySelectorAll("button")].find(b => b.textContent?.startsWith("In my head"))!.click(); });
        expect(suggestion()).toBeUndefined();
        await mark(0);
      }
      expect(suggestion()).toBe("Good");
      await mark(1);
      expect(suggestion()).toBe("Good");
      await mark(0);
      expect(suggestion()).toBe("Again");
      expect(slot.querySelector(".sr-only[aria-live]")?.textContent).toBe("Exercise 1. Which fruit? Answer: Apple. Marked 0 of 1 key point.");
      await act(async () => slot.querySelector<HTMLButtonElement>('.review-rate button[value="3"]')!.click());
      expect(slot.querySelector(".review-guard")?.textContent).toContain("1 of 1 key point is marked missed");
      expect(view.requests).toBe(mode === "corrected" ? 1 : 0);
    } finally {
      await view.close();
    }
  });
}

async function pending(delivery: Timing, { rating = 1, explain = false, edit = newer, correct = false, compare }: Scenario = {}) {
  const view = await reviewWindow(explain, rating);
  const { root, slot, openStore, mount, field, check, type, reply, at, card } = view;
  try {
    await mount();
    expect(field().value).toBe(first.text);
    await check();
    expect(view.requests).toBe(1);
    if (compare) {
      if (compare === "reworded") view.reword();
      const answerKey = compare === "reworded" ? card.id + "\n\n" + view.card.question : card.id;
      const second = document.body.appendChild(document.createElement("div"));
      const other = createRoot(second);
      try {
        await mount(other);
        await type(card.answer, second);
        if (compare === "same") await type(first.text, second);
        await check(second);
        expect(second.querySelector(".review-rate")).toBeTruthy();
      } finally {
        await act(async () => other.unmount());
        second.remove();
      }
      await flushKept(false);
      const stored = () => kept<{ revision: string }>(checked).get(card.id)?.revision;
      let revision = openStore().get(answerKey)!.revision;
      expect(revision).not.toBe(first.revision);
      expect(stored()).toBe(revision);
      if (delivery === "after event") {
        for (const name of [key, checked]) w.dispatchEvent(Object.assign(new w.Event("storage"), { key: name }));
      }
      await reply();
      if (correct) {
        await flushKept(false);
        expect(stored()).toBe(revision);
        await type(card.answer);
        await check();
        await flushKept(false);
        const fresh = openStore().get(answerKey)!.revision;
        expect(fresh).not.toBe(revision);
        revision = fresh;
      }
      await act(async () => root.render(null));
      await flushKept(false);
      expect(openStore().get(answerKey)?.revision).toBe(revision);
      expect(stored()).toBe(revision);
      await mount();
      expect(slot.querySelector(".review-rate")).toBeTruthy();
      expect(slot.querySelector(".quiz-yours")?.textContent).toBe(compare === "same" ? first.text : card.answer);
      return;
    }
    if (delivery !== "alone") {
      // A corrected clock cannot turn a late check into the newest edit.
      if (edit === "timer") openStore().set(card.id, { ...first, elapsedMs: 450 }, at);
      else openStore().set(card.id, edit, Date.now() - 10_000);
      if (delivery !== "pending edit") await flushKept(false);
      if (delivery === "after event") w.dispatchEvent(Object.assign(new w.Event("storage"), { key }));
    }
    await reply();
    if (correct && edit !== "timer") {
      await flushKept(false);
      expect(field().value).toBe(first.text);
      expect(openStore().get(card.id)).toEqual(edit);
      await type(card.answer);
    }
    await act(async () => root.render(null));
    await flushKept(false);
    if (delivery === "alone" && rating === 3) {
      await mount();
      expect(slot.querySelector(".review-rate")).toBeTruthy();
      expect(slot.querySelector(".quiz-yours")?.textContent).toBe(first.text);
      expect(view.requests).toBe(1);
    } else if (delivery !== "alone" && edit !== "timer" && !correct) {
      expect(openStore().get(card.id)).toEqual(edit);
      await mount();
      expect(field().value).toBe(edit.text);
      expect(slot.querySelector(".review-rate, [data-tried=true]")).toBeNull();
    } else {
      expect(openStore().get(card.id)?.firstTry).toBe(first.text);
      await mount();
      expect(field().dataset.tried).toBe("true");
      if (!correct) await type(card.answer);
      expect(field().value).toBe(card.answer);
      await check();
      expect(slot.querySelector(".rate-2.suggested")?.textContent).toBe("Hard");
      await flushKept(false);
      expect(openStore().get(card.id)).toMatchObject({ text: card.answer, firstTry: first.text });
    }
  } finally {
    await view.close();
  }
}

// F-new-review-interrupted-hints. A hint matters before the first word,
// after the last one and while a check has not answered yet.
test("a pending Explain preserves both hints through a restart and the learner's own rating", async () => {
  const v = await reviewWindow(true, 3, null);
  const press = (name: string) => act(async () => { [...v.slot.querySelectorAll("button")].find(b => b.textContent === name)!.click(); });
  const reopen = async () => {
    await act(async () => v.root.render(null));
    await flushKept(false);
    await v.mount();
  };
  try {
    await v.mount();
    await press("Hint");
    await reopen();
    expect(v.slot.querySelector(".review-cue")?.textContent).toBe("A____");
    await v.type("Apple");
    await press("More");
    await v.check();
    await reopen();
    expect(v.field().value).toBe("Apple");
    expect(v.slot.querySelector(".review-cue")?.textContent).toBe("Ap___");
    await v.check();
    expect(v.slot.querySelector(".review-rate .suggested")?.textContent).toBe("Hard");
    await press("Good");
    expect(v.ratings).toHaveLength(1);
    expect(v.ratings[0]).toContain("--cued=2");
    expect(v.ratings[0]).toContain("--rating=3");
  } finally {
    await v.reply();
    await v.close();
  }
});

// F-new-review-restore-retry. A changed answer was pending on the
// only retry of a short Fact when the draft aged out.
test("Restore remembers a corrected second try with its hints", async () => {
  const v = await reviewWindow(false, 3, null);
  const earlier = { ...first, firstTry: "Plum", text: "Apple", cued: 1 };
  kept<typeof earlier>(key, 30 * DRAFT_MS).set(v.card.id, earlier, Date.now() - 2 * DRAFT_MS);
  await flushKept(false);
  try {
    await v.mount();
    expect(v.field().value).toBe("");
    expect(v.slot.querySelector(".review-cue")).toBeNull();
    await act(async () => v.slot.querySelector<HTMLButtonElement>("[aria-label='Restore earlier answer']")!.click());
    expect(v.field().dataset.tried).toBe("true");
    await v.check();
    await act(async () => v.slot.querySelector<HTMLButtonElement>(".review-rate .rate-2")!.click());
    expect(v.ratings[0]).toContain("--retried");
    expect(v.ratings[0]).toContain("--cued=1");
  } finally {
    await v.close();
  }
});

// F-new-review-window-controls. A mode switch, hint or confidence change
// in the stale window still works on screen, but must not replace newer work.
for (const [control, delivery] of [
  ["Draw", "after event"], ["Text", "before event"], ["Guess", "before event"], ["Think so", "after event"],
  ["Text", "pending edit"], ["Guess", "pending edit"], ["Sure", "pending edit"], ["Hint", "pending edit"],
] as const) {
  test(`choosing ${control} leaves the other window’s new text, drawing and confidence intact (${delivery})`, async () => {
    const initial = control === "Draw" || control === "Sure" ? null : { ...first, drawingOpen: control === "Text" };
    const view = await reviewWindow(false, 3, initial);
    const { slot, root, card, field, openStore, mount } = view;
    try {
      await mount();
      expect(field().value).toBe(initial?.text ?? "");
      openStore().set(card.id, newer, Date.now() - 10_000);
      if (delivery !== "pending edit") await flushKept(false);
      if (delivery === "after event") w.dispatchEvent(Object.assign(new w.Event("storage"), { key }));
      const button = [...slot.querySelectorAll("button")].find(b => b.textContent === control)!;
      await act(async () => button.click());
      if (control === "Hint") expect(slot.querySelector(".review-cue")?.textContent).toBe("A____");
      else expect(button.getAttribute("aria-checked")).toBe(control === "Think so" ? "false" : "true");
      await act(async () => root.render(null));
      await flushKept(false);
      expect(openStore().get(card.id)).toEqual(newer);
      await mount();
      expect(field().value).toBe(newer.text);
    } finally {
      await view.close();
    }
  });
}

test("a deliberate edit keeps the mode and confidence chosen in this window", async () => {
  const view = await reviewWindow(false, 3);
  const { slot, root, card, openStore, mount } = view;
  try {
    await mount();
    openStore().set(card.id, newer);
    await flushKept(false);
    w.dispatchEvent(Object.assign(new w.Event("storage"), { key }));
    const choose = (name: string) => act(async () => [...slot.querySelectorAll("button")].find(b => b.textContent === name)!.click());
    await choose("Guess");
    await view.type("Apricot");
    await choose("Draw");
    await act(async () => root.render(null));
    await flushKept(false);
    await mount();
    expect(view.field().value).toBe("Apricot");
    expect(slot.querySelector(".review-response")?.hasAttribute("data-drawing")).toBe(true);
    expect(slot.querySelector(".quiz-sure [aria-checked=true]")?.textContent).toBe("Guess");
  } finally {
    await view.close();
  }
});

// F-new-review-passive-comparison. Check both a passive reopen in Quick Quiz
// and an older Review window correcting an answer Quick Quiz has replaced.
for (const changed of [false, true]) {
  for (const delivery of ["before event", "after event"] as const) {
    const outcome = changed ? "leaves a newer checked answer alone" : "survives opening the comparison in Quick Quiz";
    test(`a manual Explain correction ${outcome} (${delivery})`, async () => {
      const view = await reviewWindow(true, 3);
      const { slot, card, root, mount, check, reply, openStore } = view;
      const second = document.body.appendChild(document.createElement("div"));
      const other = createRoot(second);
      const mark = (el: HTMLElement) => el.querySelector<HTMLButtonElement>("button.quiz-mark")!;
      try {
        await mount();
        if (changed) await mount(other);
        await check();
        await reply();
        await flushKept(false);
        expect(mark(slot).getAttribute("aria-pressed")).toBe("true");
        if (changed) {
          await view.type("Apricot", second);
          await check(second);
        } else await mount(other);
        expect(mark(second).getAttribute("aria-pressed")).toBe("true");
        await act(async () => other.render(null));
        await flushKept(false);
        const revision = openStore().get(card.id)!.revision;
        if (changed) expect(revision).not.toBe(first.revision);
        if (delivery === "after event") {
          for (const name of [key, checked]) w.dispatchEvent(Object.assign(new w.Event("storage"), { key: name }));
        }
        await act(async () => mark(slot).click());
        expect(mark(slot).getAttribute("aria-pressed")).toBe("false");
        await act(async () => root.render(null));
        await flushKept(false);
        expect(kept<{ revision: string }>(checked).get(card.id)?.revision).toBe(revision);
        await mount();
        expect(slot.querySelector(".quiz-yours")?.textContent).toBe(changed ? "Apricot" : first.text);
        expect(mark(slot).getAttribute("aria-pressed")).toBe(changed ? "true" : "false");
        expect(view.requests).toBe(changed ? 2 : 1);
      } finally {
        await act(async () => other.unmount());
        second.remove();
        await view.close();
      }
    });
  }
}

// F-new-review-late-marks. Both windows checked the very same draft.
for (const delivery of ["before event", "after event", "pending edit"] as const) {
  test(`a late Explain grade preserves a manual mark on the same saved answer (${delivery})`, async () => {
    const view = await reviewWindow(true, 3);
    const { slot, root, mount, check, reply } = view;
    const second = document.body.appendChild(document.createElement("div"));
    const other = createRoot(second);
    const mark = (el: HTMLElement) => el.querySelector<HTMLButtonElement>("button.quiz-mark")!;
    try {
      await mount();
      await check();
      await mount(other);
      await check(second);
      expect(view.requests).toBe(2);
      expect(mark(second).getAttribute("aria-pressed")).toBe("true");
      await act(async () => mark(second).click());
      expect(mark(second).getAttribute("aria-pressed")).toBe("false");
      if (delivery !== "pending edit") await flushKept(false);
      if (delivery === "after event") w.dispatchEvent(Object.assign(new w.Event("storage"), { key: checked }));
      await reply();
      await act(async () => root.render(null));
      await flushKept(false);
      await mount();
      expect(mark(slot).getAttribute("aria-pressed")).toBe("false");
      // After reopening, the learner still owns the recovered comparison.
      await act(async () => mark(slot).click());
      await act(async () => root.render(null));
      await mount();
      expect(mark(slot).getAttribute("aria-pressed")).toBe("true");
      expect(view.requests).toBe(2);
    } finally {
      await act(async () => other.unmount());
      second.remove();
      await view.close();
    }
  });
}

for (const delivery of ["before event", "after event", "pending edit"] as const) {
  test(`a late Fact miss leaves the other window's words, drawing and confidence intact (${delivery})`, () => pending(delivery));
  test(`a timer save from the other window preserves the second try (${delivery})`, () => pending(delivery, { edit: "timer" }));
}
for (const delivery of ["before event", "after event"] as const) {
  test(`a late grade leaves a reworded question’s comparison in place (${delivery})`, () =>
    pending(delivery, { rating: 3, compare: "reworded" }));
  for (const explain of [false, true]) {
    test(`a late ${explain ? "Explain" : "Fact"} grade preserves the other window’s checked revision (${delivery})`, () =>
      pending(delivery, { rating: 3, explain, compare: "new" }));
  }
}
test("an intentional correction and Check can save a new comparison", () => pending("after event", { compare: "new", correct: true }));
test("a delayed Fact check reopens without a second grade", () => pending("alone", { rating: 3 }));
test("a delayed Explain grade reopens without asking again", () => pending("alone", { rating: 3, explain: true }));
test("checking the same words after an edit keeps the newer comparison", () => pending("after event", { rating: 3, compare: "same" }));
test("identical words do not make the other window’s drawing part of the first try", () =>
  pending("after event", { edit: { ...newer, text: first.text } }));
test("typing a correction after a late miss keeps this window’s first try", () => pending("after event", { correct: true }));
test("the first Fact miss still reopens at the second try and accepts a deliberate correction", () => pending("alone"));
test("a late successful Fact check cannot reopen over the other window's answer", () => pending("after event", { rating: 3 }));
test("a late Explain grade cannot reopen over the other window's answer", () => pending("after event", { rating: 3, explain: true }));

// F-new-review-undo-checked-restore. Undo and Redo are the actual history actions
// registered by Restore. A fresh Review module reopens the resulting local state.
type Restored = "Fact" | "hints" | "drawing" | "late Fact" | "late miss" | "late Explain" | "Show answer";
type Visit = "open" | "closed" | "returned" | "interrupted" | "No idea";
async function undoRestore(kind: Restored, reopenAfter: "undo" | "redo", visit: Visit = "open") {
  const explain = kind === "late Explain", waiting = kind.startsWith("late");
  const missed = kind === "Show answer";
  const card = { id: "restore" + ++n, item: "fruit", kind: explain ? "prompt" : "card", question: "Which fruit?",
    answer: "Apple", shown: "token", skills: [], rubric: explain ? ["Apple"] : [], state: "live", evidence: [] };
  const old = { ...first, text: waiting || missed ? first.text : card.answer,
    ...(kind === "hints" ? { cued: 1 } : {}),
    ...(kind === "drawing" ? { drawing: newer.drawing, drawingOpen: true } : {}) };
  const at = Date.now() - 2 * DRAFT_MS;
  const drafts = () => kept<typeof old>(key, 30 * DRAFT_MS);
  drafts().set(card.id, old, at);
  await flushKept(false);
  const grade = Promise.withResolvers<unknown>();
  let grades = 0, ratings = 0;
  Object.assign(w, { __TAURI_INTERNALS__: { invoke: async (_: string, { args = [] }: { args?: string[] }) => {
    if (args[0] === "session") return { id: "review" };
    if (args[0] === "due") return { queue: [card], first: card };
    if (args[0] === "show") return { title: "Fruit", body: "An apple.", annotations: [] };
    if (args[0] === "grade") { grades++; return grade.promise; }
    if (args[0] === "review") ratings++;
    return null;
  } } });
  let landed = Promise.withResolvers<void>();
  const history = new History((_, error) => landed.reject(error), () => landed.resolve());
  const notify: Notify = (message, _, undo, redo) => {
    if (!undo) return quiet(message);
    const step = { message, undo, redo };
    history.push(step);
    return Object.assign(() => history.forget(step), { undo() {}, hold() {} });
  };
  const take = (direction: "undo" | "redo") => act(async () => {
    landed = Promise.withResolvers<void>();
    expect(history[direction]()).toBeDefined();
    await landed.promise;
  });
  const slot = document.body.appendChild(document.createElement("div"));
  const root = createRoot(slot);
  const original = ++n;
  const close = async () => {
    await act(async () => root.render(null));
    await flushKept(false);
  };
  const mount = async (visit = original) => {
    const { Review }: typeof import("../src/Review") = await import("../src/Review?restore" + visit);
    await act(async () => root.render(<HintProvider><Review quick pick={null} skills={[]} onOpenSource={() => {}} onClose={() => {}} notify={notify} /></HintProvider>));
  };
  const press = (selector: string) => act(async () => { slot.querySelector<HTMLButtonElement>(selector)!.click(); });
  const field = () => slot.querySelector<HTMLInputElement | HTMLTextAreaElement>(".quiz-answer");
  const reveal = () => act(async () => {
    const button = [...slot.querySelectorAll("button")].find(b => b.textContent?.startsWith(missed ? "Show answer" : "No idea"));
    expect(button).toBeDefined();
    button!.click();
  });
  const expectAnswer = async (restored: boolean) => {
    await flushKept(false);
    expect(slot.querySelector(".review-rate, .quiz-yours, [data-tried=true]")?.className).toBeUndefined();
    expect(field()?.value).toBe(restored ? old.text : "");
    if (kind === "hints" && restored) expect(slot.querySelector(".review-cue")?.textContent).toBe("Ap___");
    expect(field()?.readOnly).toBe(false);
    expect(!!slot.querySelector("button[aria-label='Restore earlier answer']")).toBe(!restored);
    expect(kept(checked).get(card.id)).toBeUndefined();
    if (restored) {
      expect(drafts().get(card.id)).toMatchObject({ text: old.text, conf: old.conf, ...(old.drawing && { drawing: old.drawing }) });
    } else {
      expect(drafts().get(card.id)).toEqual(old);
      expect(drafts().at(card.id)).toBe(at);
    }
    expect(ratings).toBe(0);
  };
  try {
    await mount();
    if (visit === "No idea") {
      await reveal();
      await close();
      await mount(++n);
      expect(slot.querySelector(".review-rate")).toBeTruthy();
      expect(drafts().get(card.id)).toEqual(old);
      expect(ratings).toBe(0);
      return;
    }
    await press("button[aria-label='Restore earlier answer']");
    expect(field()?.value).toBe(old.text);
    if (kind === "hints") {
      expect(slot.querySelector(".review-cue")?.textContent).toBe("A____");
      await act(async () => { [...slot.querySelectorAll("button")].find(b => b.textContent === "More")!.click(); });
    }
    await press("#review-check");
    if (missed) {
      await act(async () => grade.resolve({ rating: 1, covered: [], feedback: "", gaps: [] }));
      await reveal();
    }
    await flushKept(false);
    expect(grades).toBe(waiting || missed ? 1 : 0);
    const comparison = kept(checked).get(card.id);
    if (!waiting) expect(comparison).toBeDefined();
    if (!waiting || explain) expect(slot.querySelector(".review-rate")).toBeTruthy();
    if (visit === "closed" || visit === "returned") {
      await close();
      if (visit === "returned") await mount();
    }
    await take("undo");
    if (reopenAfter === "redo") {
      await expectAnswer(false);
      await take("redo");
    }
    if (waiting) await act(async () => grade.resolve({ rating: kind === "late miss" ? 1 : 3, covered: [true], feedback: "", gaps: [] }));
    if (visit !== "closed") await expectAnswer(reopenAfter === "redo");
    await close();
    if (visit === "interrupted") {
      // The draft write succeeded, but the app quit before clearing the comparison.
      kept(checked).set(card.id, comparison);
      await flushKept(false);
    }
    await mount(++n);
    await expectAnswer(reopenAfter === "redo");
    expect(grades).toBe(waiting || missed ? 1 : 0);
  } finally {
    await act(async () => root.unmount());
    slot.remove();
  }
}

test("Undo Restore after Check reopens blank with Restore available and no rating", () => undoRestore("Fact", "undo"));
test("Redo Restore after Check returns only the editable answer", () => undoRestore("Fact", "redo"));
test("Redo Restore after Check returns the drawing and words without a comparison", () => undoRestore("drawing", "redo"));
test("an earlier hint and another after Restore survive Undo, Redo and reopening", () => undoRestore("hints", "redo"));
test("Undo Restore ignores a late Fact result", () => undoRestore("late Fact", "undo"));
test("Redo Restore ignores a late Fact miss without imposing a second try", () => undoRestore("late miss", "redo"));
test("Redo Restore ignores a late Explain grade", () => undoRestore("late Explain", "redo"));
test("Undo Restore works after Show answer without an edit", () => undoRestore("Show answer", "redo"));
test("Undo Restore while Review is closed removes its comparison", () => undoRestore("Fact", "undo", "closed"));
test("Undo and Redo Restore after returning to Review update the open exercise", () => undoRestore("Fact", "redo", "returned"));
test("reopening ignores the comparison of a restored answer already undone", () => undoRestore("Fact", "undo", "interrupted"));
test("No idea with an earlier answer set aside still reopens the comparison", () => undoRestore("Fact", "undo", "No idea"));
