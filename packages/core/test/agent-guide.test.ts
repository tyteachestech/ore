import { expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { commands } from "../../cli/src/commands.ts";
import { pendingPrequestions } from "../src/ai/enrich.ts";
import { addText } from "../src/ingest/index.ts";
import { findItem, updateItemMeta } from "../src/items.ts";
import { tempLibrary } from "./helpers.ts";
import { readDigs } from "../src/digs.ts";
import { skillNotesPath } from "../src/notes.ts";
import { setSkillLook } from "../src/skills.ts";

const root = join(import.meta.dir, "../../..");
const guide = () => readFileSync(join(root, "skills/ore/SKILL.md"), "utf8");

// F-new-ore-recovery-exit. A declined restore returns the comparison as JSON alongside exit 1.
test("the coach shows both drafts before stopping on a changed or blocked restore", () => {
  const rules = guide().split("## Hard rules")[1]!.split("## Mode routing")[0]!;
  const failure = rules.split("\n").find((line) => line.includes("non-zero"))!;
  expect(failure).toContain("restore");
  expect(failure).toMatch(/`changed` or `blocked`/);
  expect(failure).toMatch(/earlier.*current.*stop/i);
  expect(failure).toContain("error line verbatim");
});

test("the Ore skill takes an answer without a confidence and preserves numeric answers", () => {
  const review = guide().split("**Probe turn.**")[1]!.split("**Misses.**")[0]!;
  expect(review).toContain("[--confidence C]");
  expect(review).toMatch(/omit `--confidence`/i);
  expect(review).toMatch(/number.*part of the answer/i);
  expect(review).not.toMatch(/reveal nothing until|confidence 1–3\?/i);
});

// F-new-ore-no-idea. The coach must wait for Tyler's rating even without a grade.
test("the coach has a No idea recipe that records the chosen rating without an answer or AI grade", () => {
  const review = guide().split("**Probe turn.**")[1]!.split("**Misses.**")[0]!;
  const rating = review.split("**Rating reply.**")[1]!;
  const ungraded = rating.split("\n").find((line) => line.startsWith("ore review ") && !line.includes("--answer"));
  expect(ungraded).toBeDefined();
  expect(ungraded).toContain("--rating R");
  expect(ungraded).toContain("--session S [--variant V] [--finishing]");
  expect(ungraded).not.toMatch(/--confidence|--ai-/);
  expect(rating).toMatch(/No idea/i);
  expect(review).not.toContain("`Reply:`");
});

// F-new-race-help-no-method. Without --report or a method the race stops before reading an answer.
test("both setup guides give a runnable offline grading comparison", () => {
  for (const file of ["AGENTS.md", "CONTRIBUTING.md"]) {
    const text = readFileSync(join(root, file), "utf8");
    const example = text.match(/bun run eval:race\b[^`#\n]*/)?.[0]?.trim();
    expect(example, file).toBe("bun run eval:race --report --split test");
  }
});

// F-new-skills-missing-targets. Ore imports a subset of the upstream planning skills (D355).
test("the engineering guides route to skills and tracker instructions available in this checkout", () => {
  const skills = join(root, ".claude/skills");
  const missing = new Set<string>();
  for (const name of ["ask-matt", "implement-spec", "to-spec", "to-tickets", "wayfinder"]) {
    const text = readFileSync(join(skills, name, "SKILL.md"), "utf8");
    for (const [, target] of text.matchAll(/`\/([a-z][a-z-]+)`/g)) {
      // Built-in session controls and the external reviewer used for shipping.
      if (["clear", "compact", "code-review"].includes(target!)) continue;
      if (!existsSync(join(skills, target!, "SKILL.md"))) missing.add(name + " → /" + target);
    }
    for (const [, doc] of text.matchAll(/`(docs\/agents\/[a-z-]+\.md)`/g)) {
      if (!existsSync(join(root, doc!))) missing.add(name + " → " + doc);
    }
  }
  expect([...missing]).toEqual([]);
});

// F-new-learner-skill-flag-wording. The CLI handles --help before parsing options.
test("the shell recipe passes delimiter lines, quotes and shell syntax as literal answer text", () => {
  const dir = mkdtempSync(join(tmpdir(), "ore-guide-"));
  try {
    const marker = join(dir, "executed");
    const answer = `  Tyler's example:\nORE_EOF\nprintf executed > '${marker}'\n$(touch '${marker}') \`touch '${marker}'\` $HOME \\ \"\n\n`;
    const text = guide();
    const recipe = text.match(/  ```bash\n([\s\S]*?)  ```/)![1]!.replace(/^  /gm, "");
    // Apply the guide's single-quote escaping rule; the former heredoc took raw text.
    const command = recipe.replace("<shell-escaped text>", answer.replaceAll("'", "'\\''"))
      .replace("<Tyler's answer, verbatim>", answer).replace("<card>", "fixture");
    const result = spawnSync("/bin/sh", ["-c", `ore() { printf '%s\\0' "$@" > "$CAPTURE"; }\n${command}`], {
      encoding: "utf8", timeout: 5000, env: { ...process.env, CAPTURE: join(dir, "answer") },
    });
    expect(existsSync(marker)).toBe(false);
    expect(result.status).toBe(0);
    const args = readFileSync(join(dir, "answer"), "utf8").split("\0");
    expect(args).toEqual(["grade", "fixture", "--answer=" + answer, "--shown", "T", "--json", ""]);
    expect(text).toContain("replace every single quote (`'`) in the text with `'\\''`");
    expect(text).not.toContain("<<'ORE_EOF'");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("every exercise-edit recipe supplies the replacement author's AI stamp", () => {
  for (const file of ["skills/ore/SKILL.md", "skills/ore/reference/cards.md", "packages/core/src/templates/library-agents.md"]) {
    const text = readFileSync(join(root, file), "utf8");
    const recipes = [...text.matchAll(/`(ore card set <id>[^`]+)`/g)];
    expect(recipes.length).toBeGreaterThan(0);
    for (const [, recipe] of recipes) expect(recipe).toContain("--ai");
    expect(text).toContain("--ai null");
    expect(text).toContain("prompt_version");
    expect(text).toContain("ore ask");
    expect(text).not.toContain("ai: {vendor, model, prompt_version}   # leave as is");
  }
  const spec = readFileSync(join(root, "docs/SPEC.md"), "utf8");
  expect(spec.split("\n").find((line) => line.startsWith("ore card show|"))).toContain("--ai");
});

test("both Dig guide recipes save his words once in the dated skill note and in the Dig record", async () => {
  for (const file of ["skills/ore/SKILL.md", "packages/core/src/templates/library-agents.md"]) {
    const text = readFileSync(join(root, file), "utf8");
    const section = text.split("## Saving a Dig")[1];
    expect(section).toBeDefined();
    const recipe = section!.match(/```bash\n([\s\S]*?)```/)?.[1];
    expect(recipe).toBeDefined();
    expect(recipe).toContain('ore notes --skill <skill> --append="$ANS"');
    expect(recipe).toContain('ore dig <skill> --text="$ANS"');
    expect(commands.dig!.usage).toContain("does not append to the skill note");
    const lib = await tempLibrary();
    try {
      await setSkillLook(lib, "learning", { goal: "Explain how to space retrieval" });
      const words = "- I'd retrieve over several days, then check what I missed.\nKeep $HOME and `examples` literal.";
      const result = spawnSync("/bin/sh", ["-c", 'ore() { "$BUN" "$CLI" "$@"; }\n' + recipe!
        .replaceAll("<skill>", "learning").replaceAll("<YYYY-MM-DD>", "2026-11-28").replace("<shell-escaped text>", words.replaceAll("'", "'\\''"))], {
        encoding: "utf8", timeout: 10000,
        env: { ...process.env, BUN: process.execPath, CLI: join(root, "packages/cli/src/ore.ts"),
          ORE_LIBRARY: lib.root, ORE_NO_ENRICH: "1" },
      });
      expect(result.status).toBe(0);
      const note = readFileSync(skillNotesPath(lib, "learning"), "utf8");
      expect(note).toContain("## Dig, 2026-11-28");
      expect(note.split(words)).toHaveLength(2);
      expect(readDigs(lib, "learning").map((d) => d.text)).toEqual([words]);
      expect(readDigs(lib, "learning")[0]!.done_at).toBeDefined();
    } finally {
      rmSync(lib.root, { recursive: true, force: true });
    }
  }
});

test("the review guide presents card show --review and keeps that variant through grading and rating", () => {
  const review = guide().split("## 1 · Review")[1]!.split("## 2 · Add")[0]!;
  const probe = review.split("**Probe turn.**")[1]!.split("**Answer turn.**")[0]!;
  expect(probe).toContain("ore card show <card> --review --json");
  expect(probe).not.toContain("question` field of that `ore due`");
  expect(probe).toContain("figure_file");
  expect(probe).toContain("figure.box");
  expect(probe).toContain("opaque");
  expect(probe).toContain("do not grade or log");
  const grade = review.split("\n").find((line) => line.startsWith("ore grade "))!;
  const rate = review.split("\n").find((line) => line.startsWith("ore review "))!;
  for (const cmd of [grade, rate]) expect(cmd).toContain('--answer="$ANS"');
  expect(grade).toContain("[--variant V]");
  expect(rate).toContain("[--variant V]");
  expect(review).toContain("same presentation's `answer`");
  expect(review).toContain("omit `--variant` for the original");
});

test("the coach passes the displayed exercise to grading and both rating recipes (F-new-ore-displayed-question)", () => {
  const review = guide().split("**Probe turn.**")[1]!.split("**Misses.**")[0]!;
  const recipes = review.split("\n").filter(line => /^ore (grade|review) /.test(line));
  expect(recipes).toHaveLength(3);
  for (const line of recipes) expect(line).toContain("--shown T");
  expect(review.split("**Answer turn.**")[0]).toContain("`shown`");
  expect(review).toMatch(/changed elsewhere.*stop/i);
  expect(review).toMatch(/card set.*`shown`/i);
});

test("the after-reading guide marks a complete source Done after saving answers, enabling prequestion drafts", async () => {
  const mode = guide().split("## 3 · Prequestions")[1]!.split("## 4 · Fix")[0]!;
  const finish = mode.match(/`ore status <id> done --json`/);
  expect(finish).not.toBeNull();
  expect(mode.indexOf("ore prequestion")).toBeLessThan(mode.indexOf("ore status"));
  expect(mode).toContain("partway");
  const savedLibrary = process.env.ORE_LIBRARY;
  const savedEnrich = process.env.ORE_NO_ENRICH;
  try {
    process.env.ORE_NO_ENRICH = "1";
    for (const status of ["inbox", "reading"] as const) {
      const lib = await tempLibrary();
      process.env.ORE_LIBRARY = lib.root;
      const item = await addText(lib, "# Spacing\n\nRetrieve over several days.");
      await updateItemMeta(lib, item.meta.id, (meta) => ({
        ...meta, status, prequestions: [{ q: "Why retrieve?", before: "No idea", after: "To strengthen recall" }],
      }));
      expect(pendingPrequestions(findItem(lib, item.meta.id), [])).toHaveLength(0);
      const [, command, , state] = finish![0].replaceAll("`", "").split(" ");
      await commands[command!]!.run([item.meta.id, state!], { json: true });
      const finished = findItem(lib, item.meta.id);
      expect(finished.meta.status).toBe("done");
      expect(finished.meta.finished_at).toBeDefined();
      expect(pendingPrequestions(finished, [])).toHaveLength(1);
    }
  } finally {
    if (savedLibrary === undefined) delete process.env.ORE_LIBRARY;
    else process.env.ORE_LIBRARY = savedLibrary;
    if (savedEnrich === undefined) delete process.env.ORE_NO_ENRICH;
    else process.env.ORE_NO_ENRICH = savedEnrich;
  }
});
