import { afterAll, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { byCheck, codeFailures, judgeFailures, loadQuestionCases, questionCosts, readAndFinish, addSource, sourcePath, type Question } from "../eval/questions.ts";
import { costText, reportedCost } from "../eval/grade.ts";
import { readAnnotations } from "../src/annotations.ts";
import { findItem } from "../src/items.ts";
import { initLibrary } from "../src/init.ts";
import { fakeExecutable } from "./fake-executable.ts";

const roots: string[] = [];
afterAll(() => roots.forEach((r) => rmSync(r, { recursive: true, force: true })));

const q = (over: Partial<Question>): Question => ({ n: 1, kind: "prompt", question: "In bread baking, why does dough rise?", answer: "Gluten traps the gas.", rubric: ["Gluten traps gas"], ...over });

const vendor = fakeExecutable(`#!${process.execPath}
    const codex = process.argv.includes("exec");
    const arg = codex ? process.argv.at(-1).split("</instructions>").at(-1) : process.argv[process.argv.indexOf("-p") + 1];
    const input = JSON.parse(arg.slice(arg.indexOf("{")).split("\\n\\nFiles to read:")[0]);
    const retry = arg.includes("Your previous output was invalid");
    const judge = !!input.source;
    const add = !judge && !input.highlights.length;
    const mode = process.env.PRICES;
    const bad = mode === "retry" && !retry && (add || judge);
    const is_error = (mode === "writer-error" && !add && !judge) || (mode === "judge-error" && judge);
    if (mode === "malformed" || (mode === "judge-error" && judge && !retry)) { console.log("malformed"); process.exit(0); }
    let total_cost_usd = add ? 0.002 : undefined;
    if (mode === "free") total_cost_usd = 0;
    if (is_error || (bad && judge)) total_cost_usd = 0.003;
    if (mode === "retry" && !judge) total_cost_usd = add ? (retry ? 0 : undefined) : 0.002;
    const draft = { from_notes: false, rubric: ["Space reviews.", "Try from memory."], topics: [], kind: "prompt",
      content_type: "procedure", answer: "Try from memory, then space reviews." };
    const structured_output = bad || is_error ? {} : judge ? { prequestions: [], cards: [] } : {
      prequestions: ["How should someone review?", "Why does practice help?"], skills: [],
      suggested_skill: { name: "Learning", hook: "" }, topics: [{ slug: "study", name: "Study", summary: "" }],
      drafts: [
        ...input.highlights.filter(h => h.intent === "key_point").map(h => ({ ...draft, annotation: h.annotation, prequestion: null, question: "What should you do before rereading?" })),
        ...input.prequestions_to_draft.map(({ n, q }) => ({ ...draft, annotation: null, prequestion: n, question: q })),
      ],
    };
    if (codex) {
      await Bun.write(process.argv[process.argv.indexOf("-o") + 1], JSON.stringify(structured_output));
      console.log(JSON.stringify({ type: "turn.completed", usage: { input_tokens: 10, output_tokens: 4 } }));
    } else console.log(JSON.stringify({ structured_output, is_error, total_cost_usd, usage: { input_tokens: 10, cache_read_input_tokens: 2, output_tokens: 4 } }));
  `);
afterAll(vendor.cleanup);

// Run the real writer and judge paths against one invented source, without inheriting
// the machine's PATH. The disposable programs are in place before the child Bun starts.
function prices(mode: "partial" | "retry" | "free" | "writer-error" | "judge-error" | "malformed" | "codex") {
  const root = mkdtempSync(join(tmpdir(), "ore-question-prices-"));
  roots.push(root);
  symlinkSync(Bun.which("git", { PATH: process.env.PATH })!, join(root, "git"));
  for (const bin of ["claude", "codex"]) vendor.link(join(root, bin));
  const probe = `
    import assert from "node:assert/strict";
    import { realpathSync } from "node:fs";
    import { runQuestionEval } from ${JSON.stringify(join(import.meta.dir, "../eval/questions.ts"))};
    for (const bin of ["claude", "codex"]) {
      const command = process.env.HOME + "/" + bin;
      assert.equal(Bun.which(bin), command);
      assert.equal(Bun.which(bin, { PATH: process.env.PATH }), command);
      const expected = realpathSync(command);
      assert.equal(realpathSync(Bun.which(bin)), expected);
      assert.equal(realpathSync(Bun.which(bin, { PATH: process.env.PATH })), expected);
    }
    globalThis.fetch = () => { throw new Error("No network in an isolated question evaluation"); };
    const run = await runQuestionEval(process.env.PRICES === "codex" ? "codex" : "claude", "fake", "fake-judge", ["notes-graveyard"], 1);
    console.log(JSON.stringify(run));
  `;
  const result = Bun.spawnSync([process.execPath, "--no-env-file", "--no-install", "-e", probe], {
    cwd: root, env: { PRICES: mode, PATH: root, HOME: root, TMPDIR: root, ORE_LIBRARY: join(root, "scratch"), ORE_NO_ENRICH: "1",
      CODEX_HOME: join(root, "codex-config"), CLAUDE_CONFIG_DIR: join(root, "claude-config"),
      ORE_SYNC_HOME: join(root, "sync"), ORE_CLOUD_URL: "http://127.0.0.1:9", TZ: "America/Los_Angeles" },
  });
  expect(result.exitCode, result.stderr.toString()).toBe(0);
  return JSON.parse(result.stdout.toString());
}

describe("question-quality eval", () => {
  test("combined sources count their individual invocations, including an empty source", () => {
    const total = reportedCost([reportedCost([0, undefined]), reportedCost([]), reportedCost([0.002]), reportedCost([undefined])]);
    expect(total).toEqual({ cost_usd: 0.002, cost_coverage: { priced: 2, total: 4 } });
    expect(costText(total)).toBe("$0.002 subtotal (2/4 priced)");
  });

  // F-new-question-writer-subtotal and F-new-question-judge-unpriced.
  test("an unpriced second pass and a token-only judge keep separate coverage", () => {
    const run = prices("partial");
    expect(run.errors).toBe(0);
    expect(run.cost_usd).toBe(0.002);
    expect(run.cost_coverage).toEqual({ priced: 1, total: 2 });
    expect(run.cases[0].usage.cost_coverage).toEqual(run.cost_coverage);
    expect(run.judge_cost_usd).toBeUndefined();
    expect(run.judge_cost_coverage).toEqual({ priced: 0, total: 1 });
    expect(run.cases[0].judge_usage.cost_usd).toBeUndefined();
    expect(run.judge_input_tokens + run.judge_output_tokens).toBe(16);
    expect(questionCosts(run)).toEqual(["$0.002 subtotal (1/2 priced)", "16 tokens"]);
  }, 30_000);

  test("writer and judge retries each count, including an explicit zero", () => {
    const run = prices("retry");
    expect(run.errors).toBe(0);
    expect(run.cost_usd).toBe(0.002);
    expect(run.cost_coverage).toEqual({ priced: 2, total: 3 });
    expect(run.input_tokens + run.output_tokens).toBe(48);
    expect(run.judge_cost_usd).toBe(0.003);
    expect(run.judge_cost_coverage).toEqual({ priced: 1, total: 2 });
    expect(run.judge_input_tokens + run.judge_output_tokens).toBe(32);
    expect(questionCosts(run)).toEqual(["$0.002 subtotal (2/3 priced)", "$0.003 subtotal (1/2 priced)"]);
  }, 30_000);

  // F-new-question-free-writer.
  test("zero is a reported price for both roles", () => {
    const run = prices("free");
    expect(run.errors).toBe(0);
    expect(run.cost_usd).toBe(0);
    expect(run.cost_coverage).toEqual({ priced: 2, total: 2 });
    expect(run.judge_cost_usd).toBe(0);
    expect(questionCosts(run)).toEqual(["$0.000", "$0.000"]);
    expect(run.judge_cost_coverage).toEqual({ priced: 1, total: 1 });
  }, 30_000);

  test("an unpriced Codex writer and Claude judge show only the tokens they reported", () => {
    const run = prices("codex");
    expect(run.errors).toBe(0);
    expect(run.cost_usd).toBeUndefined();
    expect(run.cost_coverage).toEqual({ priced: 0, total: 2 });
    expect(questionCosts(run)).toEqual(["28 tokens", "16 tokens"]);
  }, 30_000);

  test("an unreadable writer reply provides neither a price nor a token count", () => {
    const run = prices("malformed");
    expect(run.errors).toBe(1);
    expect(run.cost_coverage).toEqual({ priced: 0, total: 1 });
    expect(questionCosts(run)).toEqual(["?", "—"]);
  }, 30_000);

  // F-new-question-failed-prices.
  test("a failed writer keeps its receipts without inventing a judge call", () => {
    const run = prices("writer-error");
    expect(run.errors).toBe(1);
    expect(run.cost_usd).toBeCloseTo(0.005, 9);
    expect(run.cost_coverage).toEqual({ priced: 2, total: 2 });
    expect(run.judge_cost_coverage).toEqual({ priced: 0, total: 0 });
    expect(questionCosts(run)).toEqual(["$0.005", "—"]);
    expect(run.judge_cost_usd).toBeUndefined();
  }, 30_000);

  test("a malformed judge reply followed by a priced failure still reports both attempts", () => {
    const run = prices("judge-error");
    expect(run.errors).toBe(1);
    expect(run.judge_cost_usd).toBe(0.003);
    expect(run.judge_cost_coverage).toEqual({ priced: 1, total: 2 });
    expect(run.cases[0].judge_usage.cost_coverage).toEqual(run.judge_cost_coverage);
  }, 30_000);

  // F-new-question-judge-path. Both paths are disposable. A regression cannot start an installed CLI.
  test("the question judge resolves the active vendor path just as the writer does", () => {
    const root = mkdtempSync(join(tmpdir(), "ore-judge-path-"));
    roots.push(root);
    const active = join(root, "active");
    mkdirSync(active);
    writeFileSync(join(root, "claude"), "#!/bin/sh\nexit 98\n", { mode: 0o755 });
    const output = JSON.stringify({ structured_output: { prequestions: [], cards: [] }, total_cost_usd: 0.002 });
    writeFileSync(join(active, "claude"), `#!/bin/sh\necho '${output}'\n`, { mode: 0o755 });
    const probe = `
      import assert from "node:assert/strict";
      import { realpathSync } from "node:fs";
      import { judge } from ${JSON.stringify(join(import.meta.dir, "../eval/questions.ts"))};
      const root = process.env.HOME;
      assert.equal(realpathSync(Bun.which("claude")), realpathSync(root + "/claude"));
      process.env.PATH = root + "/active";
      assert.equal(realpathSync(Bun.which("claude", { PATH: process.env.PATH })), realpathSync(root + "/active/claude"));
      const result = await judge(root, root + "/synthetic.md", {}, "fake");
      console.log(result.usage.cost_usd);
    `;
    const run = Bun.spawnSync([process.execPath, "--no-env-file", "--no-install", "-e", probe], {
      cwd: root, env: { PATH: root, HOME: root, ORE_LIBRARY: join(root, "scratch"), ORE_NO_ENRICH: "1" },
    });
    expect(run.exitCode, run.stderr.toString()).toBe(0);
    expect(run.stdout.toString().trim()).toBe("0.002");
  });

  test("cases load with unique ids, and each source exists", () => {
    const cases = loadQuestionCases();
    expect(cases.length).toBeGreaterThanOrEqual(5);
    for (const c of cases) expect(existsSync(sourcePath(c.source))).toBe(true);
  });

  // No AI: every highlight, line and try anchors in its source, so a run never dies on a typo in the set.
  test("every case reads and finishes in a scratch library", async () => {
    for (const c of loadQuestionCases()) {
      const root = mkdtempSync(join(tmpdir(), "ore-qeval-"));
      roots.push(root);
      await initLibrary(root);
      const lib = { root };
      const item = await addSource(lib, c.source);
      const skip = await readAndFinish(lib, item, c);
      const done = findItem(lib, item.meta.id);
      expect(done.meta.status).toBe("done");
      expect(readAnnotations(done).length).toBe(c.highlights.length + (c.points?.length ?? 0));
      expect(skip.size).toBe(c.highlights.filter((h) => h.skip).length);
    }
  });

  test("a prequestion that asks what the source or its author says fails; one about the idea passes", () => {
    expect(codeFailures(q({ kind: "prequestion", question: "Why do highlights feel like learning?" }), "Priya Natarajan")).toEqual([]);
    for (const bad of ["According to the essay, why do highlights fail?", "Why does Natarajan delete old notes?", "What does the author recommend after reading?"])
      expect(codeFailures(q({ kind: "prequestion", question: bad }), "Priya Natarajan")).toEqual(["code:attributed"]);
    expect(codeFailures(q({ kind: "prequestion", question: "Why do Smith notes fail?" }), "J. (Smith)")).toEqual(["code:attributed"]);
  });

  test("a card points at no source, asks for no list, and keeps its answer short; a prompt may explain a set", () => {
    expect(codeFailures(q({}))).toEqual([]);
    expect(codeFailures(q({ question: "Why does the article say dough rises?" }))).toEqual(["code:points_at_source"]);
    expect(codeFailures(q({ kind: "card", question: "Name the three results of the poke test." }))).toEqual(["code:list_all"]);
    expect(codeFailures(q({ question: "In baking, what are the three results of the poke test, and what does each mean?" }))).toEqual([]);
    expect(codeFailures(q({ kind: "card", answer: "x".repeat(201) }))).toEqual(["code:long_card_answer"]);
  });

  test("a question that is the source's own sentence, turned around or with a word hidden, is lifted", () => {
    const source = "Dough rises because yeast gives off gas.\n\nA cooler, longer fermentation tends to favour acetic acid, which tastes sharper.";
    expect(codeFailures(q({ question: "In sourdough, which acid does a slow, cool rise bring out?" }), undefined, source)).toEqual([]);
    expect(codeFailures(q({ question: "Why is it that a cooler, longer fermentation tends to favour acetic acid?" }), undefined, source)).toEqual(["code:lifted"]);
    expect(codeFailures(q({ kind: "card", question: "A cooler, longer fermentation tends to favour ____ acid, which is sharp.", answer: "acetic" }), undefined, source)).toEqual(["code:lifted"]);
    expect(codeFailures(q({ kind: "card", question: "In sourdough, a slow, cool rise brings out ____ acid.", answer: "acetic" }), undefined, source)).toEqual([]);
    // The hidden word goes back as written: "$`" in an answer is not a pattern that copies the words before it.
    expect(codeFailures(q({ kind: "card", question: "In the shell, the last command's exit status ____ is zero on success, by convention.", answer: "$?" }), undefined, "In the shell, the last command's exit status $? is zero on success, by convention.")).toEqual(["code:lifted"]);
    expect(codeFailures(q({ kind: "card", question: "Slow and cool brings out ____.", answer: "$`" }), undefined, "Slow and cool brings out slow and cool brings out acid.")).toEqual([]);
  });

  test("the judge's false checks are the failures, counted most first", () => {
    const failed = judgeFailures({ n: 1, faithful: true, distinct: false, rubric_fits: false, why: "distinct: repeats card 1" });
    expect(failed).toEqual(["distinct", "rubric_fits"]);
    const scored = [{ ...q({}), case: "a", failed, why: "" }, { ...q({}), case: "a", failed: ["distinct"], why: "" }];
    expect(byCheck(scored)).toEqual({ distinct: 2, rubric_fits: 1 });
  });
});
