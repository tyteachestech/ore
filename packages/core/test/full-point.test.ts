import { afterEach, beforeEach, expect, test } from "bun:test";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { saidAround, fullPoint, wantsFullPoint } from "../src/ai/full-point.ts";
import { addHighlight, findAnnotation, highlightMove, reviseAnnotation } from "../src/annotations.ts";
import { createItem } from "../src/items.ts";
import { tempLibrary } from "./helpers.ts";

// A highlight made by ear (H while it plays) holds the last sentence; a fake `claude` answers with the sentence
// numbers of the whole point, and logs what it was given.
let bin = "";
const savedPath = process.env.PATH, savedAi = process.env.ORE_AI;
const answers = (...out: object[]) => {
  writeFileSync(join(bin, "answers.json"), JSON.stringify(out));
  writeFileSync(join(bin, "claude"), `#!/usr/bin/env bun
const fs = require("fs");
const f = ${JSON.stringify(bin)} + "/answers.json";
const [next, ...rest] = JSON.parse(fs.readFileSync(f, "utf8"));
fs.writeFileSync(f, JSON.stringify(rest));
fs.appendFileSync(${JSON.stringify(bin)} + "/asked.txt", JSON.stringify(process.argv.slice(2)) + fs.readFileSync(0, "utf8") + "\\n");
console.log(JSON.stringify({ type: "result", is_error: !next, structured_output: next, modelUsage: { "claude-fake-1": { outputTokens: 1 } } }));
`);
  chmodSync(join(bin, "claude"), 0o755);
};
const asked = () => { try { return readFileSync(join(bin, "asked.txt"), "utf8").trim().split("\n"); } catch { return []; } };
beforeEach(() => {
  bin = mkdtempSync(join(tmpdir(), "ore-fakebin-"));
  process.env.PATH = `${bin}:${savedPath}`;
  process.env.ORE_AI = "claude";
});
afterEach(() => {
  process.env.PATH = savedPath;
  if (savedAi === undefined) delete process.env.ORE_AI;
  else process.env.ORE_AI = savedAi;
});

const TALK = `## Habits

[00:10] Welcome back. Today we talk about practice.

[00:20] People think rereading works. It feels easy, so they trust it.

[00:31] But easy is the problem. What you recall with effort is what stays. So close the book and say it back.

[00:45] Anyway, how was your summer?

## Sleep

[01:00] Sleep matters too.`;
const SAID = "What you recall with effort is what stays.";

async function heard(body = TALK, exact = SAID) {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "article", title: "On practice", body });
  return { lib, item, a: addHighlight(item, { exact, intent: "keep", heard: true }, lib) };
}

test("the sentences round a mark: in order, without the times, and never past a heading or another highlight", () => {
  const start = TALK.indexOf(SAID), at = (from: number) => saidAround(TALK, start, start + SAID.length, from ? [{ start: from, end: from + 5 }] : []).map((s) => `${s.marked ? "*" : ""}${TALK.slice(s.start, s.end)}`);
  expect(at(0)).toEqual(["Welcome back.", "Today we talk about practice.", "People think rereading works.", "It feels easy, so they trust it.", "But easy is the problem.", `*${SAID}`, "So close the book and say it back.", "Anyway, how was your summer?"]);
  expect(at(TALK.indexOf("It feels easy"))[0]).toBe("But easy is the problem.");
  // Captions with no full stops go by pieces of about 20 words; a list's own marks are no words.
  const run = Array.from({ length: 200 }, (_, i) => `word${i}`).join(" ");
  const pieces = saidAround(run, run.indexOf("word100"), run.indexOf("word105"));
  expect(pieces.length).toBeGreaterThan(5);
  expect(pieces.filter((p) => p.marked)).toHaveLength(1);
  expect(saidAround("- one thing\n- two things", 2, 5).map((s) => s.start)).toEqual([2, 14]);
});

test("a highlight made by ear grows back and forward to the whole point, once, with who chose it; his mark and note stay", async () => {
  const { lib, a } = await heard();
  reviseAnnotation(findAnnotation(lib, a.id).item, a, { marks: ["card"], note: "close the book" });
  answers({ from: 3, to: 7 });
  const got = await fullPoint(lib, a.id);
  expect(got.exact).toBe(TALK.slice(TALK.indexOf("People think"), TALK.indexOf("say it back.") + 12));
  expect(got).toMatchObject({ id: a.id, marks: ["card"], note: "close the book", widened: { vendor: "claude", model: "claude-fake-1", prompt_version: "full-point@1" } });
  expect(asked()[0]).toContain("close the book");
  expect(findAnnotation(lib, a.id).annotation).toEqual(got);
  // Once: it is never asked about again.
  await fullPoint(lib, a.id);
  expect(asked()).toHaveLength(1);
});

test("an answer that misses what he marked is asked for again, and one that fails leaves the highlight to try later", async () => {
  const { lib, a } = await heard();
  answers({ from: 1, to: 2 }, { from: 5, to: 6 });
  expect((await fullPoint(lib, a.id)).exact).toBe(`But easy is the problem. ${SAID}`);
  expect(asked()).toHaveLength(2);

  const b = await heard();
  answers({ from: 1, to: 2 }, { from: 1, to: 99 });
  await expect(fullPoint(b.lib, b.a.id)).rejects.toThrow("invalid full-point output twice");
  expect(wantsFullPoint(findAnnotation(b.lib, b.a.id).annotation)).toBe(true);
});

test("edges he chose himself are never widened, nor a highlight he selected by hand", async () => {
  const { lib, item, a } = await heard();
  const moved = reviseAnnotation(item, a, highlightMove(item, a, "But easy is the problem.")!);
  expect(moved.heard).toBeUndefined();
  const hand = addHighlight(item, { exact: "Sleep matters too.", intent: "keep" }, lib);
  answers({ from: 1, to: 1 });
  for (const x of [moved, hand]) expect(await fullPoint(lib, x.id)).toEqual(x);
  // Selected past its edge: grown by hand.
  const two = await heard();
  expect(addHighlight(two.item, { exact: "stays. So close the book", intent: "keep" }, two.lib).heard).toBeUndefined();
  expect(asked()).toHaveLength(0);
});
