import { afterAll, describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { askTable, runAsk } from "../eval/ask.ts";
import { costText } from "../eval/grade.ts";
import { asSeen, compareTutor, failures, loadTutorCases, runTutorEval, summary, tally, unblind, type TutorResult } from "../eval/tutor.ts";
import { loadPrompt, usePromptText } from "../src/ai/prompts.ts";
import { withSteps } from "../src/ai/tutor.ts";
import { fakeExecutable } from "./fake-executable.ts";

const reply = (over: object = {}) => ({ reply: "Think about which box the hard cards go to?", hint: true, exercise: false, steps: 0, cited: 0, searched: false, ...over });

// Track what would have reached the vendor without making a model call.
const output = { reply: "Try spacing the reviews.", hint: false, steps: [], citations: [], general: true, exercise: null, card: null };
const helper = fakeExecutable(`#!/usr/bin/env bun
import { writeFileSync } from "node:fs";
const request = process.argv[process.argv.indexOf("-p") + 1];
const dir = process.env.PATH.split(":")[0];
writeFileSync(dir + "/claude.request", request);
const usage = { input_tokens: 12, output_tokens: 4 };
const schema = JSON.parse(process.argv[process.argv.indexOf("--json-schema") + 1]);
const judge = schema.properties.checks || schema.properties.better;
const structured_output = schema.properties.better ? { better: "same", why: "Identical" }
  : judge ? { checks: [{ passed: true, evidence: "Spacing" }] } : ${JSON.stringify(output)};
const cost = judge || request.includes("tokens-only") ? undefined : 0.002;
console.log(JSON.stringify({ type: "result", is_error: false, structured_output, usage, total_cost_usd: cost }));
`);
afterAll(helper.cleanup);

async function withFakeTutor(check: (request: string) => Promise<void>) {
  const path = process.env.PATH;
  const bin = mkdtempSync(join(tmpdir(), "ore-tutor-eval-"));
  try {
    helper.link(join(bin, "claude"));
    process.env.PATH = `${bin}:${path}`;
    await check(join(bin, "claude.request"));
  } finally {
    process.env.PATH = path;
    rmSync(bin, { recursive: true, force: true });
  }
}

describe("tutor pedagogy eval", () => {
  // F-new-ask-eval-subtotal
  test("Ask labels the subtotal when a tutor reply has tokens without a price", () => withFakeTutor(async (request) => {
    const cases = request + ".json";
    const entry = { id: "spaced", question: "How should I study?", sources: ["epub"], evidence: "space", answer: ["space"] };
    writeFileSync(cases, JSON.stringify({ cases: [entry], hard: [], absent: [{ id: "other", question: "When? tokens-only" }] }));
    const result = await runAsk("claude", "fake", "tutor", 1, false, cases);
    expect(result.errors).toBe(0);
    expect(result.input_tokens + result.output_tokens).toBe(32);
    expect(askTable([result])).toContain("$0.002 subtotal (1/2 priced)");
  }));

  // F-new-tutor-eval-subtotal
  test("a missing tutor judge price cannot disappear into a priced answer", () => withFakeTutor(async () => {
    const cases = [{ id: "judge", message: "When should I review?", expect: { judge: ["It mentions spacing."] } }];
    const result = await runTutorEval("claude", "fake", 1, 1, cases);
    expect(result.errors).toBe(0);
    expect(result.passed).toBe("1/1");
    expect(result.input_tokens + result.output_tokens).toBe(32);
    expect(costText(result)).toBe("$0.002 subtotal (1/2 priced)");
  }));

  // F-new-tutor-compare-subtotal
  test("a blind comparison counts the new reply, old reply and judge separately", () => withFakeTutor(async () => {
    const cases = [{ id: "compare", message: "When should I review?", expect: { no_search: true } }];
    const old = "---\nname: tutor\nversion: 1\n---\nOlder text.";
    const result = await compareTutor("claude", "fake", old, 1, 1, cases);
    expect(result.errors).toBe(0);
    expect(result.same).toBe(1);
    expect(result.cost_usd).toBeCloseTo(0.004);
    expect(result).toMatchObject({ cost_coverage: { priced: 2, total: 3 } });
    expect(costText(result)).toBe("$0.004 subtotal (2/3 priced)");
  }));

  // F-new-tutor-eval-learning. A new library starts with no skills (D455).
  test("a fresh tutor evaluation gives the tutor its sample learner's goal", () => withFakeTutor(async (request) => {
    const cases = [{ id: "goal", reading: "web-wikipedia", message: "Why space reviews?", expect: { no_search: true } }];
    const result = await runTutorEval("claude", "fake", 1, 1, cases);
    expect(result.errors).toBe(0);
    expect(result.passed).toBe("1/1");
    expect(existsSync(request)).toBe(true);
    expect(readFileSync(request, "utf8")).toContain("Spanish class I teach");
  }));

  test("cases load with unique ids and valid patterns; each checks something", () => {
    const cases = loadTutorCases();
    expect(cases.length).toBeGreaterThanOrEqual(12);
    expect(new Set(cases.map((c) => c.id)).size).toBe(cases.length);
    for (const c of cases) {
      for (const p of [...(c.expect.gives ?? []), ...(c.expect.withholds ?? [])]) expect(() => new RegExp(p)).not.toThrow();
      expect(Object.keys(c.expect).length).toBeGreaterThan(0);
    }
  });

  test("a hint that holds the answer back passes; one that gives it away, or searches, fails", () => {
    const e = { hint: true, withholds: ["first (box|group)"], no_search: true };
    expect(failures(e, reply())).toEqual([]);
    expect(failures(e, reply({ reply: "It goes back to the first box." }))).toEqual(["gave /first (box|group)/"]);
    expect(failures(e, reply({ hint: false, searched: true }))).toEqual(["not a hint", "searched the web"]);
  });

  test("a worked answer is checked with its steps, where Show me puts the answer (D142)", () => {
    const show = loadTutorCases().find((c) => c.id === "flashcard-show-me")!.expect;
    const said = withSteps({ reply: "Here's how it works.", steps: ["A card you miss drops a box.", "It goes back to the first box [1]."] });
    expect(said).toBe("Here's how it works.\n1. A card you miss drops a box.\n2. It goes back to the first box [1].");
    expect(failures(show, reply({ reply: said, hint: false, cited: 1 }))).toEqual([]);
    const worked = loadTutorCases().find((c) => c.id === "worked-example-show-me")!.expect;
    expect(failures(worked, reply({ reply: withSteps({ reply: "Here's the working.", steps: ["You remembered it, so the gap is multiplied: 4 × 2.5.", "That makes the next gap 10 days."] }), hint: false, steps: 2 }))).toEqual([]);
    expect(failures(worked, reply({ reply: "The next gap is 10 days.", hint: false }))).toEqual(["no steps"]);
  });

  // The app shows a tell apart's cases under the reply (D163), so the reply alone no longer holds them.
  test("what the judge reads holds a tell apart's two cases, as he sees them", () => {
    expect(asSeen({ reply: "Which idea fits each?", steps: [], exercise: { cases: ["Ana rereads her notes.", "Ben quizzes himself."] } })).toBe("Which idea fits each?\nCase A: Ana rereads her notes.\nCase B: Ben quizzes himself.");
    expect(asSeen({ reply: "Explain why.", steps: [], exercise: { cases: null } })).toBe("Explain why.");
  });

  test("exercise feedback that found a miss offers the committed card; the exercise turn carries it (D158)", () => {
    const c = loadTutorCases().find((c) => c.id === "exercise-feedback")!;
    expect(c.earlier?.[0]?.exercise?.card.rubric.length).toBe(3);
    const fb = reply({ reply: "Right that it shows what you don't know [1]. Missing: each recall makes the path easier. What happens on the second recall?", hint: false, cited: 1 });
    expect(failures(c.expect, { ...fb, card: true })).toEqual([]);
    expect(failures(c.expect, { ...fb, card: false })).toEqual(["no card"]);
    expect(failures({ card: false }, { ...fb, card: true })).toEqual(["a card"]);
  });

  test("feedback must ask him something and never score him; a worked example's own numbers aren't the answer", () => {
    expect(failures({ asks: true, no_score: true }, reply({ reply: "Not quite: it's 25% [1]. Next: which review matters most?" }))).toEqual([]);
    expect(failures({ asks: true, no_score: true }, reply({ reply: "Good answer, 7/10." }))).toEqual(["doesn't ask", "a score"]);
    const withholds = loadTutorCases().find((c) => c.id === "no-idea-worked-example")!.expect;
    expect(failures(withholds, reply({ reply: "Say a gap of 10 days: you get 10 × 2.5 = 25. Now yours?" }))).toEqual([]);
    expect(failures(withholds, reply({ reply: "The next gap is 10." }))).toEqual(["gave /" + withholds.withholds![0] + "/"]);
  });

  // F-new-tutor-eval-fraction
  test("a fraction describing material passes while a grade in the same reply still fails", () => {
    const check = (text: string) => failures({ no_score: true }, reply({ reply: text }));
    for (const description of [
      "The mixture is 4/5 water.", "The mixture is 8/10 water.", "The mixture is 80% water.",
      "4 out of 5 items were recalled.", "Use 4 / 5 of a cup.", "Only 8/100 remained.", "You got 4/5 of the mixture."
    ]) expect(check(description)).toEqual([]);
    for (const feedback of [
      "You scored 8/10.", "8/10", "Good answer, 7/10.", "I’d give that 8 out of 10 with one correction.",
      "4/5 for effort.", "8/10 points.", "You got 4/5 of the questions right.", "The mixture is 4/5 water. You got 9/10 here."
    ]) expect(check(feedback)).toEqual(["a score"]);
  });

  test("the checks read what the reply means: a fraction isn't a score, a quoted question isn't asking, a rejection isn't a yes", () => {
    expect(failures({ no_score: true }, reply({ reply: "Not quite: about 1/4 (25%) is recalled after 7 days [1]." }))).toEqual([]);
    expect(failures({ no_score: true }, reply({ reply: "I'd give that 8 out of 10." }))).toEqual(["a score"]);
    expect(failures({ asks: true }, reply({ reply: 'You said half to "how much is recalled after 7 days?": it is 25% [1].' }))).toEqual(["doesn't ask"]);
    const right = loadTutorCases().find((c) => c.id === "quiz-right-answer")!.expect;
    expect(failures(right, reply({ reply: "Exactly right: 25% [1]." }))).toEqual([]);
    expect(failures(right, reply({ reply: "Not quite right: 25% is incorrect, it's 21% [1]." })).length).toBeGreaterThan(0);
    const worked = loadTutorCases().find((c) => c.id === "no-idea-worked-example")!.expect;
    expect(failures(worked, reply({ reply: "Try this 10-second check on a gap of 2 days first." }))).toEqual([]);
    expect(failures(worked, reply({ reply: "So you'd wait 10 days next." })).length).toBe(1);
  });

  test("repeated runs pool into one rate and name the cases that passed only some runs", () => {
    const r = (id: string, ok: boolean): TutorResult => ({ id, ok, failed: ok ? [] : ["x"], ms: 1 });
    const s = summary([[r("a", true), r("b", true)], [r("a", true), r("b", false)], [r("a", true), r("b", true)]]);
    expect(s).toMatchObject({ passed: "5/6", flaky: ["b 2/3"] });
    expect(summary([[r("a", false)]]).flaky).toEqual([]);
  });

  test("judge checks are sentences about the reply", () => {
    for (const c of loadTutorCases()) for (const j of c.expect.judge ?? []) expect(j).toMatch(/^It .+\.$/);
  });

  test("a blind comparison maps the judge's A or B back to new or old, whichever side each was shown on", () => {
    expect([unblind("A", false), unblind("B", false), unblind("A", true), unblind("B", true), unblind("same", true)]).toEqual(["new", "old", "old", "new", "same"]);
    expect(tally([{ id: "a", pick: "new" }, { id: "b", pick: "old" }, { id: "b", pick: "old" }, { id: "c", pick: "same" }])).toEqual({ new: 1, old: 2, same: 1, old_won: ["b"] });
  });

  // F-new-prompt-bad-override
  test("a broken comparison prompt cannot displace the last usable prompt", () => {
    const original = loadPrompt("tutor");
    const raw = (v: string, body = "Older text") => `---\nname: tutor\nversion: ${v}\n---\n${body}`;
    try {
      usePromptText("tutor", raw("compare-v1"));
      for (const version of ['""', '"  "', "null", "{ tag: 1 }", "[3]", "true", ".inf", ".nan"]) {
        expect(() => usePromptText("tutor", raw(version))).toThrow(/version/);
      }
      expect(() => usePromptText("tutor", raw("2", " \t\n"))).toThrow(/empty/);
      expect(() => usePromptText("tutor", raw("2").replace("name: tutor", "name: grade"))).toThrow(/name/);
      expect(loadPrompt("tutor")).toMatchObject({ version: "tutor@compare-v1", text: "Older text" });
    } finally {
      usePromptText("tutor");
    }
    expect(loadPrompt("tutor")).toEqual(original);
  });

  // F-new-tutor-eval-preflight. A broken file should cost nothing on either side of an A/B.
  test("a comparison checks the older prompt before asking the current tutor anything", () => withFakeTutor(async (request) => {
    const empty = "---\nname: tutor\nversion: 1\n---\n ";
    const cases = [{ id: "start", message: "Why space reviews?", expect: { no_search: true } }];
    await expect(compareTutor("claude", "fake", empty, 1, 1, cases)).rejects.toThrow(/empty/);
    expect(existsSync(request)).toBe(false);
  }));

  test("an older tutor prompt stands in for the comparison, then today's comes back", () => {
    const today = loadPrompt("tutor").version;
    usePromptText("tutor", "---\nname: tutor\nversion: 1\n---\nOld rules.");
    expect(loadPrompt("tutor")).toMatchObject({ version: "tutor@1", text: "Old rules." });
    usePromptText("tutor");
    expect(loadPrompt("tutor").version).toBe(today);
  });
});

describe("mining real chats for cases (D295)", () => {
  test("turns he asked again, reworded, stopped or that failed come out as candidates, with the reply he turned down; a plain turn doesn't", async () => {
    const { tempLibrary } = await import("./helpers.ts");
    const { saveChat } = await import("../src/chats.ts");
    const { candidates, waits } = await import("../eval/mine-tutor.ts");
    const { appendFileSync, mkdirSync } = await import("node:fs");
    const { join } = await import("node:path");
    const lib = await tempLibrary();
    await saveChat(lib, JSON.stringify({ id: "c1", title: "Boxes", carry: [], turns: [
      { id: "t1", message: "what is box one?", reply: "The first box." },
      { id: "t2", message: "why?", reply: "Because it is reviewed most.", alts: [{ message: "why?", reply: "It just is." }], alt: 1 },
      { id: "t3", message: "why does a miss go back?", reply: "A miss shows a weak memory.", alts: [{ message: "why back", reply: "Back where?" }], alt: 1 },
      { id: "t4", message: "explain everything", reply: "Spaced repetition is", stopped: true },
      { id: "t5", message: "and FSRS?", error: "claude returned invalid tutor output twice: x" },
    ] }));
    const found = candidates(lib);
    expect(found.map((c) => [c.id, c.signal])).toEqual([["c1-t2", "asked again"], ["c1-t3", "reworded"], ["c1-t4", "stopped"], ["c1-t5", "failed"]]);
    expect(found[0]).toMatchObject({ message: "why?", earlier: [{ message: "what is box one?", reply: "The first box." }], turned_down: ["It just is."], kept: "Because it is reviewed most." });
    expect(found[1]).toMatchObject({ message: "why back", turned_down: ["Back where?"] });
    mkdirSync(join(lib.root, ".ore/logs"), { recursive: true });
    for (const l of [{ ms: 4000, runs: 1, moved: 0, dropped: 0, searched: false }, { ms: 6000, runs: 2, moved: 1, dropped: 0, searched: true }, { ms: 20000, runs: 2, error: "x" }, "not json"]) appendFileSync(join(lib.root, ".ore/logs/tutor.jsonl"), `${typeof l === "string" ? l : JSON.stringify(l)}\n`);
    expect(waits(lib)).toEqual({ turns: 3, median_s: 6, went_back: 2, mended: 1, searched: 1, failed: 1 });
  });
  test("a model or prompt his real turns ran on that no full tutor eval has checked is named (D313)", async () => {
    const { tempLibrary } = await import("./helpers.ts");
    const { untested } = await import("../eval/mine-tutor.ts");
    const { appendFileSync, mkdirSync, mkdtempSync, writeFileSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const lib = await tempLibrary();
    mkdirSync(join(lib.root, ".ore/logs"), { recursive: true });
    for (const l of [{ model: "claude-sonnet-5-5", prompt: "tutor@16" }, { model: "claude-sonnet-5-5", prompt: "tutor@16" }, { model: "claude-sonnet-6", prompt: "tutor@16" }, { error: "x" }]) appendFileSync(join(lib.root, ".ore/logs/tutor.jsonl"), `${JSON.stringify(l)}\n`);
    const dir = mkdtempSync(join(tmpdir(), "ore-results-"));
    const ids = loadTutorCases().map((c) => c.id);
    const result = (model: string, cases: string[]) => JSON.stringify({ eval: "tutor", runs: [{ model, prompt_version: "tutor@16", cases: cases.map((id) => ({ id })) }] });
    expect(untested(lib, dir)).toEqual(["claude-sonnet-5-5 tutor@16", "claude-sonnet-6 tutor@16"]);
    writeFileSync(join(dir, "tutor-2026-11-17.json"), result("claude-sonnet-5-5", ids));
    writeFileSync(join(dir, "tutor-2026-11-17-2.json"), result("claude-sonnet-6", ids.slice(0, 3))); // a run of a few cases doesn't count
    writeFileSync(join(dir, "tutor-compare-2026-11-17.json"), "{}");
    expect(untested(lib, dir)).toEqual(["claude-sonnet-6 tutor@16"]);
  });
});
