import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gradeAnswer } from "../src/ai/grade.ts";
import { addHighlight } from "../src/annotations.ts";
import { findCard, writeCardContent, writeNewCard, type NewCard } from "../src/cards.ts";
import { appendJsonl } from "../src/fsutil.ts";
import { addSnippet } from "../src/ingest/index.ts";
import { createItem } from "../src/items.ts";
import { paths, type Library } from "../src/library.ts";
import {
  cardsToRemix, inHeadOk, pickVariant, readVariants, rejectVariant, remixable, remixCard, remixPending, remixStats, remixTypes, reviewVersion, writeVariantContent, sharedRun, variantProblem, type Variant,
} from "../src/remix.ts";
import { readReviews } from "../src/reviews.ts";
import { setReviewSettings } from "../src/skills.ts";
import { recordReview } from "../src/study.ts";
import { withLock } from "../src/lock.ts";
import { tempLibrary } from "./helpers.ts";

let binDir = "";
const savedPath = process.env.PATH;
function fakeClaude(outputs: unknown[]) {
  writeFileSync(join(binDir, "queue.json"), JSON.stringify(outputs));
  writeFileSync(join(binDir, "count"), "0");
  writeFileSync(
    join(binDir, "claude"),
    `#!/usr/bin/env bun
const fs = require("fs");
const dir = ${JSON.stringify(binDir)};
const n = Number(fs.readFileSync(dir + "/count", "utf8"));
fs.writeFileSync(dir + "/count", String(n + 1));
fs.appendFileSync(dir + "/args.jsonl", JSON.stringify(process.argv.slice(2)) + "\\n");
const out = JSON.parse(fs.readFileSync(dir + "/queue.json", "utf8"))[n];
if (n === 0 && fs.existsSync(dir + "/while.js")) require(dir + "/while.js"); // what happens in the library while the first AI call runs
console.log(JSON.stringify({ is_error: false, structured_output: out, modelUsage: { "claude-fake-1": { outputTokens: 10 } } }));
`,
  );
  chmodSync(join(binDir, "claude"), 0o755);
}
beforeEach(() => {
  binDir = mkdtempSync(join(tmpdir(), "ore-fakebin-"));
  process.env.PATH = `${binDir}:${savedPath}`;
  process.env.ORE_AI = "claude";
});
afterEach(() => {
  process.env.PATH = savedPath;
  delete process.env.ORE_AI;
});

const CONCEPT = {
  kind: "prompt",
  content_type: "concept",
  question: "Why do prequestions help you learn from a text, and when do they not help?",
  answer: "They direct attention to what they ask about, so that material is learned better. They do not help with material they do not ask about.",
  rubric: ["Direct attention to what they ask about", "Don't help with material they don't ask about", "Broad questions spread the benefit wider"],
} as const;

async function concept(lib: Library, over: Partial<NewCard> = {}) {
  const { item } = await addSnippet(lib, { text: "Prequestions direct attention." });
  return writeNewCard(lib, { ...CONCEPT, rubric: [...CONCEPT.rubric], item: item.meta.id, skills: ["learning"], topics: [], ...over });
}

let t0 = Date.parse("2026-01-01T09:00:00Z");
const day = () => new Date((t0 += 864e5));
const review = (lib: Library, id: string, rating: 1 | 2 | 3 | 4, variant?: string) => recordReview(lib, id, { rating, confidence: 2, variant, now: day() });
const own = (lib: Library, id: string) => readReviews(lib).filter((r) => r.card === id);

function variant(lib: Library, card: string, type: Variant["type"], setting: string): Variant {
  const v: Variant = {
    id: `V${type.toUpperCase().replace("-", "")}${setting.length}`.padEnd(26, "0").slice(0, 26),
    rev: 1, card, type, setting, question: `In ${setting}, what happens?`, answer: "It helps the asked parts only.",
    rubric: ["Asked parts improve", "Applies it to the case"], maps: [0, 1], status: "ready",
    created: new Date(t0).toISOString(), ai: { vendor: "claude", model: "fake", prompt_version: "variant@1" },
  };
  appendJsonl(paths.variants(lib, card), v);
  return v;
}

const goodWriter = (setting: string, type: Variant["type"] = "new-case") => ({
  type, setting,
  question: `You are ${setting} and open with two broad questions on screen. What will viewers take away better, and what not?`,
  answer: "The parts the two questions point at stick better; the rest does not. Broad questions cover more of the video.",
  points: [{ text: "Says the parts the questions point at stick better", tests: 0 }, { text: "Says the rest of the video gets no boost", tests: 1 }],
});
const pass = { in_scope: true, answerable: true, same_claim: true, gives_away: false, reason: "" };

describe("card remixing (D66)", () => {
  test("facts and fill in the blanks stay as written; concepts, procedures and definitions remix", async () => {
    const lib = await tempLibrary();
    expect(remixTypes(await concept(lib))).toEqual(["new-case", "predict", "diagnose", "choose"]);
    expect(remixTypes(await concept(lib, { content_type: "procedure" }))).toEqual(["new-case"]);
    expect(remixTypes(await concept(lib, { kind: "card", content_type: "definition", rubric: [] }))).toEqual(["name-it"]);
    expect(remixTypes(await concept(lib, { kind: "card", content_type: "fact", rubric: [] }))).toEqual([]);
    expect(remixTypes(await concept(lib, { kind: "card", content_type: "definition", question: "{{c1::Prequestions}} direct attention.", rubric: [] }))).toEqual([]);
    expect(remixTypes(await concept(lib, { kind: "card", content_type: "definition", question: "____ direct attention.", rubric: [] }))).toEqual([]);
  });

  test("starts after two passes on the original, rotates variant, variant, original, and uses each variant twice at most", async () => {
    const lib = await tempLibrary();
    const c = await concept(lib);
    const a = variant(lib, c.meta.id, "new-case", "a YouTube explainer");
    const b = variant(lib, c.meta.id, "predict", "a teacher's chapter");
    const next = () => pickVariant(findCard(lib, c.meta.id), own(lib, c.meta.id), readVariants(lib, c.meta.id));
    await review(lib, c.meta.id, 3); // finishing: the draft goes live
    expect(next()).toBeNull();
    await review(lib, c.meta.id, 3);
    expect(remixable(findCard(lib, c.meta.id), own(lib, c.meta.id))).toBe(true);

    const shown: (string | null)[] = [];
    for (let i = 0; i < 6; i++) {
      const v = next();
      shown.push(v?.id ?? null);
      await review(lib, c.meta.id, 3, v?.id);
    }
    // a, b, original, then the other order so the ask changes from the last one, original; both used twice.
    expect(shown).toEqual([a.id, b.id, null, a.id, b.id, null]);
    expect(next()).toBeNull(); // both used up: the original until new ones are written
    expect(cardsToRemix(lib, [findCard(lib, c.meta.id)])).toEqual([c.meta.id]);
    // One card, one schedule: every version's review updated the same FSRS state.
    const rs = own(lib, c.meta.id);
    expect(rs.map((r) => r.variant ?? null).filter(Boolean)).toHaveLength(4);
    rs.slice(1).forEach((r, i) => expect(r.state_before).toEqual(rs[i]!.state_after));
  });

  test("a miss goes back to the original until two passes again", async () => {
    const lib = await tempLibrary();
    const c = await concept(lib);
    const a = variant(lib, c.meta.id, "new-case", "a YouTube explainer");
    variant(lib, c.meta.id, "predict", "a teacher's chapter");
    const next = () => pickVariant(findCard(lib, c.meta.id), own(lib, c.meta.id), readVariants(lib, c.meta.id));
    await review(lib, c.meta.id, 3);
    await review(lib, c.meta.id, 3);
    expect(next()?.id).toBe(a.id);
    await review(lib, c.meta.id, 1, a.id);
    expect(next()).toBeNull();
    await review(lib, c.meta.id, 3);
    expect(next()).toBeNull();
    await review(lib, c.meta.id, 3);
    expect(next()).not.toBeNull();
  });

  test("B drops a variant, E edits it, and the Remix cards switch turns variants off", async () => {
    const lib = await tempLibrary();
    const c = await concept(lib);
    const a = variant(lib, c.meta.id, "new-case", "a YouTube explainer");
    await review(lib, c.meta.id, 3);
    await review(lib, c.meta.id, 3);
    expect(reviewVersion(lib, findCard(lib, c.meta.id))?.id).toBe(a.id);
    const edited = writeVariantContent(lib, c.meta.id, a.id, { question: "A new question?" });
    expect(readVariants(lib, c.meta.id)[0]).toMatchObject({ rev: 2, question: "A new question?", answer: a.answer });
    // Its key points are reworded in place, one for one, since each tests one of the original's.
    writeVariantContent(lib, c.meta.id, a.id, { rubric: a.rubric.map((p) => `${p}, reworded`) });
    expect(readVariants(lib, c.meta.id)[0]!.rubric).toEqual(a.rubric.map((p) => `${p}, reworded`));
    expect(() => writeVariantContent(lib, c.meta.id, a.id, { rubric: [a.rubric[0]!] })).toThrow(/keeps its 2 key points/);
    await setReviewSettings(lib, { remix: false });
    expect(reviewVersion(lib, findCard(lib, c.meta.id))).toBeNull();
    expect(cardsToRemix(lib, [findCard(lib, c.meta.id)])).toEqual([]);
    await setReviewSettings(lib, { remix: true });
    await rejectVariant(lib, c.meta.id, edited.id);
    expect(readVariants(lib, c.meta.id)[0]).toMatchObject({ status: "rejected", reason: expect.stringContaining("bad version") });
    expect(reviewVersion(lib, findCard(lib, c.meta.id))).toBeNull();
  });

  test("the code check: real point indices, 2 to 4 points, a new setting, and no 5-word run from the original", async () => {
    const lib = await tempLibrary();
    const c = await concept(lib);
    expect(sharedRun("So: they direct attention to what they ask about here?", c)).toBe("they direct attention to what");
    expect(sharedRun("Two broad questions open the video. What sticks?", c)).toBeNull();
    // The source's name carries over (rule 3), so it is never the shared wording: "according to elizabeth loftus's
    // research" and "jason wei et al call" each had a good version refused.
    const loftus = { question: "According to Elizabeth Loftus's research, how would you settle it?", answer: "Look for records." };
    expect(sharedRun("A producer trusts the calmest voice. According to Elizabeth Loftus's research, what is wrong here?", loftus)).toBeNull();
    expect(sharedRun("Your routes grow. What would Jason Wei et al. call this?", { question: "What do Jason Wei et al. call this kind of generalization?", answer: "Length" })).toBeNull();
    expect(sharedRun("According to Elizabeth Loftus, how would you settle it?", loftus)).toBe("how would you settle it");
    // Month rehearsal: any wording of whose idea it is, and words either side of a full stop.
    const said = (question: string, theirs: string) => sharedRun(question, { question: theirs, answer: "" });
    expect(said("Going by Deans for Impact, what would you try?", "Going by Deans for Impact, why ask first?")).toBeNull();
    expect(said("By Dan Gilbert's argument, what will they feel?", "What, by Dan Gilbert's argument, what fades?")).toBeNull();
    expect(said("In Czyż and colleagues' meta-analysis, who gained?", "What did tests in Czyż and colleagues' meta-analysis show?")).toBeNull();
    expect(said("You try something new. How would you check?", "You learn something new. How would you begin?")).toBeNull();
    expect(said("Going by the NHS advice, what would you change first?", "Going by the NHS advice, when is a nap too long?")).toBeNull();
    // A day after "by" is no one's name.
    expect(said("By Friday the team must deliver.", "By Friday the team must deliver what?")).toBe("by friday the team must");
    // The same question in pieces too short to share a run is still the same question.
    expect(said("You nap early. What fades?", "You nap early: what fades?")).toBe("you nap early what fades");
    // Other capitals are the question's own words: a copy of it is still one.
    const war = { question: "In World War Two the allies won by what?", answer: "" };
    expect(sharedRun(war.question, war)).toBe("in world war two the");
    const ok = goodWriter("planning a YouTube explainer");
    expect(variantProblem(c, ok, [])).toBeNull();
    for (const blank of ["", " \n\t", "　"]) for (const v of [{ question: blank }, { answer: blank }, { setting: blank }, { points: [ok.points[0]!, { text: blank, tests: 1 }] }])
      expect(variantProblem(c, { ...ok, ...v }, [])).toContain("blank");
    expect(variantProblem(c, { ...ok, points: [{ text: "x", tests: 0 }, { text: "y", tests: 7 }] }, [])).toContain("index");
    expect(variantProblem(c, { ...ok, points: [{ text: "x", tests: 0 }] }, [])).toContain("2 to 4");
    expect(variantProblem(c, { ...ok, type: "name-it" }, [])).toContain("type");
    expect(variantProblem(c, ok, [{ type: "predict", setting: "Planning a YouTube explainer" }])).toContain("setting");
    expect(variantProblem(c, ok, [], "new-case")).toContain("differ");
    expect(variantProblem(c, { ...ok, question: `${CONCEPT.question} Think of a video.` }, [])).toContain("repeats");
  });

  test("F-new-blank-version: a version written with a blank question is written again, and one saved blank never comes to Review", async () => {
    const lib = await tempLibrary();
    const c = await concept(lib);
    const id = c.meta.id;
    await review(lib, id, 3);
    await review(lib, id, 3);
    const good = goodWriter("a podcast");
    fakeClaude([{ ...good, question: " \t\n " }, good, pass, goodWriter("a newsletter", "predict"), pass]);
    expect((await remixCard(lib, id)).written).toHaveLength(2);
    const [first, second] = readVariants(lib, id);
    expect(first!.question).toBe(good.question);
    // Blank newer copies on disk: the original comes back, not the older wording, and two more are due.
    appendJsonl(paths.variants(lib, id), { ...first!, rev: 2, question: "" });
    appendJsonl(paths.variants(lib, id), { ...second!, rev: 2, rubric: ["A real point", " \t"] });
    expect(reviewVersion(lib, c)).toBeNull();
    expect(cardsToRemix(lib, [c])).toEqual([id]);
    expect(readVariants(lib, id).map((v) => v.rev)).toEqual([2, 2]);
  });

  test("remixCard writes two ahead: a failed code check is retried, a checker no is kept with its reason", async () => {
    const lib = await tempLibrary();
    const item = await createItem(lib, { type: "article", title: "Talks", body: "Your task is *training the pupil to behavior*; nothing less." });
    const mark = addHighlight(item, { exact: "*training the pupil to behavior", intent: "card" });
    const c = await concept(lib, { item: item.meta.id, annotation: mark.id });
    await review(lib, c.meta.id, 3);
    await review(lib, c.meta.id, 3);
    fakeClaude([
      { ...goodWriter("a YouTube explainer"), question: CONCEPT.question }, // shares wording: retried
      goodWriter("a YouTube explainer"),
      pass,
      goodWriter("a creator newsletter", "predict"),
      { ...pass, in_scope: false, reason: "Point 2 needs an idea the card doesn't have." },
      goodWriter("a workshop for teachers", "diagnose"),
      pass,
    ]);
    const r = await remixCard(lib, c.meta.id);
    expect(r).toMatchObject({ written: [{ setting: "a YouTube explainer" }, { setting: "a workshop for teachers" }], rejected: 1, dropped: [] });
    const vs = readVariants(lib, c.meta.id);
    expect(vs.map((v) => v.status)).toEqual(["ready", "rejected", "ready"]);
    expect(vs[1]!.reason).toContain("idea the card doesn't have");
    expect(vs[0]).toMatchObject({ maps: [0, 1], ai: { prompt_version: "variant@4" }, check_ai: { prompt_version: "variant-check@2" } });
    // The writer saw the rejected one and why; the checker saw each point beside the original point it tests.
    const calls = readFileSync(join(binDir, "args.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l) as string[]);
    expect(calls[5]![1]).toContain("idea the card doesn't have");
    expect(calls[2]![1]).toContain(CONCEPT.rubric[0]);
    // The highlight as it reads: cut through italics, it went as "*training the pupil…" (month rehearsal).
    expect(calls[0]![1]).toContain('"training the pupil to behavior"');
    expect(cardsToRemix(lib, [findCard(lib, c.meta.id)])).toEqual([]);
  });

  const ore = (lib: Library, ...args: string[]) =>
    `require("child_process").execFileSync("bun", [${JSON.stringify(join(import.meta.dir, "../../cli/src/ore.ts"))}, ${args.map((a) => JSON.stringify(a)).join(", ")}], { env: { ...process.env, PATH: ${JSON.stringify(`${binDir}:${savedPath}`)}, ORE_AI: "claude", ORE_LIBRARY: ${JSON.stringify(lib.root)}, ORE_NO_ENRICH: "1" } });`;

  test("after he removes a key point or rewrites the exercise, versions made from the old one are no longer shown, and new ones are written (F600)", async () => {
    const lib = await tempLibrary();
    const c = await concept(lib);
    await review(lib, c.meta.id, 3);
    await review(lib, c.meta.id, 3);
    fakeClaude([goodWriter("a YouTube explainer"), pass, goodWriter("a creator newsletter", "predict"), pass]);
    await remixCard(lib, c.meta.id);
    expect(reviewVersion(lib, findCard(lib, c.meta.id))).not.toBeNull();
    // He drops the second key point: each version's second point tested it, and now would test the third.
    await withLock(paths.lock(lib), () => writeCardContent(findCard(lib, c.meta.id), { rubric: [CONCEPT.rubric[0], CONCEPT.rubric[2]] }));
    expect(reviewVersion(lib, findCard(lib, c.meta.id))).toBeNull();
    expect(cardsToRemix(lib, [findCard(lib, c.meta.id)])).toEqual([c.meta.id]);
  });

  test("a version written while he edits the exercise is not saved (F600)", async () => {
    const lib = await tempLibrary();
    const c = await concept(lib);
    await review(lib, c.meta.id, 3);
    await review(lib, c.meta.id, 3);
    fakeClaude([goodWriter("a YouTube explainer"), pass, goodWriter("a creator newsletter", "predict"), pass]);
    writeFileSync(join(binDir, "while.js"), ore(lib, "card", "set", c.meta.id, "--question", "Why do prequestions help with some parts of a text and not others?"));
    await remixCard(lib, c.meta.id);
    expect(findCard(lib, c.meta.id).question).toBe("Why do prequestions help with some parts of a text and not others?");
    expect(readVariants(lib, c.meta.id)).toEqual([]);
    expect(reviewVersion(lib, findCard(lib, c.meta.id))).toBeNull();
  });

  test("two remix runs that overlap never save the same version twice (F601)", async () => {
    const lib = await tempLibrary();
    const c = await concept(lib);
    await review(lib, c.meta.id, 3);
    await review(lib, c.meta.id, 3);
    const same = goodWriter("a YouTube explainer");
    const noPoints = { ...goodWriter("a podcast"), points: [] };
    fakeClaude([
      same, // this run's writer, while the other run below...
      same, pass, noPoints, noPoints, // ...saves the same version, then gives up on a second
      pass, // this run's checker
      goodWriter("a creator newsletter", "predict"), pass,
    ]);
    writeFileSync(join(binDir, "while.js"), ore(lib, "remix", c.meta.id));
    await remixCard(lib, c.meta.id);
    const ready = readVariants(lib, c.meta.id).filter((v) => v.status === "ready");
    expect(ready.map((v) => v.setting)).toEqual(["a YouTube explainer", "a creator newsletter"]);
  });

  test("one run at a time writes the versions due, and takes in what came due meanwhile (month rehearsal, book M57)", async () => {
    const lib = await tempLibrary();
    const c = await concept(lib);
    const later = await concept(lib);
    for (const [id, times] of [[c.meta.id, 2], [later.meta.id, 1]] as const) for (let i = 0; i < times; i++) await review(lib, id, 3);
    const two = [goodWriter("a YouTube explainer"), pass, goodWriter("a creator newsletter", "predict"), pass];
    fakeClaude([...two, ...two]);
    // While its first request waits, he rates the other exercise Good again and another run starts.
    writeFileSync(join(binDir, "while.js"), ore(lib, "review", later.meta.id, "--rating", "3", "--confidence", "3") + "\n" + ore(lib, "remix", "--pending"));
    const out = await remixPending(lib);
    expect(out!.map((r) => [r.card, r.written.length])).toEqual([[c.meta.id, 2], [later.meta.id, 2]]);
    expect(Number(readFileSync(join(binDir, "count"), "utf8"))).toBe(8); // no request asked twice
    expect(await remixPending(lib)).toEqual([]);
  });

  test("a rating's run writes its own exercise and what comes due meanwhile, and leaves the backlog to the session's run", async () => {
    // A version the checker refuses leaves its exercise due, so every rating asked again for all of them.
    const lib = await tempLibrary();
    const [backlog, rated, later] = [await concept(lib), await concept(lib), await concept(lib)].map((c) => c.meta.id) as [string, string, string];
    for (const [id, times] of [[backlog, 2], [rated, 2], [later, 1]] as const) for (let i = 0; i < times; i++) await review(lib, id, 3);
    const two = [goodWriter("a YouTube explainer"), pass, goodWriter("a creator newsletter", "predict"), pass];
    fakeClaude([...two, ...two, ...two]);
    writeFileSync(join(binDir, "while.js"), ore(lib, "review", later, "--rating", "3", "--confidence", "3"));
    expect((await remixPending(lib, [rated]))!.map((r) => r.card)).toEqual([rated, later]);
    expect((await remixPending(lib))!.map((r) => r.card)).toEqual([backlog]);
    // Two learned at once: the second's run finds the first at work, which already counted it as backlog.
    const [one, both] = [await concept(lib), await concept(lib)].map((c) => c.meta.id) as [string, string];
    for (const id of [one, both]) for (let i = 0; i < 2; i++) await review(lib, id, 3);
    fakeClaude([...two, ...two]);
    writeFileSync(join(binDir, "while.js"), ore(lib, "remix", both));
    expect((await remixPending(lib, [one]))!.map((r) => r.card)).toEqual([one, both]);
  });

  test("grading a variant uses its key points; stats compare variant and original pass rates", async () => {
    const lib = await tempLibrary();
    const c = await concept(lib);
    const a = variant(lib, c.meta.id, "new-case", "a YouTube explainer");
    fakeClaude([{ rating: 3, gaps: [], feedback: "Good.", covered: [true, true], evidence: ["", ""] }]);
    expect((await gradeAnswer(lib, c.meta.id, "the asked parts", a.id)).covered).toEqual([true, true]);
    const input = JSON.parse(readFileSync(join(binDir, "args.jsonl"), "utf8").split("\n")[0]!)[1] as string;
    expect(input).toContain(a.question);
    expect(remixStats(lib)).toEqual({ variant: { reviews: 0, pass_rate: null }, original: { reviews: 0, pass_rate: null } });
    await review(lib, c.meta.id, 3);
    await review(lib, c.meta.id, 3);
    await review(lib, c.meta.id, 1, a.id);
    await review(lib, c.meta.id, 3);
    expect(remixStats(lib)).toEqual({ variant: { reviews: 1, pass_rate: 0 }, original: { reviews: 1, pass_rate: 1 } });
  });
});

describe("answering in his head (D68)", () => {
  test("offered on an Explain card passed twice since its last miss, never on facts; logged as in_head", async () => {
    const lib = await tempLibrary();
    const c = await concept(lib);
    const fact = await concept(lib, { kind: "card", content_type: "fact", rubric: [] });
    const ok = () => inHeadOk(lib, findCard(lib, c.meta.id));
    expect(ok()).toBe(false); // new: typed
    await review(lib, c.meta.id, 3);
    await review(lib, c.meta.id, 3);
    expect(ok()).toBe(true);
    await recordReview(lib, c.meta.id, { rating: 1, confidence: 3, in_head: true, now: day() });
    expect(own(lib, c.meta.id).at(-1)).toMatchObject({ in_head: true, rating: 1 });
    expect(ok()).toBe(false); // missed: back to typing until two passes
    await review(lib, fact.meta.id, 3);
    await review(lib, fact.meta.id, 3);
    expect(inHeadOk(lib, findCard(lib, fact.meta.id))).toBe(false);
  });
});

describe("a hint before No idea", () => {
  test("a review answered after a hint records how many hints he took; one without records none", async () => {
    const lib = await tempLibrary();
    const c = await concept(lib);
    await recordReview(lib, c.meta.id, { rating: 2, confidence: 1, answer: "spacing", cued: 2, now: day() });
    expect(own(lib, c.meta.id).at(-1)).toMatchObject({ cued: 2, rating: 2 });
    await recordReview(lib, c.meta.id, { rating: 3, confidence: 2, answer: "spacing", now: day() });
    expect(own(lib, c.meta.id).at(-1)!.cued).toBeUndefined();
    await expect(recordReview(lib, c.meta.id, { rating: 3, confidence: 2, cued: 3, now: day() })).rejects.toThrow("--cued is 1 or 2");
  });
});
