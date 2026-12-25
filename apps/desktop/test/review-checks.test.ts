import { expect, test } from "bun:test";
import { reviewChecks, suggestedRating } from "../src/review-checks";
import type { Grade } from "../src/ore";

const grade = (rating: number, covered: boolean[] = []): Grade => ({
  card: "a", rating, covered, gaps: [], feedback: "", evidence: [], ai: { vendor: "test", model: "fixture", prompt_version: "1" },
});
const fact = { typed: "same words", expected: "A label", tried: false, show: false };
const waiting = () => {
  let reply!: (g: Grade) => void;
  const result = new Promise<Grade>((resolve) => { reply = resolve; });
  return { check: () => result, reply };
};

test("a first try belongs only to this Fact and returning restores only the saved words", async () => {
  const checks = reviewChecks(() => {});
  expect((await checks.fact(fact, async () => grade(1)))?.retry).toBe(true);
  expect(checks.firstTry).toBe(fact.typed);
  checks.reset();
  expect(checks.firstTry).toBe("");
  expect(await checks.fact(fact, async () => grade(3))).toMatchObject({ retry: false, read: { rating: 3 } });
  checks.restore(fact.typed);
  let calls = 0;
  const same = await checks.fact({ ...fact, tried: true }, async () => (calls++, grade(3)));
  expect(same?.retry).toBe(false);
  expect(calls).toBe(0);
});

// F-new-review-retry-grade
test("a Fact retry keeps the first grade only when it keeps the first answer", async () => {
  const checks = reviewChecks(() => {});
  const first = grade(1);
  expect((await checks.fact(fact, async () => first))?.retry).toBe(true);
  let calls = 0;
  const second = grade(3);
  const retry = (typed: string, show = false) =>
    checks.fact({ ...fact, typed, tried: true, show, firstRead: first }, async () => (calls++, second));
  expect((await retry(fact.expected))?.read).toBeNull();
  expect((await retry(fact.expected, true))?.read).toBeNull();
  expect((await retry(fact.typed))?.read).toBe(first);
  expect((await retry(fact.typed, true))?.read).toBe(first);
  expect((await retry("  ", true))?.read).toBe(first); // Show answer restores his first words.
  expect(calls).toBe(0);
  expect((await retry("new wording", true))?.read).toBe(second);
  expect(calls).toBe(1);
});

// F1684
test("a late Fact cannot hold the next answer, clear its wait or supply its mark", async () => {
  const states: boolean[] = [];
  const checks = reviewChecks((v) => states.push(v));
  const a = waiting(), b = waiting();
  const old = checks.fact(fact, a.check);
  let repeated = 0;
  expect(await checks.fact(fact, async () => (repeated++, grade(1)))).toBeUndefined();
  expect(repeated).toBe(0);
  checks.reset();
  const now = checks.fact(fact, b.check);
  a.reply(grade(1));
  expect(await old).toBeUndefined();
  expect(checks.firstTry).toBe("");
  expect(states).toEqual([true, false, true]);
  b.reply(grade(4));
  expect(await now).toMatchObject({ retry: false, read: { rating: 4 } });
  expect(states.at(-1)).toBe(false);
});

// F2321
test("a typo without a grader goes straight to comparison, without a verdict or a second try", async () => {
  const checks = reviewChecks(() => {});
  const typo = { ...fact, typed: "Retreval practice", expected: "Retrieval practice" };
  expect(await checks.fact(typo)).toMatchObject({ retry: false, read: null, asked: false });
  expect(checks.firstTry).toBe("");
  expect(await checks.fact(typo, async () => null)).toMatchObject({ retry: false, read: null });
  expect(await checks.fact(typo, async () => grade(3))).toMatchObject({ retry: false, read: { rating: 3 } });
  expect(await checks.fact({ ...fact, typed: "m/a", expected: "m*a" })).toMatchObject({ retry: true, asked: false });
});

test("a changed Fact keeps its next step instead of silently losing the verdict (F-new-review-stale-check)", async () => {
  const checks = reviewChecks(() => {});
  const why = "This exercise changed elsewhere. Reopen Review to answer the updated question.";
  const result = await checks.fact(fact, async () => { throw new Error(why); });
  expect(result).toMatchObject({ retry: false, read: null, error: why });
});

test("a manual reveal cancels the outstanding check and an ungraded answer stays his to judge", async () => {
  const checks = reviewChecks(() => {}, 15);
  const a = waiting();
  const old = checks.fact(fact, a.check);
  checks.cancelFact();
  a.reply(grade(1));
  expect(await old).toBeUndefined();
  expect(await checks.fact(fact, waiting().check)).toMatchObject({ retry: false, read: null });
  checks.reset();
  expect(await checks.fact(fact, async () => { throw new Error("offline"); })).toMatchObject({ retry: false, read: null });
  checks.reset();
  expect((await checks.fact({ ...fact, typed: "A label" }))?.retry).toBe(false);
  expect((await checks.fact({ ...fact, show: true }))?.retry).toBe(false);
});

test("Explain accepts only the latest grade for exactly the current key points", async () => {
  const checks = reviewChecks(() => {});
  const late = waiting();
  const wrong = checks.explain(2, late.check);
  checks.edited();
  late.reply(grade(4, [true, true]));
  expect(await wrong).toBeUndefined();
  const prior = waiting();
  const first = checks.explain(2, prior.check);
  const good = await checks.explain(2, async () => grade(2, [true, false]));
  expect(good).toEqual({ grade: grade(2, [true, false]) });
  prior.reply(grade(4, [true, true]));
  expect(await first).toBeUndefined();
  expect(await checks.explain(2, async () => grade(4, [true]))).toMatchObject({ error: expect.stringContaining("key points") });
  const pending = waiting();
  const earlier = checks.explain(2, pending.check);
  checks.reset();
  pending.reply(grade(1));
  expect(await earlier).toBeUndefined();
});

test("the suggestion follows his marks and hints, never records a rating", () => {
  const base = { kind: "card" as const, answer: "wrong", expected: "right", rubric: [], tried: false, read: null, inHead: false, failed: false, remark: false, marks: null, grade: null, cued: 0 };
  expect(suggestedRating(base)).toBeUndefined();
  expect(suggestedRating({ ...base, answer: "" })).toBe(1);
  expect(suggestedRating({ ...base, read: grade(4) })).toBe(3);
  expect(suggestedRating({ ...base, read: grade(4), tried: true })).toBe(2);
  expect(suggestedRating({ ...base, answer: "right", cued: 2 })).toBe(2);
  const explain = { ...base, kind: "prompt" as const, rubric: ["One", "Two"], grade: grade(4, [true, true]) };
  expect(suggestedRating({ ...explain, marks: [true, true] })).toBe(4);
  expect(suggestedRating({ ...explain, marks: [false, true] })).toBe(2);
  expect(suggestedRating({ ...explain, marks: [false, false] })).toBe(1);
  expect(suggestedRating({ ...explain, marks: [true, true], inHead: true })).toBe(3);
  expect(suggestedRating({ ...explain, marks: [true, true], failed: true, remark: true })).toBeUndefined();
});

// F-new-review-optional-marks. Keep each mark in its original position for evidence,
// but apply the same optional-point rule as the grader when calculating a suggestion.
test("manual marks and offline Review count only required points, even with an optional one in the middle", () => {
  const state = { kind: "prompt" as const, answer: "An apple", expected: "apple", read: null, tried: false,
    grade: null, failed: true, inHead: false, remark: false, cued: 0,
    rubric: ["Names the fruit", "Optionally: mentions the color", "Avoids naming a different fruit"] };
  for (const extra of [true, false, undefined]) {
    expect(suggestedRating({ ...state, marks: [true, extra, true] })).toBe(3);
    expect(suggestedRating({ ...state, marks: [true, extra, true], cued: 1 })).toBe(2);
    expect(suggestedRating({ ...state, marks: [true, extra, false] })).toBe(2);
    expect(suggestedRating({ ...state, marks: [false, extra, false] })).toBe(1);
    expect(suggestedRating({ ...state, marks: [undefined, extra, undefined] })).toBeUndefined();
  }
  expect(suggestedRating({ ...state, rubric: ["Optionally gives an example"], marks: [true] })).toBeUndefined();
  expect(suggestedRating({ ...state, rubric: ["The word optionally is defined"], marks: [false] })).toBe(1);
});

test("correcting an optional point leaves the original grade intact until a required mark changes", () => {
  const state = { kind: "prompt" as const, answer: "apple", expected: "apple", read: null, tried: false,
    grade: grade(4, [true, true]), failed: false, inHead: false, remark: false, cued: 0,
    rubric: ["  Optionally gives its color", "Names the fruit"] };
  expect(suggestedRating({ ...state, marks: [false, true] })).toBe(4);
  expect(suggestedRating({ ...state, marks: [true, false] })).toBe(1);
  expect(suggestedRating({ ...state, grade: grade(1, [false, false]), marks: [false, true] })).toBe(3);
});

test("a failed wording check never suggests a rating (F1106)", async () => {
  const checks = reviewChecks(() => {});
  const wording = { ...fact, expected: "Retention", typed: "Memory retention" };
  let calls = 0;
  const offline = async () => { calls++; throw new Error("ETIMEDOUT"); };
  const final = await checks.fact(wording, offline);
  expect(calls).toBe(1);
  expect(final?.retry).toBe(false);
  expect(suggestedRating({
    kind: "card", answer: wording.typed, expected: wording.expected, rubric: [], tried: false, read: final!.read,
    grade: null, cued: 0, marks: null, inHead: false, failed: false, remark: false,
  })).toBeUndefined();
});

// F2322
test("compact formulas keep their operator and get the same retry as spaced formulas", async () => {
  for (const [expected, typed] of [["m/a", "m*a"], ["m/a", "m a"], ["x+y", "x y"], ["x +y", "x/y"], ["x+y.", "x y"]] as const) {
    const checks = reviewChecks(() => {});
    expect(await checks.fact({ ...fact, expected, typed })).toMatchObject({ retry: true, asked: false });
  }
});

test("slash abbreviations can still be answered in words", async () => {
  for (const [expected, typed] of [["N/A", "not applicable"], ["I/O", "input and output"], ["n/a", "not available"]] as const) {
    const checks = reviewChecks(() => {});
    expect(await checks.fact({ ...fact, typed, expected }, async () => grade(3))).toMatchObject({ retry: false, asked: true });
  }
});
