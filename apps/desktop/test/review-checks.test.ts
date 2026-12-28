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

test("a second try's new words never keep the first try's reading, and the same words do", async () => {
  const checks = reviewChecks(() => {});
  expect(await checks.fact(fact, async () => grade(1))).toMatchObject({ fresh: true, retry: true, read: { rating: 1 } });
  // Right as code sees it, so the grader isn't asked: the miss it gave the first words is not this answer's.
  expect(await checks.fact({ ...fact, typed: "A label", tried: true })).toMatchObject({ fresh: true, read: null });
  expect(await checks.fact({ ...fact, tried: true })).toMatchObject({ fresh: false });
  expect(await checks.fact({ ...fact, typed: "", tried: true, show: true })).toMatchObject({ fresh: false });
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
  expect(await checks.fact(typo)).toMatchObject({ retry: false, read: null, fresh: true });
  expect(checks.firstTry).toBe("");
  expect(await checks.fact(typo, async () => null)).toMatchObject({ retry: false, read: null });
  expect(await checks.fact(typo, async () => grade(3))).toMatchObject({ retry: false, read: { rating: 3 } });
  expect(await checks.fact({ ...fact, typed: "m/a", expected: "m*a" })).toMatchObject({ retry: true, fresh: true });
});

test("a sentence with code in it is read by the grader; code alone must match as written", async () => {
  const checks = reviewChecks(() => {});
  const tuple = { ...fact, typed: "('North')", expected: "`('North',)` or just `'North',`: the comma after the value makes it a tuple, and parentheses alone would not." };
  expect(await checks.fact(tuple, async () => grade(1))).toMatchObject({ retry: false, read: { rating: 1 } });
  expect(await checks.fact({ ...fact, typed: "zip(table)", expected: "`list(zip(*table))`" }, async () => grade(3))).toMatchObject({ read: null });
  expect(await checks.fact({ ...fact, typed: "sum(items)", expected: "for name, price in items: total = total + price" }, async () => grade(3))).toMatchObject({ read: null });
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

// F-new-show-answer-waits
test("Show answer never waits for the grader: not on new words, and not while the last check is out", async () => {
  const states: boolean[] = [];
  const checks = reviewChecks((v) => states.push(v));
  await checks.fact(fact, async () => grade(1));
  const out = waiting();
  let asked = 0;
  const reading = checks.fact({ ...fact, typed: "other words", tried: true }, () => (asked++, out.check()));
  const shown = checks.fact({ ...fact, typed: "other words", tried: true, show: true }, () => (asked++, out.check()));
  expect(await Promise.race([shown, Bun.sleep(50)])).toEqual({ retry: false, read: null, fresh: true });
  expect(states.at(-1)).toBe(false);
  out.reply(grade(4));
  expect(await reading).toBeUndefined();
  expect(asked).toBe(1);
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
  // Nor is such a grade added to a rating given before it came (F2306).
  expect([checks.fits(grade(4, [true]), 2), checks.fits(grade(4, [true, false]), 2)]).toEqual([false, true]);
  const pending = waiting();
  const earlier = checks.explain(2, pending.check);
  checks.reset();
  pending.reply(grade(1));
  expect(await earlier).toBeUndefined();
});

test("a check that failed says why, without a next step of its own (F2890)", async () => {
  const checks = reviewChecks(() => {});
  const said = async (e: Error) => (await checks.explain(3, async () => { throw e; }))?.error;
  expect(await said(new Error("claude returned invalid grade output twice: evidence needs exactly 3 entries"))).toBe("Couldn’t check this one. Got an unexpected reply.");
  expect(await said(new TypeError("null"))).toBe("Couldn’t check this one. Got an unexpected reply.");
  expect(await said(new Error("ETIMEDOUT"))).toBe("Couldn’t check this one. That took too long and was stopped.");
});

test("the suggestion follows his marks and hints, never records a rating", () => {
  const base = { kind: "card" as const, answer: "wrong", expected: "right", tried: false, read: null, inHead: false, failed: false, remark: false, marks: null, grade: null, cued: 0 };
  expect(suggestedRating(base)).toBeUndefined();
  expect(suggestedRating({ ...base, answer: "" })).toBe(1);
  expect(suggestedRating({ ...base, read: grade(4) })).toBe(3);
  expect(suggestedRating({ ...base, read: grade(4), tried: true })).toBe(2);
  expect(suggestedRating({ ...base, answer: "right", cued: 2 })).toBe(2);
  const explain = { ...base, kind: "prompt" as const, grade: grade(4, [true, true]) };
  expect(suggestedRating({ ...explain, marks: [true, true] })).toBe(4);
  expect(suggestedRating({ ...explain, marks: [false, true] })).toBe(2);
  expect(suggestedRating({ ...explain, marks: [false, false] })).toBe(1);
  expect(suggestedRating({ ...explain, marks: [true, true], inHead: true })).toBe(3);
  expect(suggestedRating({ ...explain, marks: [true, true], failed: true, remark: true })).toBeUndefined();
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
    kind: "card", answer: wording.typed, expected: wording.expected, tried: false, read: final!.read,
    grade: null, cued: 0, marks: null, inHead: false, failed: false, remark: false,
  })).toBeUndefined();
});

// F2322
test("compact formulas keep their operator and get the same retry as spaced formulas", async () => {
  for (const [expected, typed] of [["m/a", "m*a"], ["m/a", "m a"], ["x+y", "x y"], ["x +y", "x/y"], ["x+y.", "x y"]] as const) {
    const checks = reviewChecks(() => {});
    expect(await checks.fact({ ...fact, expected, typed })).toMatchObject({ retry: true, fresh: true });
  }
});

test("slash abbreviations can still be answered in words", async () => {
  for (const [expected, typed] of [["N/A", "not applicable"], ["I/O", "input and output"], ["n/a", "not available"]] as const) {
    const checks = reviewChecks(() => {});
    expect(await checks.fact({ ...fact, typed, expected }, async () => grade(3))).toMatchObject({ fresh: true, retry: false, read: { rating: 3 } });
  }
});
