import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { chmodSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { codexUsage } from "../src/ai/adapter.ts";
import { writeNewCard } from "../src/cards.ts";
import { addSnippet } from "../src/ingest/index.ts";
import { appendReview, lineId, readReviews, reviewLogFiles } from "../src/reviews.ts";
import { recordReview } from "../src/study.ts";
import { baseline, type Case, feedbackFlags, kappa, loadCases, loadSets, OUTSIDE, resultPath, runVendor, score, setId, summarize, table, verdict, wilson } from "../eval/grade.ts";
import { allCases, inDev, METHODS, report, setOf, tierOf } from "../eval/race.ts";
import { disagreements } from "../eval/mine.ts";
import { tempLibrary } from "./helpers.ts";

// A fake `claude` that rates each answer by a word in it, and reports usage the way `claude -p` does.
let binDir = "";
const savedPath = process.env.PATH;
beforeEach(() => {
  binDir = mkdtempSync(join(tmpdir(), "ore-fakebin-"));
  process.env.PATH = `${binDir}:${savedPath}`;
  writeFileSync(join(binDir, "claude"), `#!/usr/bin/env bun
const msg = process.argv[process.argv.indexOf("-p") + 1];
const input = JSON.parse(msg.slice(msg.indexOf("{")));
if (input.answer === "boom") { console.log(JSON.stringify({ is_error: true, result: "Not logged in" })); process.exit(0); }
const rating = /Canberra|spread|Sydney/.test(input.answer) ? 3 : 1;
console.log(JSON.stringify({ is_error: false, structured_output: { rating, gaps: [], feedback: "ok", covered: input.rubric.map(() => true), evidence: input.rubric.map(() => "") },
  total_cost_usd: 0.002, usage: { input_tokens: 100, cache_read_input_tokens: 50, output_tokens: 20 }, modelUsage: { "claude-fake-1": { outputTokens: 20 } } }));
`);
  chmodSync(join(binDir, "claude"), 0o755);
});
afterEach(() => { process.env.PATH = savedPath; });

function fakeGrade(grade: unknown) {
  writeFileSync(join(binDir, "claude"), `#!/usr/bin/env bun
console.log(JSON.stringify({ is_error: false, structured_output: ${JSON.stringify(grade)} }));
`);
}

describe("grading eval", () => {
  test("the golden set is at least 20 labeled cards with reasons: about half right, every level, unique ids", () => {
    const cases = loadCases(); // it may grow with eval:mine
    expect(cases.length).toBeGreaterThanOrEqual(20);
    const right = cases.filter((c) => c.label === "right").length / cases.length;
    expect(right).toBeGreaterThanOrEqual(0.4);
    expect(right).toBeLessThanOrEqual(0.6);
    for (const lvl of ["easy", "partial", "tricky"]) expect(cases.filter((c) => c.level === lvl).length).toBeGreaterThanOrEqual(4);
    for (const lvl of ["partial", "tricky"]) { // the hard levels test both ways of failing
      expect(cases.some((c) => c.level === lvl && c.label === "right")).toBe(true);
      expect(cases.some((c) => c.level === lvl && c.label === "wrong")).toBe(true);
    }
    expect(setId(cases)).toMatch(/^[0-9a-f]{8}$/);
    // String matching alone gets little more than "always wrong" would: the set needs a real grader.
    expect(baseline(cases).correct / cases.length).toBeLessThanOrEqual(0.6);
    for (const c of cases) if (c.kind === "prompt") expect(c.rubric.length).toBeGreaterThan(0);
  });

  test("the outside slices load as cases: SAF 60 (20 correct, 20 partial, 20 incorrect), SciEntsBank 83 (20 each, 3 non_domain), ids unique across all sets, every label a reason", () => {
    const [saf, seb] = OUTSIDE.map((p) => loadCases(p)) as [Case[], Case[]];
    const count = (cs: Case[]) => Object.fromEntries([...new Set(cs.map((c) => c.level))].map((l) => [l, cs.filter((c) => c.level === l).length]));
    expect(count(saf)).toEqual({ "saf correct": 20, "saf partial": 20, "saf incorrect": 20 });
    expect(count(seb)).toEqual({ "seb correct": 20, "seb contradictory": 20, "seb incomplete": 20, "seb irrelevant": 20, "seb non_domain": 3 });
    // The datasets' own verdicts map onto Ore's line: only their "correct" is right.
    for (const c of [...saf, ...seb]) expect(c.label).toBe(c.level.endsWith(" correct") ? "right" : "wrong");
    const all = loadSets([join(import.meta.dir, "../eval/grade-cases.json"), ...OUTSIDE]);
    expect(all).toHaveLength(20 + 60 + 83);
    expect(() => loadSets([OUTSIDE[0]!, OUTSIDE[0]!])).toThrow("unique across sets");
  });

  test("the big set loads: 2,469 answers, ids unique, three tiers, a screening split of 3 in 10 that never moves, every forms recipe one label", () => {
    const all = allCases();
    expect(all).toHaveLength(2469);
    const tiers = (cs: Case[]) => Object.fromEntries(["right", "partial", "wrong"].map((t) => [t, cs.filter((c) => tierOf(c) === t).length]));
    expect(tiers(all)).toEqual({ right: 899, partial: 674, wrong: 896 });
    expect([...new Set(all.map(setOf))].sort()).toEqual(["ae", "beetle", "engsaf", "forms", "golden", "mohler", "saf", "safen", "safjob", "saflegal", "seb"]);
    const dev = all.filter((c) => inDev(c.id));
    expect(dev).toHaveLength(749);
    expect(inDev("easy-capital")).toBe(inDev("easy-capital"));
    // Each recipe of the forms set is one kind of right or one kind of wrong, never both.
    const forms = all.filter((c) => setOf(c) === "forms");
    expect(forms).toHaveLength(383);
    for (const level of new Set(forms.map((c) => c.level))) expect(new Set(forms.filter((c) => c.level === level).map((c) => c.label)).size).toBe(1);
    expect(METHODS.map((m) => m.name)).toEqual(expect.arrayContaining(["holistic", "checklist", "verdict"]));
  });

  test("Cohen's kappa: a grader that says wrong to everything on a mostly-wrong set scores 0, perfect agreement 1", () => {
    const mk = (label: "right" | "wrong", got: "right" | "wrong") => ({ label, got });
    expect(kappa([mk("wrong", "wrong"), mk("wrong", "wrong"), mk("wrong", "wrong"), mk("right", "wrong")])).toBe(0); // 75% accuracy, no skill
    expect(kappa([mk("wrong", "wrong"), mk("right", "right")])).toBe(1);
    expect(kappa([mk("wrong", "right"), mk("right", "wrong")])).toBe(-1);
    expect(kappa([])).toBe(0);
    // A missing verdict (an error) is a third answer: never agreement, and not a "wrong" in the chance term either.
    expect(kappa([mk("wrong", "wrong"), mk("right", "right"), { label: "right" }])).toBeCloseTo(0.5);
    expect(kappa([mk("wrong", "wrong"), mk("right", "right"), { label: "wrong" }])).toBeCloseTo(0.5);
  });

  test("repeated runs summarize to mean, spread, flipped verdicts and cases missed in any run", () => {
    const run = (verdicts: Record<string, "right" | "wrong">): Parameters<typeof summarize>[0][number] => {
      const cases = Object.entries(verdicts).map(([id, got]) => ({ id, level: "easy", label: "right" as const, got, correct: got === "right", ms: 1 }));
      return { accuracy: cases.filter((c) => c.correct).length / cases.length, cases } as Parameters<typeof summarize>[0][number];
    };
    const s = summarize([run({ a: "right", b: "right", c: "wrong" }), run({ a: "right", b: "wrong", c: "wrong" })]);
    expect(s.mean).toBeCloseTo(0.5);
    expect(s.sd).toBeCloseTo(0.2357);
    expect(s.flips).toEqual(["b"]);
    expect(s.missed).toEqual(["b", "c"]);
    expect(summarize([run({ a: "right" })]).sd).toBe(0);
  });

  test("Good and Easy count as right, Again and Hard as wrong", () => {
    expect([1, 2, 3, 4].map(verdict)).toEqual(["wrong", "wrong", "right", "right"]);
  });

  // F-new-race-subtotal, F-new-race-vote-cost
  test("a grading race labels missing prices and counts every run contributing to a vote", () => {
    const cases = loadCases().slice(0, 2);
    const prices = [[0.02, undefined], [0.01, 0.02], [0, 0.03]];
    prices.forEach((run, i) => {
      const rows = cases.map((c, j) => JSON.stringify({ id: c.id, got: c.label, ms: 1, cost: run[j] }));
      writeFileSync(join(binDir, `mock.run${i + 1}.jsonl`), rows.join("\n"));
    });
    const print = spyOn(console, "log").mockImplementation(() => {});
    try {
      const rows = report(cases, {}, binDir);
      expect(rows[1]).toMatchObject({ acc: 1, cost: 0.02, cost_coverage: { priced: 1, total: 2 } });
      expect(rows.slice(2).map((s) => s.name)).toEqual(["mock, vote of 3", "mock, all 3 agree"]);
      for (const row of rows.slice(2)) expect(row).toMatchObject({ acc: 1, cost: 0.08, cost_coverage: { priced: 5, total: 6 } });
      expect(print.mock.calls[0]![0]).toContain("$0.080 subtotal (5/6 priced)");
    } finally {
      print.mockRestore();
    }
  });

  // F-new-grade-eval-subtotal
  test("a grading run marks partial cost coverage, preserving zero prices and token-only reports", () => {
    const answer = { id: "a", level: "easy", label: "right" as const, got: "right" as const, correct: true, ms: 1 };
    const tokens = { input_tokens: 12, output_tokens: 4 };
    const priced = { ...answer, usage: { ...tokens, cost_usd: 0.001 } };
    const unpriced = { ...answer, id: "b", usage: tokens };
    const run = score("claude", "fake", "test", [priced, unpriced], 0);
    expect(table([run])).toContain("$0.001 subtotal (1/2 priced)");
    expect(JSON.parse(JSON.stringify(run)).cost_coverage).toEqual({ priced: 1, total: 2 });
    expect(run.input_tokens + run.output_tokens).toBe(32);
    const free = { ...unpriced, usage: { ...tokens, cost_usd: 0 } };
    const complete = table([score("claude", "fake", "test", [priced, free], 0)]);
    expect(complete).toContain("$0.001");
    expect(complete).not.toContain("subtotal");
    expect(table([score("claude", "fake", "test", [free], 0)])).toContain("$0.000");
    expect(table([score("codex", "fake", "test", [unpriced], 0)])).toContain("16 tokens");
  });

  test("runs the real grader on each card and scores it, with cost, tokens and time; a failed run is a miss", async () => {
    const mk = (id: string, answer: string, label: Case["label"]): Case => ({ id, level: "easy", kind: "card", question: "Capital of Australia?", model_answer: "Canberra.", rubric: [], answer, label, why: "test" });
    const cases = [mk("easy-capital", "Canberra", "right"), mk("easy-capital-wrong", "Sydney", "wrong"), mk("easy-blank", "no idea", "wrong"), mk("easy-spacing", "Canberra, I think", "right"), mk("fails", "boom", "right")];
    const r = await runVendor("claude", cases);
    expect(r.model).toBe("claude-fake-1");
    expect(r.prompt_version).toBe("grade@5");
    expect(r.cases.map((c) => [c.id, c.got, c.correct])).toEqual([
      ["easy-capital", "right", true], ["easy-capital-wrong", "right", false], ["easy-blank", "wrong", true], ["easy-spacing", "right", true], ["fails", undefined, false],
    ]);
    expect(r.cases[4]!.error).toContain("Not logged in");
    expect(r.cases[0]!.feedback).toBe("ok"); // kept for reading the misses
    expect([r.correct, r.total, r.accuracy, r.errors]).toEqual([3, 5, 0.6, 1]);
    // Sydney graded right is a false pass; the failed run is an error, not a false fail.
    expect([r.false_pass, r.false_fail]).toEqual([1, 0]);
    expect(r.by_level).toEqual({ easy: "3/5" });
    expect(r.cost_usd).toBeCloseTo(0.008);
    expect(table([r])).toContain("$0.008 subtotal (4/5 priced)");
    expect([r.input_tokens, r.output_tokens]).toEqual([600, 80]);
    expect(process.env.ORE_AI).toBeUndefined(); // the vendor pick doesn't leak out of the run
    expect(table([r])).toContain("60% (3/5)");
    expect(table([r])).toContain("23–88%");
    expect(r.kappa).toBe(0.286); // 60% accuracy on a 60%-right set with one false pass and one error: only fair beyond chance
    expect(table([r])).toContain("0.29");
  });

  // F-new-grade-eval-lost-marks, F2310. A correct rating can conceal conflicting advice.
  test("a matching grade keeps all three marks and surfaces advice to add an already covered point", async () => {
    const exercise: Case = {
      id: "diagnosis", level: "tricky", kind: "prompt",
      question: "What does a diagnosis do, and how certain is it?",
      model_answer: "It links a symptom to a possible cause. It is a judgment.",
      rubric: ["Identifies the symptom", "Proposes a cause", "Makes a judgment"],
      answer: "It connects a symptom to a possible cause. It is a judgment.",
      label: "right", why: "All three ideas are present.",
    };
    const grade = {
      rating: 3, gaps: [], feedback: "To make it complete, add that a diagnosis is a judgment.",
      covered: [true, true, true], evidence: ["symptom", "possible cause", "judgment"],
    };
    fakeGrade(grade);
    const run = await runVendor("claude", [exercise]);
    expect([run.correct, run.accuracy, run.false_fail]).toEqual([1, 1, 0]);
    expect(JSON.parse(JSON.stringify(run.cases[0]))).toEqual(expect.objectContaining({
      correct: true, feedback: grade.feedback, grade, review_flags: ["all points marked, feedback asks for more"],
    }));
  });

  test("a rubric that demands an unasked example keeps the missed point and numbered advice separate", async () => {
    const exercise: Case = {
      id: "extra-example", level: "tricky", kind: "prompt", question: "What is a J-cut?",
      model_answer: "The next shot’s audio starts before its picture.",
      rubric: ["Identifies the timing", "Gives the rain example"],
      answer: "We hear the next shot before we see it.", label: "right", why: "The question asks for a definition only.",
    };
    const grade = {
      rating: 2, gaps: ["No rain example."], feedback: "To get a 4, describe the rain.",
      covered: [true, false], evidence: [exercise.answer, ""],
    };
    fakeGrade(grade);
    const run = await runVendor("claude", [exercise]);
    expect([run.correct, run.false_fail, run.errors]).toEqual([0, 1, 0]);
    expect(run.cases[0]).toMatchObject({
      feedback: "No rain example. To get a 4, describe the rain.", grade, review_flags: ["numbered rating advice"],
    });
  });

  test("review flags leave quantities, partial answers and exercises without key points alone", () => {
    const grade = { rating: 3, gaps: [], covered: [true], evidence: ["first"], feedback: "To make it complete, add a second step." };
    expect(feedbackFlags({ ...grade, covered: [false] })).toEqual([]);
    expect(feedbackFlags({ ...grade, covered: [], evidence: [] })).toEqual([]);
    expect(feedbackFlags({ ...grade, gaps: ["A step is missing."], feedback: "First." })).toEqual(["all points marked, gaps listed"]);
    for (const feedback of [
      "To get a 4 mm gap, use shims.", "To get a 4:1 ratio, add water.", "To get a 4-digit number, start at 1000.",
      "To get a 4.5, add half.", "To get a 4,5 litre mixture…", "To get a 40, multiply by ten.", "A total of 4/5 is water.",
    ]) expect({ feedback, flags: feedbackFlags({ ...grade, feedback }) }).toEqual({ feedback, flags: [] });
    expect(feedbackFlags({ ...grade, feedback: "To get a 4…" })).toEqual(["numbered rating advice"]);
  });

  test("loadCases refuses duplicate ids; the baseline never passes an empty model answer", () => {
    const dir = mkdtempSync(join(tmpdir(), "ore-eval-cases-"));
    const c = loadCases()[0]!;
    writeFileSync(join(dir, "c.json"), JSON.stringify({ cases: [c, c] }));
    expect(() => loadCases(join(dir, "c.json"))).toThrow("unique");
    expect(baseline([{ ...c, model_answer: "→", answer: "no idea", label: "wrong" }]).correct).toBe(1);
  });

  test("accuracy carries its 95% Wilson interval: 20/20 is only known to be at least 84%", () => {
    expect(wilson(20, 20).map((x) => Math.round(x * 100))).toEqual([84, 100]);
    expect(wilson(18, 20).map((x) => Math.round(x * 100))).toEqual([70, 97]);
    expect(wilson(0, 0)).toEqual([0, 1]);
  });

  test("eval:mine turns real reviews where Tyler overrode the grader across the line into labeled candidates", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Retrieval practice strengthens memory." });
    const card = writeNewCard(lib, { kind: "prompt", item: item.meta.id, skills: ["learning"], topics: [], content_type: "concept", question: "Why does testing help?", answer: "Retrieval strengthens memory.", rubric: ["Retrieval strengthens memory"] });
    const at = (d: number) => new Date(Date.parse("2026-11-01T12:00:00Z") + d * 864e5);
    await recordReview(lib, card.meta.id, { rating: 3, ai_rating: 2, confidence: 2, answer: "pulling it out makes it stick", now: at(1) }); // disagree: he passed it
    await recordReview(lib, card.meta.id, { rating: 4, ai_rating: 3, confidence: 3, answer: "it strengthens memory", now: at(5) }); // same side
    await recordReview(lib, card.meta.id, { rating: 1, ai_rating: 4, confidence: 1, now: at(9) }); // no typed answer
    const found = disagreements(lib);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ kind: "prompt", question: "Why does testing help?", rubric: ["Retrieval strengthens memory"], answer: "pulling it out makes it stick", label: "right", level: "tricky" });
    expect(found[0]!.why).toContain("the grader proposed 2, Tyler recorded 3");
    expect(found[0]!.id).toMatch(/^real-[0-9a-z]{6}-20261102\d{6}$/); // to the second: two on one day differ
    const valid = readReviews(lib)[0]!;
    const old = [{ ...valid, answer: 42 }, { ...valid, ai_rating: null }, { ...valid, ai_rating: "2" }];
    writeFileSync(reviewLogFiles(lib)[0]!, [valid, ...old].map((r) => JSON.stringify(r)).join("\n") + "\n");
    expect(readReviews(lib)).toHaveLength(4);
    expect(disagreements(lib)).toEqual(found);
  });

  // F-new-mine-review-ids
  for (const simultaneous of [false, true]) test(`eval:mine keeps both disagreements in one ${simultaneous ? "millisecond" : "second"} through replay`, async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Paris is the capital of France." });
    const { meta } = writeNewCard(lib, { kind: "card", item: item.meta.id, skills: [], topics: [], content_type: "fact", question: "Capital of France?", answer: "Paris", rubric: [] });
    const input = { rating: 1 as const, ai_rating: 3, ai: { vendor: "mock", model: "reader", prompt_version: "7" }, now: new Date("2026-11-02T12:00:00Z") };
    await recordReview(lib, meta.id, { ...input, answer: "London" });
    const original = disagreements(lib)[0]!.id;
    if (simultaneous) appendReview(lib, { ...readReviews(lib)[0]!, answer: "Berlin" }); // Another device at the same instant.
    else await recordReview(lib, meta.id, { ...input, answer: "Berlin" }); // The same device advances a millisecond.
    const reviews = readReviews(lib);
    const found = disagreements(lib);
    expect(found).toHaveLength(2);
    const path = join(binDir, "mined.json");
    writeFileSync(path, JSON.stringify({ cases: found }));
    expect(loadCases(path)).toEqual(found);
    expect(found[0]!.id).toBe(original);
    if (!simultaneous) expect(found[0]!.answer).toBe("London");
    for (const r of reviews) {
      const candidate = found.find((c) => c.answer === r.answer)!;
      expect(candidate.why).toContain(meta.id);
      expect(candidate.why).toContain(r.ts);
      expect(candidate.why).toContain(lineId(r));
    }
    // A synced copy can repeat a row or list the two devices in the other order.
    writeFileSync(reviewLogFiles(lib)[0]!, [reviews[1], reviews[0], reviews[1]].map((r) => JSON.stringify(r)).join("\n") + "\n");
    expect(disagreements(lib)).toEqual(found);
  });

  test("codex usage is summed from its turn.completed events", () => {
    const out = ['{"type":"thread.started","thread_id":"t"}', '{"type":"turn.completed","usage":{"input_tokens":900,"cached_input_tokens":800,"output_tokens":40}}', "not json"].join("\n");
    expect(codexUsage(out)).toEqual({ input_tokens: 900, output_tokens: 40 });
  });

  test("results go in a dated file, numbered when the day already has one", () => {
    const dir = mkdtempSync(join(tmpdir(), "ore-eval-out-"));
    const day = new Date("2026-11-07T12:00:00Z");
    expect(resultPath(dir, day)).toBe(join(dir, "grade-2026-11-07.json"));
    writeFileSync(join(dir, "grade-2026-11-07.json"), "{}");
    expect(resultPath(dir, day)).toBe(join(dir, "grade-2026-11-07-2.json"));
  });
});
