import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { finish, gradeAnswer, quoteIn, ratingOf } from "../src/ai/grade.ts";
import { writeNewCard } from "../src/cards.ts";
import { addSnippet } from "../src/ingest/index.ts";
import { tempLibrary } from "./helpers.ts";

// D141: the grader quotes the words of his answer that earned each key point, so Review can show them.
describe("quoteIn", () => {
  const answer = "Spacing works because some  forgetting makes\nretrieval “effortful”, which strengthens it.";
  test("finds the quote as he spelled it, across case, curly quotes and spacing", () => {
    expect(quoteIn(answer, "Some forgetting makes retrieval")).toBe("some  forgetting makes\nretrieval");
    expect(quoteIn(answer, 'retrieval "effortful"')).toBe("retrieval “effortful”");
    expect(quoteIn(answer, "…which strengthens it.")).toBe("which strengthens it.");
    // İ lowers to two characters; the words after it still come back as he wrote them.
    expect(quoteIn("İstanbul spacing helps retrieval", "spacing helps retrieval")).toBe("spacing helps retrieval");
  });
  test("words he didn't write find nothing", () => {
    expect(quoteIn(answer, "forgetting makes recall effortful")).toBe("");
    expect(quoteIn(answer, "")).toBe("");
    expect(quoteIn(answer, "…")).toBe("");
  });
});

describe("grading quotes his words per key point", () => {
  let binDir = "";
  const savedPath = process.env.PATH;
  beforeEach(() => {
    binDir = mkdtempSync(join(tmpdir(), "ore-fakebin-"));
    const out = { covered: [true, true, false], evidence: ["SOME FORGETTING", "retrieval is easier", "makes retrieval"], false_claim: "", gaps: ["names effort"], feedback: "Close." };
    writeFileSync(join(binDir, "claude"), `#!/usr/bin/env bun\nrequire("fs").appendFileSync(${JSON.stringify(binDir)} + "/args.jsonl", JSON.stringify(process.argv.slice(2)) + "\\n");\nconsole.log(JSON.stringify({ is_error: false, structured_output: ${JSON.stringify(out)}, modelUsage: { "claude-fake-1": { outputTokens: 10 } } }));\n`);
    chmodSync(join(binDir, "claude"), 0o755);
    process.env.PATH = `${binDir}:${savedPath}`;
    process.env.ORE_AI = "claude";
  });
  afterEach(() => {
    process.env.PATH = savedPath;
    delete process.env.ORE_AI;
  });

  test("keeps a quote only where the point is covered and the words are his", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Spacing works." });
    const c = writeNewCard(lib, { kind: "prompt", item: item.meta.id, skills: [], topics: [], content_type: "concept", question: "Why space?", answer: "Forgetting.", rubric: ["names forgetting", "names retrieval", "names effort"] });
    const g = await gradeAnswer(lib, c.meta.id, "Some forgetting makes retrieval harder.");
    // Covered and his words: kept as he wrote them. Covered but not his words: dropped. Not covered: dropped.
    expect(g.evidence).toEqual(["Some forgetting", "", ""]);
    // A yes it can't back with his words is a no, and code rates the marks: one of three is Hard.
    expect(g.covered).toEqual([true, false, false]);
    expect(g.rating).toBe(2);
    const input = JSON.parse(JSON.parse(readFileSync(join(binDir, "args.jsonl"), "utf8").split("\n")[0]!)[1].replace(/^[^{]*/, "")) as { points: string[] };
    expect(input.points).toEqual(["names forgetting", "names retrieval", "names effort"]);
  });
});

// grade@5: the grader answers yes or no per point; code makes the rating, the same way every time
// (CheckEval; docs/research/brief-answer-grading.md). Never a rating the grader picked.
describe("the rating code makes from the marks", () => {
  const points = ["names forgetting", "names retrieval", "Optionally names Bjork", "Avoids saying cramming works"];
  test("none required is Again, some Hard, all Good, all and Sure Easy; an Optionally point never counts against him", () => {
    expect(ratingOf(points, [false, false, true, true], "")).toBe(1);
    expect(ratingOf(points, [true, false, false, true], "")).toBe(2);
    expect(ratingOf(points, [true, true, false, true], "")).toBe(3);
    expect(ratingOf(points, [true, true, false, true], "", true)).toBe(4);
    // An Avoids point he broke is a required point missed.
    expect(ratingOf(points, [true, true, true, false], "")).toBe(2);
  });
  test("anything false is Again, however much else is right: Hard counts as recalled in FSRS, and a false belief must come back soon", () => {
    expect(ratingOf(points, [true, true, true, true], "spacing works by fatigue", true)).toBe(1);
    expect(ratingOf(points, [true, true, true, true], "  ")).toBe(3);
  });
  test("only Optionally points: each counts", () => {
    expect(ratingOf(["Optionally a", "Optionally b"], [true, false], "")).toBe(2);
  });
  test("without a rubric the one point is the model answer, and the grade carries no marks of its own", () => {
    const shown = { kind: "card", question: "Capital of Australia?", model_answer: "Canberra.", rubric: [] };
    const d = { covered: [true], evidence: ["canberra"], false_claim: "", gaps: [], feedback: "" };
    expect(finish(shown, "Canberra", d)).toMatchObject({ rating: 3, covered: [], evidence: [] });
    // Credit he can't be shown in his own words is no credit: a sure-sounding answer gets nothing for sounding sure.
    expect(finish(shown, "Sydney, I am certain", { ...d, evidence: ["Canberra"] }).rating).toBe(1);
    expect(finish(shown, "   ", d).rating).toBe(1);
  });
  test("an Avoids point needs no quote: avoiding something leaves no words", () => {
    const shown = { kind: "prompt", question: "q", model_answer: "a", rubric: ["names forgetting", "Avoids saying cramming works"] };
    const g = finish(shown, "forgetting helps", { covered: [true, true], evidence: ["forgetting", ""], false_claim: "", gaps: [], feedback: "" });
    expect(g).toMatchObject({ rating: 3, covered: [true, true], evidence: ["forgetting", ""] });
  });
});

describe("code review of grade@5", () => {
  test("a quote with his typos mended still finds his words, so a right answer misspelled keeps its credit; other words still don't", () => {
    const answer = "spaced repitition lets some forgeting happen";
    expect(quoteIn(answer, "some forgetting happen")).toBe("some forgeting happen");
    expect(quoteIn(answer, "spaced repetition")).toBe("spaced repitition");
    expect(quoteIn(answer, "some remembering happen")).toBe("");
    expect(quoteIn("about 40 percent", "about 41 percent")).toBe(""); // never a slip in a number
    const shown = { kind: "card", question: "Why space?", model_answer: "Some forgetting happens.", rubric: [] };
    expect(finish(shown, answer, { covered: [true], evidence: ["some forgetting happen"], false_claim: "", gaps: [], feedback: "" }).rating).toBe(3);
  });
  test("a rubric of only Avoids points asks the model answer too: avoiding a mistake is no answer", () => {
    const shown = { kind: "prompt", question: "q", model_answer: "Retrieval strengthens memory.", rubric: ["Avoids saying rereading works"] };
    const said = finish(shown, "dunno lol", { covered: [false, true], evidence: ["", ""], false_claim: "", gaps: [], feedback: "" });
    expect(said).toMatchObject({ rating: 1, covered: [true], evidence: [""] });
    const knew = finish(shown, "retrieving it strengthens memory", { covered: [true, true], evidence: ["strengthens memory", ""], false_claim: "", gaps: [], feedback: "" });
    expect(knew.rating).toBe(3);
  });
});
