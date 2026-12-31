import { afterEach, beforeEach, describe, expect, jest, test } from "bun:test";
import { copyFileSync, existsSync, chmodSync, mkdtempSync, readFileSync, renameSync, rmSync, realpathSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { withLock } from "../src/lock.ts";
import { runAgent, runChatTurn, vendorFailure } from "../src/ai/adapter.ts";
import { aiModel, listModels, parseCodexModels, savedModel, setAiModel } from "../src/ai/models.ts";
import { askAboutCard } from "../src/ai/chat.ts";
import { loadPrompt } from "../src/ai/prompts.ts";
import { earlierIn, explainTerm, paragraphAt } from "../src/ai/explain.ts";
import { lastRead, recapAt } from "../src/ai/recap.ts";
import { mentions } from "../src/mentions.ts";
import { research } from "../src/ai/research.ts";
import { addCellCard } from "../src/cell.ts";
import { allAsked, enrichError, enrichItem, needsEnrich, pendingHighlights, pendingItems, pendingPrequestions } from "../src/ai/enrich.ts";
import { chapterRecallFeedback, recallFeedback } from "../src/ai/recall.ts";
import { anchorEvidence, checkPrequestion, finishScope, scopeFinish, setCovered, writeKeyPoints } from "../src/ai/check.ts";
import { addHighlight, addPoint, type Annotation, findAnnotation, readAnnotations, reviseAnnotation } from "../src/annotations.ts";
import { addTry, markTried, planTry } from "../src/tries.ts";
import { tryLine } from "../src/ai/tries.ts";
import { digAnswer, digAsk } from "../src/ai/dig.ts";
import { missedPassages, recallPart } from "../src/ai/part-recall.ts";
import { noteParts, readPartRecalls } from "../src/parts.ts";
import { endDig, readDigs, startDig } from "../src/digs.ts";
import { setSkillLook } from "../src/skills.ts";
import { findCard, listCards, writeNewCard } from "../src/cards.ts";
import { addSnippet, addText } from "../src/ingest/index.ts";
import { sha256 } from "../src/fsutil.ts";
import { setItemArchived } from "../src/items.ts";
import { createItem, findItem, keepPreviewVersion, markOpened, setItemStatus, setPrequestionAttempt, updateItemMeta, updatePrequestion } from "../src/items.ts";
import { restoreFeed, unkeepPost } from "../src/feeds.ts";
import { appendNote, setChapterRecall, setNotes, setRecall } from "../src/notes.ts";
import { acceptSuggestedSkill, addSkill, archiveSkill, dismissSuggestedSkill, loadSkills, fileItemSkills, undoSuggestedSkill } from "../src/skills.ts";
import { readTopic } from "../src/topics.ts";
import { tempLibrary } from "./helpers.ts";
import { usageSummary } from "../src/usage.ts";
import { paths } from "../src/library.ts";

// A fake `claude` on PATH that replays canned structured outputs in order. The second look at enrich's drafts is
// answered apart, from `secondLook`: nothing to fix unless a test says so.
let binDir = "";
const lookedAt = () => (existsSync(join(binDir, "looks.jsonl")) ? readFileSync(join(binDir, "looks.jsonl"), "utf8") : "");
const secondLook = (output: unknown) => writeFileSync(join(binDir, "look.json"), JSON.stringify(output));
const savedPath = process.env.PATH;
function fakeClaude(outputs: unknown[], denied: string[] = []) {
  const queue = join(binDir, "queue.json");
  writeFileSync(queue, JSON.stringify(outputs));
  writeFileSync(join(binDir, "count"), "0");
  const script = `#!/usr/bin/env bun
const fs = require("fs");
const dir = ${JSON.stringify(binDir)};
if (process.argv.some((a) => a.includes("exercises another writer drafted"))) {
  fs.appendFileSync(dir + "/looks.jsonl", JSON.stringify(process.argv.slice(2)) + "\\n");
  process.stdout.write(JSON.stringify({ type: "result", is_error: false, structured_output: fs.existsSync(dir + "/look.json") ? JSON.parse(fs.readFileSync(dir + "/look.json", "utf8")) : { drafts: (process.argv.join().match(/"n":/g) ?? []).map((_, i) => ({ n: i + 1, problem: "", fix: null })) }, modelUsage: { "claude-look-1": { outputTokens: 5 } } }));
  process.exit(0);
}
const n = Number(fs.readFileSync(dir + "/count", "utf8"));
fs.writeFileSync(dir + "/count", String(n + 1));
fs.appendFileSync(dir + "/args.jsonl", JSON.stringify(process.argv.slice(2)) + "\\n");
const out = JSON.parse(fs.readFileSync(dir + "/queue.json", "utf8"))[n];
if (fs.existsSync(dir + "/while.js")) require(dir + "/while.js"); // what happens in the library while the AI runs
console.log(JSON.stringify({ type: "result", is_error: false, structured_output: out, permission_denials: ${JSON.stringify(denied.map((file_path) => ({ tool_name: "Read", tool_input: { file_path } })))}, modelUsage: { "claude-fake-1": { outputTokens: 10 } } }));
`;
  writeFileSync(join(binDir, "claude"), script);
  chmodSync(join(binDir, "claude"), 0o755);
}
const calls = () => Number(readFileSync(join(binDir, "count"), "utf8"));

beforeEach(() => {
  binDir = mkdtempSync(join(tmpdir(), "ore-fakebin-"));
  process.env.PATH = `${binDir}:${savedPath}`;
  process.env.ORE_AI = "claude";
});
afterEach(() => {
  process.env.PATH = savedPath;
  delete process.env.ORE_AI;
});

const Schema = z.strictObject({ rating: z.number().int().min(1).max(4) });

describe("Ask about this (D61)", () => {
  // F265: Review's chat showed three dots until the whole reply was there, and it couldn't be stopped.
  test("its reply comes as it is written, when the caller listens (D296)", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Retrieval practice changes what is stored." });
    const card = writeNewCard(lib, { kind: "card", item: item.meta.id, skills: [], topics: [], content_type: "fact", question: "What does retrieval change?", answer: "What is stored.", rubric: [] });
    const events = [
      { type: "stream_event", event: { type: "message_start", message: { model: "claude-streaming" } } },
      { type: "stream_event", event: { type: "content_block_start", index: 0, content_block: { type: "tool_use", name: "StructuredOutput" } } },
      { type: "stream_event", event: { type: "content_block_delta", index: 0, delta: { type: "input_json_delta", partial_json: '{"reply": "Because effort' } } },
    ];
    writeFileSync(join(binDir, "while.js"), `for (const e of ${JSON.stringify(events)}) console.log(JSON.stringify(e));`);
    fakeClaude([{ reply: "Because effort strengthens it.", card: null }, { reply: "Yes.", card: null }]);
    const seen: unknown[] = [];
    const r = await askAboutCard(lib, card.meta.id, { message: "Why?", answer: "x", onProgress: (p) => seen.push(p) });
    // A stopped reply can be saved with its AI stamp and followed up in its session.
    expect(seen).toEqual([{ reply: "Because effort", session: r.session, ai: { ...r.ai, model: "claude-streaming" } }]);
    expect(r.reply).toBe("Because effort strengthens it.");
    rmSync(join(binDir, "while.js"));
    await askAboutCard(lib, card.meta.id, { message: "Sure?", session: r.session }); // nobody listening: one JSON answer, as before
    const [streamed, plain] = readFileSync(join(binDir, "args.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l) as string[]);
    expect(streamed![streamed!.indexOf("--output-format") + 1]).toBe("stream-json");
    expect(streamed).toContain("--include-partial-messages");
    expect(plain![plain!.indexOf("--output-format") + 1]).toBe("json");
  });

  // Real-use round 6: asked about his own notes, Review's chat said it had searched and found none, then that the
  // source did not exist. It had been given the exercise and one passage, and nothing else.
  test("each turn carries what his library holds on what he asked (his notes too), so the chat answers from it and never claims a search", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Retrieval practice changes what is stored. Space the tests out over days, and each one takes effort." });
    addHighlight(item, { exact: "Space the tests out", intent: "keep", note: "My copper meadow schedule repeats on Tuesday and Friday." });
    const card = writeNewCard(lib, { kind: "card", item: item.meta.id, skills: [], topics: [], content_type: "fact", question: "What does retrieval change?", answer: "What is stored.", rubric: [] });
    fakeClaude([{ reply: "It changes what is stored.", card: null }, { reply: "Tuesday and Friday.", card: null }]);
    const first = await askAboutCard(lib, card.meta.id, { message: "Why?", answer: "x" });
    await askAboutCard(lib, card.meta.id, { message: "What does my copper meadow schedule note say?", session: first.session });
    const [, b] = readFileSync(join(binDir, "args.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l) as string[]);
    expect(b![1]).toContain("My copper meadow schedule repeats on Tuesday and Friday.");
    expect(b![1]).toContain("What does my copper meadow schedule note say?");
    expect(loadPrompt("chat").text).toMatch(/never say you searched/i);
  });

  test("the first turn sends the card, his answer and the passage under a new session; a follow-up resumes it", async () => {
    const lib = await tempLibrary();
    const { item, annotation } = await addSnippet(lib, { text: "Retrieval practice changes what is stored." });
    const card = writeNewCard(lib, { kind: "prompt", item: item.meta.id, annotation: annotation.id, skills: [], topics: ["t"], content_type: "concept", question: "Why test yourself?", answer: "Recall changes memory.", rubric: ["Recall is learning"] });
    const proposal = { question: "What does recall do?", answer: "Strengthens it.", rubric: ["Explains that recall strengthens memory"] };
    fakeClaude([{ reply: "Because recall rewrites.", card: null }, { reply: "Try this.", card: proposal }]);
    const first = await askAboutCard(lib, card.meta.id, { message: "Why?", answer: "effort" });
    expect(first).toMatchObject({ reply: "Because recall rewrites.", proposal: null, ai: { vendor: "claude", prompt_version: "chat@5" } });
    const next = await askAboutCard(lib, card.meta.id, { message: "Clearer card?", session: first.session });
    expect(next.proposal).toEqual(proposal);
    const [a, b] = readFileSync(join(binDir, "args.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l) as string[]);
    expect(a![1]).toContain("Retrieval practice changes what is stored.");
    expect(a![1]).toContain("effort");
    // The session it hands out names its vendor (`claude:<id>`); claude is given the id.
    expect(`claude:${a![a!.indexOf("--session-id") + 1]}`).toBe(first.session);
    expect(b![1]).toBe("Clearer card?");
    expect(`claude:${b![b!.indexOf("--resume") + 1]}`).toBe(first.session);
  });

  test("an Explain rewrite returns key points that match the proposed answer", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Retrieval strengthens the idea you recall. The wording can vary." });
    const card = writeNewCard(lib, { kind: "prompt", item: item.meta.id, skills: [], topics: [], content_type: "concept", question: "Why keep a fixed retrieval target?", answer: "Related ideas can be inhibited.", rubric: ["Names inhibition"] });
    const proposal = {
      question: "Why recall the same idea on each review?",
      answer: "Recall strengthens that idea. You can use different words each time.",
      rubric: ["Recall strengthens the retrieved idea", "The wording can vary"],
    };
    fakeClaude([{ reply: "Try this wording.", card: proposal }]);
    const r = await askAboutCard(lib, card.meta.id, { message: "Make this exercise clearer" });
    expect(r.proposal).toEqual(proposal);
    expect(r.ai.prompt_version).toBe("chat@5");
  });

  test.each([
    ["card", [], ["An unexpected key point"]],
    ["prompt", ["Recall strengthens the idea"], []],
  ] as const)("a %s rewrite with invalid key points keeps the reply and leaves the exercise alone", async (kind, savedRubric, proposedRubric) => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Retrieval strengthens the idea you recall." });
    const card = writeNewCard(lib, { kind, item: item.meta.id, skills: [], topics: [], content_type: "concept", question: "What does retrieval strengthen?", answer: "The idea you recall.", rubric: [...savedRubric] });
    const reply = "Name the idea being recalled.";
    fakeClaude([{ reply, card: { question: "A proposed rewrite?", answer: "New answer.", rubric: proposedRubric } }]);
    expect(await askAboutCard(lib, card.meta.id, { message: "Make this exercise clearer" })).toMatchObject({ reply, proposal: null });
    expect(findCard(lib, card.meta.id)).toEqual(card);
  });

  // F755: every run's spend goes in usage.jsonl (#547), but Review's Ask about this ran outside runAgent and logged none.
  test("each turn logs what it spent to usage.jsonl, as every other AI run does", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Retrieval practice changes what is stored." });
    const card = writeNewCard(lib, { kind: "card", item: item.meta.id, skills: [], topics: [], content_type: "fact", question: "What does retrieval change?", answer: "What is stored.", rubric: [] });
    fakeClaude([{ reply: "Because effort strengthens it.", card: null }, { reply: "Yes.", card: null }]);
    const first = await askAboutCard(lib, card.meta.id, { message: "Why?", answer: "x" });
    await askAboutCard(lib, card.meta.id, { message: "Sure?", session: first.session });
    const month = new Date().toISOString().slice(0, 7);
    expect(usageSummary(lib).months[month]?.jobs.chat).toMatchObject({ runs: 2, output_tokens: 0 });
    const lines = readFileSync(join(paths.logs(lib), "usage.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l) as Record<string, unknown>);
    expect(lines.map((l) => [l.job, l.vendor, l.model, l.ok])).toEqual([["chat", "claude", "claude-fake-1", true], ["chat", "claude", "claude-fake-1", true]]);
    expect(String(lines[0]!.prompt_version)).toMatch(/^chat@/);
  });

  test("after he switches AI, a follow-up starts a new conversation with the card, never the other vendor's session (F588)", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Retrieval practice changes what is stored." });
    const card = writeNewCard(lib, { kind: "card", item: item.meta.id, skills: [], topics: [], content_type: "fact", question: "What does retrieval change?", answer: "What is stored.", rubric: [] });
    fakeClaude([{ reply: "Because effort strengthens it.", card: null }]);
    const first = await askAboutCard(lib, card.meta.id, { message: "Why?", answer: "effort" });
    // A fake codex: it reports a thread, writes its reply, and logs what it was asked.
    writeFileSync(join(binDir, "codex"), `#!/usr/bin/env bun
const fs = require("fs");
const argv = process.argv.slice(2);
fs.appendFileSync(${JSON.stringify(binDir)} + "/codex.jsonl", JSON.stringify(argv) + "\\n");
fs.writeFileSync(argv[argv.indexOf("-o") + 1], JSON.stringify({ reply: "From Codex.", card: null }));
console.log(JSON.stringify({ type: "thread.started", thread_id: "codex-thread-1" }));
`);
    chmodSync(join(binDir, "codex"), 0o755);
    process.env.ORE_AI = "codex";
    const next = await askAboutCard(lib, card.meta.id, { message: "Sure?", answer: "effort", session: first.session });
    expect(next).toMatchObject({ reply: "From Codex.", ai: { vendor: "codex" } });
    const argv = JSON.parse(readFileSync(join(binDir, "codex.jsonl"), "utf8").trim()) as string[];
    expect(argv).not.toContain("resume");
    expect(argv.at(-1)).toContain("What does retrieval change?");
    expect(argv.at(-1)).toContain("effort");
    // Codex's own session is picked up on the next turn.
    await askAboutCard(lib, card.meta.id, { message: "And?", session: next.session });
    const again = JSON.parse(readFileSync(join(binDir, "codex.jsonl"), "utf8").trim().split("\n")[1]!) as string[];
    expect(again[again.indexOf("resume") + 1]).toBe("codex-thread-1");
  });
});

describe("AI adapter", () => {
  // #547: only the tutor logged what it spent, so Ore Cloud's price rested on an estimate.
  test("every run logs its job, vendor, model, prompt and tokens to usage.jsonl, a failed one too, and ore usage sums them by month", async () => {
    const lib = await tempLibrary();
    fakeClaude([{ rating: 3 }]);
    await runAgent(lib, { prompt: "grade", cwd: lib.root, schema: Schema, input: {} });
    fakeClaude([{ nope: 1 }, { nope: 2 }]);
    await expect(runAgent(lib, { prompt: "enrich", cwd: lib.root, schema: Schema, input: {} })).rejects.toThrow(/invalid enrich output twice/);
    const lines = readFileSync(join(paths.logs(lib), "usage.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l) as Record<string, unknown>);
    expect(lines.map((l) => [l.job, l.vendor, l.model, l.runs, l.ok, typeof l.output_tokens])).toEqual([
      ["grade", "claude", "claude-fake-1", 1, true, "number"],
      ["enrich", "claude", "claude-fake-1", 2, false, "number"],
    ]);
    expect(String(lines[0]!.prompt_version)).toMatch(/^grade@/);
    const month = new Date().toISOString().slice(0, 7);
    const m = usageSummary(lib).months[month]!;
    expect(m.total.runs).toBe(3);
    expect(m.jobs.grade!.runs).toBe(1);
    expect(m.jobs.enrich!.runs).toBe(2);
  });

  test("invalid output is retried once, then accepted; stamp records vendor/model/prompt version", async () => {
    const lib = await tempLibrary();
    fakeClaude([{ rating: 9 }, { rating: 3 }]);
    const r = await runAgent(lib, { prompt: "grade", cwd: lib.root, schema: Schema, input: {} });
    expect(r.data.rating).toBe(3);
    expect(r.ai).toEqual({ vendor: "claude", model: "claude-fake-1", prompt_version: "grade@6" });
    expect(calls()).toBe(2);
    const second = JSON.parse(readFileSync(join(binDir, "args.jsonl"), "utf8").trim().split("\n")[1]!) as string[];
    expect(second[1]).toContain("previous output was invalid");
  });

  test("a vendor failure shows its reason, not a raw event line, and says what to do next", () => {
    const run = { stderr: "", code: 1, timedOut: false };
    const codex = vendorFailure("codex", { ...run, stdout: '{"type":"thread.started","thread_id":"t"}\n{"type":"turn.failed","error":{"message":"401 Unauthorized"}}\n' });
    expect(codex.message).toBe("codex failed (exit 1): 401 Unauthorized. Run `codex login`, or pick Claude in Settings → AI.");
    expect(vendorFailure("codex", { ...run, stdout: '{"type":"error","message":"stream disconnected"}\n' }).message).toBe("codex failed (exit 1): stream disconnected. Check your connection, then try again.");
    expect(vendorFailure("claude", { ...run, stdout: "" }).message).toBe("claude failed (exit 1) with no output");
    expect(vendorFailure("claude", { ...run, stdout: "", code: 143, timedOut: true }).message).toMatch(/took over 15 minutes and was stopped; try again/);
    // "log in" inside another word is no sign-in problem.
    expect(vendorFailure("codex", { ...run, stdout: '{"type":"error","message":"could not read the catalog index"}\n' }).message).toBe("codex failed (exit 1): could not read the catalog index");
    expect(vendorFailure("claude", { ...run, stdout: "", stderr: "Please log in again" }).message).toContain("/login");
  });

  test("an AI that is offline, out of usage or overloaded says what to do next (F1388)", () => {
    const run = { stderr: "", code: 1, timedOut: false };
    const codex = (message: string) => vendorFailure("codex", { ...run, stdout: JSON.stringify({ type: "error", message }) + "\n" }).message;
    const claude = (stderr: string) => vendorFailure("claude", { ...run, stdout: "", stderr }).message;
    // No connection.
    expect(claude("API Error: Connection error.")).toBe("claude failed (exit 1): API Error: Connection error. Check your connection, then try again.");
    expect(codex("stream disconnected before completion: error sending request for url (https://chatgpt.com/backend-api/codex/responses)")).toEndWith(". Check your connection, then try again.");
    // Out of usage: the other AI is the way on. The reset time claude sends as seconds since 1970 is no words.
    expect(claude("Claude AI usage limit reached|1760000000")).toBe("claude failed (exit 1): Claude AI usage limit reached. Wait for it to reset, or pick Codex in Settings → AI.");
    expect(claude("You've hit your limit · resets 3pm")).toEndWith("resets 3pm. Wait for it to reset, or pick Codex in Settings → AI.");
    expect(codex("exceeded retry limit, last status: 429 Too Many Requests")).toEndWith(". Wait for it to reset, or pick Claude in Settings → AI.");
    // The vendor's servers are down or busy.
    expect(claude('API Error: 529 {"type":"error","error":{"type":"overloaded_error","message":"Overloaded"}}')).toEndWith(". Try again in a moment, or pick Codex in Settings → AI.");
    expect(codex("unexpected status 503 Service Unavailable")).toEndWith(". Try again in a moment, or pick Claude in Settings → AI.");
    // A sign-in problem keeps its own next step, and a reason that is none of these gets no hint.
    expect(codex("401 Unauthorized")).toContain("codex login");
    expect(codex("could not read the catalog index")).toBe("codex failed (exit 1): could not read the catalog index");
  });

  test("claude runs without his MCP servers, skills or settings: on his Mac they added ~360k tokens to every call", async () => {
    const lib = await tempLibrary();
    fakeClaude([{ rating: 3 }, { reply: "ok", card: null }]);
    await runAgent(lib, { prompt: "grade", cwd: lib.root, schema: Schema, input: {} });
    await runChatTurn(lib, { prompt: "chat", system: "s", message: "m", schema: {}, cwd: lib.root });
    for (const line of readFileSync(join(binDir, "args.jsonl"), "utf8").trim().split("\n")) {
      const args = JSON.parse(line) as string[];
      expect(args).toContain("--strict-mcp-config");
      expect(args).toContain("--disable-slash-commands");
      expect(args[args.indexOf("--setting-sources") + 1]).toBe("");
    }
  });

  test("each vendor runs its own saved model: Sonnet by default for Claude, Codex's own default for Codex; ORE_AI_MODEL wins", async () => {
    const lib = await tempLibrary();
    const modelArg = () => {
      const args = JSON.parse(readFileSync(join(binDir, "args.jsonl"), "utf8").trim().split("\n").pop()!) as string[];
      return args[args.indexOf("--model") + 1];
    };
    fakeClaude([{ rating: 3 }]);
    await runAgent(lib, { prompt: "grade", cwd: lib.root, schema: Schema, input: {} });
    expect(modelArg()).toBe("sonnet");
    expect(aiModel(lib, "codex")).toBeUndefined();

    await setAiModel(lib, "claude", "opus");
    await setAiModel(lib, "codex", "gpt-6.1-sol");
    expect([savedModel(lib, "claude"), savedModel(lib, "codex")]).toEqual(["opus", "gpt-6.1-sol"]);
    fakeClaude([{ rating: 3 }]);
    await runAgent(lib, { prompt: "grade", cwd: lib.root, schema: Schema, input: {} });
    expect(modelArg()).toBe("opus");

    process.env.ORE_AI_MODEL = "haiku";
    try {
      expect(aiModel(lib, "claude")).toBe("haiku");
    } finally {
      delete process.env.ORE_AI_MODEL;
    }

    // Back to the defaults: the models block leaves skills.yaml, and his comments stay.
    await setAiModel(lib, "claude", "sonnet");
    await setAiModel(lib, "codex", "");
    const yaml = readFileSync(join(lib.root, "skills.yaml"), "utf8");
    expect(yaml).not.toContain("models:");
    expect(yaml).toContain("# Skills (D25)");
    await expect(setAiModel(lib, "claude", "not a model")).rejects.toThrow("isn’t a model name");
  });

  test("Codex's list is what its own picker shows, in its order, and a saved model it dropped stays pickable", async () => {
    const catalog = JSON.stringify({ models: [
      { slug: "b", display_name: "B", visibility: "list", priority: 2 },
      { slug: "hidden", display_name: "H", visibility: "hide", priority: 0 },
      { slug: "a", display_name: "A", description: "first", visibility: "list", priority: 1 },
    ] });
    expect(parseCodexModels(catalog)).toEqual([{ id: "a", label: "A", description: "first" }, { id: "b", label: "B" }]);
    writeFileSync(join(binDir, "codex"), `#!/bin/sh\necho '${catalog}'\n`);
    chmodSync(join(binDir, "codex"), 0o755);
    expect((await listModels("codex", "old-model")).map((m) => m.id)).toEqual(["", "a", "b", "old-model"]);
    expect((await listModels("claude")).map((m) => m.id)).toEqual(["sonnet", "opus", "fable", "haiku"]);
    expect(vendorFailure("claude", { stderr: "", code: 1, timedOut: false, stdout: "", }).message).not.toContain("model");
    expect(vendorFailure("codex", { stderr: "", code: 1, timedOut: false, stdout: '{"type":"error","message":"The model gpt-x does not exist"}\n' }).message).toContain("Pick another model in Settings → AI.");
  });

  test("two invalid outputs fail with a clear message", async () => {
    const lib = await tempLibrary();
    fakeClaude([{ nope: 1 }, { rating: 0 }]);
    await expect(runAgent(lib, { prompt: "grade", cwd: lib.root, schema: Schema, input: {} })).rejects.toThrow(/claude returned invalid grade output twice/);
  });

  // F1562: Claude turns back a reply that breaks a size limit; out of its own corrections, it ends the run with an error.
  test("Claude running out of its own corrections still gets Ore's second try, and its cost is counted", async () => {
    const lib = await tempLibrary();
    fakeClaude([{ rating: 3 }]);
    const ok = readFileSync(join(binDir, "claude"), "utf8");
    writeFileSync(join(binDir, "claude"), ok.replace("console.log(", `if (n === 0) { console.log(JSON.stringify({ type: "result", subtype: "error_max_structured_output_retries", is_error: true, usage: { input_tokens: 7, output_tokens: 1 } })); process.exit(1); }\nfs.writeFileSync(dir + "/queue.json", "[]");\nconsole.log(`).replace("[n];", "[0];"));
    const r = await runAgent(lib, { prompt: "grade", cwd: lib.root, schema: Schema, input: {} });
    expect(r).toMatchObject({ data: { rating: 3 }, runs: 2 });
    expect(r.usage.input_tokens).toBeGreaterThanOrEqual(7);
  });

  test("Claude sees the permitted real file on both attempts through a library symlink", async () => {
    const lib = await tempLibrary();
    const alias = join(binDir, "My library");
    symlinkSync(lib.root, alias);
    const file = join(alias, "example.md");
    writeFileSync(file, "An example.");
    fakeClaude([{}, { rating: 3 }], [join(alias, "other.md")]);
    await runAgent(lib, { prompt: "grade", cwd: lib.root, files: [file], schema: Schema, input: {} });
    expect(calls()).toBe(2);
    for (const line of readFileSync(join(binDir, "args.jsonl"), "utf8").trim().split("\n")) {
      const args = JSON.parse(line);
      expect(args[1]).toContain(realpathSync(file));
      expect(args).toContain(`Read(/${realpathSync(lib.root)}/**)`);
    }
  });

  const spaced = { prequestions: ["Why space?", "Why not mass?"], skills: [], suggested_skill: { name: "Learning", hook: "" }, topics: [{ slug: "spacing", name: "Spacing", summary: "s" }], drafts: [] };

  // F1807
  test("generated questions, topics and skills allow Feed Undo only on an untouched post", async () => {
    const lib = await tempLibrary();
    const feed = "https://example.com/feed", url = "https://example.com/spacing", title = "Spacing";
    await restoreFeed(lib, { url: feed, title, followed_at: new Date().toISOString(), skills: [] }, 0);
    await Bun.write(join(lib.root, ".index", "feeds.json"), JSON.stringify({
      feeds: { [feed]: { checked_at: new Date().toISOString(), posts: [{ feed, url, title }] } },
    }));
    fakeClaude([spaced, spaced]);
    for (const edited of [true, false]) {
      const { meta: { id } } = await createItem(lib, { type: "article", title, url, body: "Spacing beats massing.", preview: true });
      const version = await keepPreviewVersion(lib, id);
      expect(version).toBeDefined();
      if (edited) await updateItemMeta(lib, id, (m) => ({ ...m, title: "My title" }));
      await enrichItem(lib, id);
      await markOpened(lib, id);
      expect(findItem(lib, id).meta).toMatchObject({ skills: ["learning"], topics: ["spacing"], prequestions: spaced.prequestions.map((q) => ({ q })) });
      expect(await unkeepPost(lib, id, version)).toBe(!edited);
    }
  });

  test("a denied source read fails even with valid structured output", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Spacing beats massing." });
    fakeClaude([spaced], [item.docPath]);
    await expect(enrichItem(lib, item.meta.id)).rejects.toThrow(/couldn’t read/);
    expect(enrichError(lib, item.meta.id)).toMatch(/couldn’t read/);
    expect(findItem(lib, item.meta.id).meta.enriched_at).toBeUndefined();
    expect(calls()).toBe(1);
  });

  test("enrich replaces untouched inbox placeholders and refuses fresh ones", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Spacing beats massing." });
    const prequestions = ["[Placeholder: file permission denied]", "[Placeholder 2: allow read access]"];
    await updateItemMeta(lib, item.meta.id, (m) => ({ ...m, enriched_at: m.captured_at, prequestions: prequestions.map((q) => ({ q })) }));
    expect(needsEnrich(findItem(lib, item.meta.id), [])).toBe(true);
    fakeClaude([{ ...spaced, prequestions }, spaced]);
    expect((await enrichItem(lib, item.meta.id)).prequestions).toEqual(spaced.prequestions);
    expect(calls()).toBe(2);
    expect(needsEnrich(findItem(lib, item.meta.id), [])).toBe(false);
  });

  test("opening a source still lets it repair placeholders until an answer or skip", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Spacing beats massing." });
    const id = item.meta.id;
    await updateItemMeta(lib, id, (m) => ({ ...m, enriched_at: m.captured_at, prequestions: [{ q: "[Placeholder: file permission denied]" }, { q: "[Placeholder 2: allow read access]" }] }));
    await setItemStatus(lib, id, "reading");
    expect(needsEnrich(findItem(lib, id), [])).toBe(true);
    await setPrequestionAttempt(lib, id, 1, { before: "no idea" });
    expect(needsEnrich(findItem(lib, id), [])).toBe(false);
    await updateItemMeta(lib, id, (m) => ({ ...m, prequestions: m.prequestions!.map(({ q }) => ({ q, skipped: "left_out" as const })) }));
    expect(needsEnrich(findItem(lib, id), [])).toBe(false);
  });

  test("a failed enrich leaves its reason for the reader until one succeeds", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Spacing beats massing." });
    fakeClaude([{ nope: 1 }, { nope: 2 }, { prequestions: ["Why space?", "Why not mass?"], skills: [], suggested_skill: { name: "Learning", hook: "" }, topics: [{ slug: "spacing", name: "Spacing", summary: "s" }], drafts: [] }]);
    await expect(enrichItem(lib, item.meta.id)).rejects.toThrow(/invalid enrich output twice/);
    expect(enrichError(lib, item.meta.id)).toMatch(/invalid enrich output twice/);
    await enrichItem(lib, item.meta.id);
    expect(enrichError(lib, item.meta.id)).toBeNull();
  });

  test("enrich writes prequestions, topics and draft cards from Card highlights only", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Workflows follow predefined code paths. Agents direct their own tool use. Keep it simple." });
    const it = findItem(lib, item.meta.id);
    const card = addHighlight(it, { exact: "Agents direct their own tool use.", intent: "card" });
    fakeClaude([
      {
        prequestions: ["When would a workflow beat an agent?", "What makes an agent different from a workflow?"],
        skills: ["ai"],
        suggested_skill: null,
        topics: [{ slug: "agent-workflows", name: "Agent workflows", summary: "How LLM systems are structured." }],
        drafts: [{ annotation: card.id, from_notes: false, prequestion: null, kind: "prompt", content_type: "concept", question: "In LLM system design, how does an agent differ from a workflow?", answer: "An agent decides its own steps and tool use; a workflow follows predefined code paths.", rubric: ["Agent directs its own process", "Workflow follows fixed paths"], topics: ["agent-workflows"] }],
      },
    ]);
    const r = await enrichItem(lib, item.meta.id);
    expect(r.prequestions).toHaveLength(2);
    expect(r.topics_created).toEqual(["agent-workflows"]);
    expect(readTopic(lib, "agent-workflows")!.meta.status).toBe("active");
    const after = findItem(lib, item.meta.id).meta;
    expect(after.enriched_at).toBeDefined();
    expect(after.ai).toEqual({ vendor: "claude", model: "claude-fake-1", prompt_version: "enrich@20" });
    const cards = listCards(lib);
    expect(cards).toHaveLength(1);
    expect(cards[0]!.meta).toMatchObject({ state: "draft", kind: "prompt", annotation: card.id, topics: ["agent-workflows"], ai: after.ai });
    expect(cards[0]!.rubric).toHaveLength(2);
    // second run: nothing pending, no AI call
    const again = await enrichItem(lib, item.meta.id);
    expect(again.skipped).toBeDefined();
    expect(calls()).toBe(1);
  });

  // The writer is told to ask for every key point it lists and still slips (F2310): the second look puts it right.
  test("a second look fixes a draft that fails, and leaves the rest, a fix it can't keep, and every draft when it fails, as written", async () => {
    const draft = (n: number, annotation: string) => ({ annotation, from_notes: false, prequestion: null, kind: "prompt", content_type: "concept", question: `Why does ${n} differ?`, answer: `Because ${n}.`, rubric: ["First reason", "An unasked example"], topics: ["agents"] });
    const fix = (question: string, rubric: string[]) => ({ question, answer: "A better answer.", rubric });
    const drafted = async (look: unknown) => {
      const lib = await tempLibrary();
      const { item } = await addSnippet(lib, { text: "Agents direct their own tool use. Workflows follow fixed paths. Keep it simple." });
      const it = findItem(lib, item.meta.id);
      const ids = ["Agents direct their own tool use.", "Workflows follow fixed paths.", "Keep it simple."].map((exact) => addHighlight(it, { exact, intent: "card", note: "Mine: numpy's ddof=1" }).id);
      fakeClaude([{ prequestions: ["What do agents direct?", "What do workflows follow?"], skills: ["ai"], suggested_skill: null, topics: [{ slug: "agents", name: "Agents", summary: "s" }], drafts: ids.map((id, i) => draft(i + 1, id)) }]);
      secondLook(look);
      await enrichItem(lib, item.meta.id);
      return ids.map((id) => listCards(lib).find((c) => c.meta.annotation === id)!);
    };
    const [a, b, c] = await drafted({ drafts: [
      { n: 1, problem: "asks for an example", fix: fix("Why, and by what two steps, does 1 differ?", ["Step one", "Step two"]) },
      { n: 2, problem: "", fix: null },
      { n: 3, problem: "asks for an example", fix: fix("Why does it differ?", ["Only one point"]) }, // a prompt needs 2 to 4
    ] });
    expect(a!.question).toBe("Why, and by what two steps, does 1 differ?");
    expect(a!.rubric).toEqual(["Step one", "Step two"]);
    expect(a!.meta.ai).toEqual({ vendor: "claude", model: "claude-look-1", prompt_version: "enrich-check@3" }); // who wrote what he reads
    expect(b!.question).toBe("Why does 2 differ?");
    expect(b!.meta.ai).toMatchObject({ prompt_version: "enrich@20" });
    expect(c!.rubric).toEqual(["First reason", "An unasked example"]);
    expect(lookedAt()).toContain("An unasked example"); // it was shown the drafts, and what each must keep covering
    expect(lookedAt()).toContain("key_point");
    expect(lookedAt()).toContain("Mine: numpy's ddof=1"); // his note, which a draft may lean on where the document says nothing
    for (const card of await drafted({ nonsense: true })) expect(card.meta.ai).toMatchObject({ prompt_version: "enrich@20" });
    // Numbered from 0, a fix would land on the wrong exercise: the whole look is dropped.
    const [first] = await drafted({ drafts: [0, 1, 2].map((n) => ({ n, problem: "p", fix: fix(`Fixed ${n}?`, ["One", "Two"]) })) });
    expect(first!.question).toBe("Why does 1 differ?");
  });

  // Real-use round 19: a table exercise made while "Writing prequestions…" still showed kept `skills: []` for good,
  // so it was reviewed under no skill and missing from the skill's Exercises.
  test("an exercise made before the source was classified joins the skills the first enrich gives its source", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Languages and their tools.\n\n| Language | Resource tool |\n| --- | --- |\n| C | free |\n| C++ | destructors |" });
    const early = await addCellCard(lib, item.meta.id, { row: "C++", column: "Resource tool", answer: "destructors" });
    expect(early.meta.skills).toEqual([]);
    fakeClaude([{ prequestions: ["What frees memory in C?", "What does C++ add?"], skills: ["ai"], suggested_skill: null, topics: [{ slug: "resource-tools", name: "Resource tools", summary: "How languages release what they hold." }], drafts: [] }]);
    await enrichItem(lib, item.meta.id);
    expect(findItem(lib, item.meta.id).meta.skills).toEqual(["ai"]);
    expect(listCards(lib, item.meta.id).find((c) => c.meta.id === early.meta.id)!.meta.skills).toEqual(["ai"]);
  });

  test("a try checked off with how it went gets exactly one Explain card, with his plan and reflection sent (D127)", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Open on the moment of change. Then rewind to how we got there." });
    const t = addHighlight(findItem(lib, item.meta.id), { exact: "Open on the moment of change.", intent: "apply", note: "my next video" });
    await markTried(lib, t.id, { reflection: "Hooked people; the rewind ran long." });
    const prompt = { annotation: t.id, from_notes: false, prequestion: null, kind: "prompt", content_type: "procedure", question: "You're opening a talk on budgeting. How would you open it, and what would you watch for?", answer: "Start on the moment things changed, then rewind briefly.", rubric: ["Open on the change", "Keep the rewind short"], topics: [] };
    const out = (drafts: object[]) => ({ prequestions: ["Q one?", "Q two?"], skills: ["ai"], suggested_skill: null, topics: [{ slug: "openings", name: "Openings", summary: "" }], drafts });
    fakeClaude([out([]), out([prompt])]);
    const r = await enrichItem(lib, item.meta.id);
    expect(calls()).toBe(2);
    expect(r.cards.map((c) => [c.kind, c.annotation])).toEqual([["prompt", t.id]]);
    expect(readFileSync(join(binDir, "args.jsonl"), "utf8")).toContain("Hooked people; the rewind ran long.");
    expect(pendingHighlights(findItem(lib, item.meta.id), listCards(lib))).toEqual([]);
    expect(lookedAt()).toBe(""); // his own words: the second look has only the source to judge them by
  });

  test("the mole's line on a use, written while its exercise is drafted, doesn't throw the exercise away", async () => {
    const lib = await tempLibrary();
    const item = await addText(lib, "# Openings\n\nOpen on the moment of change. Then rewind.");
    const t = addHighlight(findItem(lib, item.meta.id), { exact: "Open on the moment of change.", intent: "apply", note: "my next video" });
    await markTried(lib, t.id, { reflection: "Hooked people.", again: true });
    fakeClaude([{ prequestions: ["Q one?", "Q two?"], skills: ["ai"], suggested_skill: null, topics: [{ slug: "openings", name: "Openings", summary: "" }],
      drafts: [{ annotation: t.id, from_notes: false, prequestion: null, kind: "prompt", content_type: "procedure", question: "How would you open a talk?", answer: "On the change.", rubric: ["Open on the change", "Then rewind"], topics: [] }] }]);
    // Saving how it went starts both: the line comes back first.
    writeFileSync(join(binDir, "while.js"), `
      const { findAnnotation, reviseAnnotation } = require(${JSON.stringify(join(import.meta.dir, "../src/annotations.ts"))});
      const { item, annotation: a } = findAnnotation(${JSON.stringify(lib)}, ${JSON.stringify(t.id)});
      reviseAnnotation(item, a, { uses: [{ ...a.uses[0], line: { text: "Keep it.", ai: { vendor: "claude", model: "m", prompt_version: "try-line@1" } } }] });
    `);
    await enrichItem(lib, item.meta.id);
    expect(findAnnotation(lib, t.id).annotation.uses![0]!.line!.text).toBe("Keep it.");
    expect(listCards(lib).map((c) => c.meta.annotation)).toEqual([t.id]);
    expect(pendingHighlights(findItem(lib, item.meta.id), listCards(lib))).toEqual([]);
  });

  const enrichOut = (prequestions: string[], drafts: object[] = []) => ({
    prequestions, skills: ["ai"], suggested_skill: null, topics: [{ slug: "agent-workflows", name: "Agent workflows", summary: "" }], drafts,
  });
  const draft = (annotation: string) => ({ annotation, from_notes: false, prequestion: null, kind: "card", content_type: "fact", question: "In LLM agents, what directs tool use?", answer: "The agent itself.", rubric: [], topics: [] });

  test("D118: plain highlights wait for the finish, then the plan groups them; a key point is always covered", async () => {
    const lib = await tempLibrary();
    const text = "Three reasons we doubt forecasts. We think in straight lines. Recent history misleads. Experience makes us stubborn. Exponentials surprise us. Buy the PDF. Nobody saw it coming.";
    const id = (await createItem(lib, { type: "article", title: "Forecasts", body: text })).meta.id;
    await updateItemMeta(lib, id, (m) => ({ ...m, skills: ["ai"], enriched_at: "2026-10-25T00:00:00Z" }));
    const old = writeNewCard(lib, { kind: "card", item: "elsewhere", skills: ["ai"], topics: ["t"], content_type: "fact", question: "In AI, what is ANI?", answer: "Narrow AI.", rubric: [] });
    const hl = (exact: string, intent: "keep" | "card" = "keep") => addHighlight(findItem(lib, id), { exact, intent });
    const [lead, a, b, c] = ["Three reasons we doubt forecasts.", "We think in straight lines.", "Recent history misleads.", "Experience makes us stubborn."].map((t) => hl(t));
    const stray = hl("Buy the PDF.");
    // still reading: plain highlights are only signals for later, nothing to draft
    expect(pendingHighlights(findItem(lib, id), listCards(lib))).toEqual([]);
    expect(needsEnrich(findItem(lib, id), listCards(lib))).toBe(false);
    const key = hl("Exponentials surprise us.", "card");
    expect(pendingHighlights(findItem(lib, id), listCards(lib)).map((x) => x.id)).toEqual([key.id]);

    await setItemStatus(lib, id, "done");
    const ai = { vendor: "claude", model: "claude-fake-1", prompt_version: "recall-feedback@4" };
    await updateItemMeta(lib, id, (m) => ({ ...m, recall: { text: "lines", at: m.captured_at, feedback: { feedback: "ok", questions: [], missed: ["Experience makes us stubborn."], section_lines: null, ai } } }));
    expect(pendingHighlights(findItem(lib, id), listCards(lib))).toHaveLength(6);
    const group = { ...draft(lead!.id), kind: "prompt", content_type: "concept", question: "Why do people doubt bold forecasts?", answer: "Linear thinking, misleading recent history, stubborn experience.", rubric: ["Linear thinking", "Recent history", "Experience"], also: [a!.id, b!.id, c!.id] };
    fakeClaude([
      enrichOut(["Q1?", "Q2?"], [group]), // the key point isn't covered → retried
      enrichOut(["Q1?", "Q2?"], [{ ...group, also: [a!.id, b!.id, c!.id, key.id] }]),
    ]);
    await enrichItem(lib, id);
    expect(calls()).toBe(2);
    const sent = JSON.parse(inputOf(0).slice(inputOf(0).indexOf("{"), inputOf(0).lastIndexOf("}") + 1));
    expect(sent.highlights.map((h: { intent: string }) => h.intent).sort()).toEqual(["highlight", "highlight", "highlight", "highlight", "highlight", "key_point"]);
    expect(sent.skill_cards).toEqual([old.question]);
    expect(sent.missed).toEqual(["Experience makes us stubborn."]);
    expect(readFileSync(join(binDir, "args.jsonl"), "utf8").split("\n")[1]).toContain("every key point needs a draft");
    const made = listCards(lib).filter((x) => x.meta.item === id);
    expect(made.map((x) => [x.meta.annotation, x.meta.also])).toEqual([[lead!.id, [a!.id, b!.id, c!.id, key.id]]]);
    // the stray one was weighed and skipped: nothing is pending, so the plan never runs again for them
    expect(findItem(lib, id).meta.planned?.toSorted()).toEqual([lead, a, b, c, stray].map((x) => x!.id).sort());
    expect(needsEnrich(findItem(lib, id), listCards(lib))).toBe(false);
    // a highlight made after the plan is weighed next time
    const late = hl("Nobody saw it coming.");
    expect(pendingHighlights(findItem(lib, id), listCards(lib)).map((x) => x.id)).toEqual([late.id]);
  });

  // Month rehearsal, 2026-12-26: "…instead of our enemy*." went to the AI with the file's own asterisk.
  test("a highlight whose edge cuts through italics is sent as it reads, and its code keeps its asterisks", async () => {
    const lib = await tempLibrary();
    const id = (await createItem(lib, { type: "article", title: "Habit", body: "The great thing is to *make our nervous system our ally instead of our enemy*. Call `f(**kwargs)` to do it." })).meta.id;
    const cut = addHighlight(findItem(lib, id), { exact: "our ally instead of our enemy*.", intent: "card" });
    const code = addHighlight(findItem(lib, id), { exact: "f(**kwargs)", intent: "card" });
    // A question he asked at code elsewhere, too.
    const asked = await createItem(lib, { type: "article", title: "Arguments", body: "Call `f(**kwargs, *rest, **more)` *when you can*." });
    addHighlight(asked, { exact: "**kwargs, *rest, **more", intent: "question", note: "What do the stars do?" });
    fakeClaude([enrichOut(["Q1?", "Q2?"], [{ ...draft(cut.id), question: "In habit forming, what should our nervous system be?" }, { ...draft(code.id), question: "In this API, how do you call f?" }])]);
    await enrichItem(lib, id);
    const sent = JSON.parse(inputOf(0).slice(inputOf(0).indexOf("{"), inputOf(0).lastIndexOf("}") + 1));
    expect(sent.highlights.map((h: { text: string }) => h.text)).toEqual(["our ally instead of our enemy.", "f(**kwargs)"]);
    expect(sent.open_questions).toMatchObject([{ question: "What do the stars do?", passage: "**kwargs, *rest, **more" }]);
    expect(lookedAt()).toContain("instead of our enemy.");
    expect(lookedAt()).not.toContain("enemy*");
  });

  test("D318: a term he opened Explain on stays a plain highlight, waits for the finish and is sent as looked up", async () => {
    const lib = await tempLibrary();
    const id = (await createItem(lib, { type: "article", title: "Agents", body: "Agents use an orchestrator. The orchestrator splits the task into subtasks." })).meta.id;
    const term = addHighlight(findItem(lib, id), { exact: "orchestrator", intent: "keep", start: 30, looked_up: true });
    expect(term.looked_up).toBe(true);
    const other = addHighlight(findItem(lib, id), { exact: "Agents use", intent: "keep" });
    // Explain on a highlight he already had marks that one; a second lookup changes nothing.
    const marked = reviseAnnotation(findItem(lib, id), other, { looked_up: true });
    expect(addHighlight(findItem(lib, id), { exact: "Agents use", intent: "keep", looked_up: true }).rev).toBe(marked.rev);
    expect(pendingHighlights(findItem(lib, id), listCards(lib))).toEqual([]); // a plain highlight: weighed at the finish
    await setItemStatus(lib, id, "done");
    fakeClaude([enrichOut(["Q1?", "Q2?"], [{ ...draft(term.id), content_type: "definition", question: "In agent systems, what is an orchestrator?" }])]);
    await enrichItem(lib, id);
    const sent = JSON.parse(inputOf(0).slice(inputOf(0).indexOf("{"), inputOf(0).lastIndexOf("}") + 1));
    expect(sent.highlights.map((h: { text: string; intent: string; looked_up: boolean }) => [h.text, h.intent, h.looked_up]).sort()).toEqual([["Agents use", "highlight", true], ["orchestrator", "highlight", true]]);
  });

  test("D180: on a source he is still reading, plain highlights are planned once it has rested; prequestions wait for the finish", async () => {
    const lib = await tempLibrary();
    const text = "Three reasons we doubt forecasts. We think in straight lines. Recent history misleads. Experience makes us stubborn. Nobody saw it coming.";
    const id = (await createItem(lib, { type: "article", title: "Forecasts", body: text })).meta.id;
    await updateItemMeta(lib, id, (m) => ({ ...m, skills: ["ai"], enriched_at: "2026-10-25T00:00:00Z", prequestions: [{ q: "Why do forecasts miss?" }, { q: "What misleads us?" }] }));
    await setItemStatus(lib, id, "reading");
    const hl = (exact: string) => addHighlight(findItem(lib, id), { exact, intent: "keep" });
    const [lead, a, b] = ["Three reasons we doubt forecasts.", "We think in straight lines.", "Recent history misleads."].map(hl);
    const at = (h: number) => new Date(Date.now() + h * 3_600_000);
    const pending = (now: Date) => pendingHighlights(findItem(lib, id), listCards(lib), now).map((x) => x.id);
    // He may still be in that sitting: nothing to plan, and the day's catch-up leaves the source alone.
    expect(pending(at(5))).toEqual([]);
    expect(needsEnrich(findItem(lib, id), listCards(lib), at(5))).toBe(false);
    expect(pendingItems(lib, at(5))).toEqual([]);
    // Six hours with no new highlight: the plan weighs them, as it would at the finish.
    expect(pending(at(7)).sort()).toEqual([lead, a, b].map((x) => x!.id).sort());
    expect(pendingItems(lib, at(7)).map((i) => i.meta.id)).toEqual([id]);
    // An inbox source he never opened is not being read.
    await setItemStatus(lib, id, "inbox");
    expect(pending(at(7))).toEqual([]);
    await setItemStatus(lib, id, "reading");

    const group = { ...draft(lead!.id), kind: "prompt", content_type: "concept", question: "Why do people doubt bold forecasts?", answer: "Linear thinking and misleading recent history.", rubric: ["Linear thinking", "Recent history"], also: [a!.id, b!.id] };
    fakeClaude([enrichOut(["Q1?", "Q2?"], [group])]);
    const r = await enrichItem(lib, id, at(7));
    const sent = JSON.parse(inputOf(0).slice(inputOf(0).indexOf("{"), inputOf(0).lastIndexOf("}") + 1));
    expect(sent.highlights.map((h: { intent: string }) => h.intent)).toEqual(["highlight", "highlight", "highlight"]);
    // Still being answered: no review prompt from a prequestion before the finish.
    expect(sent.prequestions_to_draft).toEqual([]);
    expect(sent.plain_cap).toBe(5);
    expect(r.cards.map((c) => c.annotation)).toEqual([lead!.id]);
    expect(findItem(lib, id).meta.status).toBe("reading");
    expect(findItem(lib, id).meta.planned?.toSorted()).toEqual([lead, a, b].map((x) => x!.id).sort());
    expect(pending(at(7))).toEqual([]);
    // The next sitting's highlight waits its own rest, and holds nothing else back.
    const late = hl("Nobody saw it coming.");
    expect(pending(at(5))).toEqual([]);
    expect(pending(at(7))).toEqual([late.id]);
    // The finish still plans what is left and writes the prequestions' prompts.
    await setItemStatus(lib, id, "done");
    expect(pending(new Date())).toEqual([late.id]);
    expect(pendingPrequestions(findItem(lib, id), listCards(lib)).map((p) => p.n)).toEqual([1, 2]);
  });

  // Month rehearsal: past 80 exercises in a skill, a long source's own older ones fell off the list and were asked again.
  test("the exercises a source already has come first in what the plan must not repeat", async () => {
    const lib = await tempLibrary();
    const id = (await createItem(lib, { type: "article", title: "Long", body: "One. Two." })).meta.id;
    await updateItemMeta(lib, id, (m) => ({ ...m, skills: ["ai"], enriched_at: "2026-10-25T00:00:00Z" }));
    const add = (item: string, question: string) => writeNewCard(lib, { kind: "card", item, skills: ["ai"], topics: [], content_type: "fact", question, answer: "A.", rubric: [] });
    add(id, "Its own oldest?");
    for (let i = 0; i < 80; i++) add("elsewhere", `Newer ${i}?`);
    const a = addHighlight(findItem(lib, id), { exact: "One.", intent: "card" });
    fakeClaude([enrichOut([], [draft(a.id)])]);
    await enrichItem(lib, id);
    const sent = JSON.parse(inputOf(0).slice(inputOf(0).indexOf("{"), inputOf(0).lastIndexOf("}") + 1));
    expect(sent.skill_cards).toHaveLength(80);
    expect(sent.skill_cards[0]).toBe("Its own oldest?");
  });

  // Month rehearsal: every later run wrote 2 to 4 questions that were thrown away, and planned a sitting without knowing
  // which questions the finish would draft from.
  test("a source with its prequestions sends them and is asked for no new ones; a first run still needs two", async () => {
    const lib = await tempLibrary();
    const id = (await createItem(lib, { type: "article", title: "Forecasts", body: "Exponentials surprise us." })).meta.id;
    const a = addHighlight(findItem(lib, id), { exact: "Exponentials surprise us.", intent: "card" });
    fakeClaude([enrichOut([]), enrichOut(["Why do forecasts miss?", "What misleads us?"], [draft(a.id)])]);
    await enrichItem(lib, id);
    expect(calls()).toBe(2); // none at all is sent back
    const sent = (n: number) => JSON.parse(inputOf(n).slice(inputOf(n).indexOf("{"), inputOf(n).lastIndexOf("}") + 1));
    expect(sent(0).prequestions).toEqual([]);
    await setItemStatus(lib, id, "reading");
    await setNotes(lib, id, "Straight lines fool me.");
    fakeClaude([enrichOut([])]);
    await enrichItem(lib, id);
    expect(calls()).toBe(1);
    expect(sent(2).prequestions).toEqual(["Why do forecasts miss?", "What misleads us?"]);
    expect(findItem(lib, id).meta.prequestions!.map((p) => p.q)).toEqual(["Why do forecasts miss?", "What misleads us?"]);
  });

  test("D118: more plain-only drafts than the cap are refused", async () => {
    const lib = await tempLibrary();
    const id = (await createItem(lib, { type: "article", title: "Six", body: "A one. B two. C three. D four. E five. F six." })).meta.id;
    await updateItemMeta(lib, id, (m) => ({ ...m, enriched_at: "2026-10-25T00:00:00Z" }));
    const ids = ["A one.", "B two.", "C three.", "D four.", "E five.", "F six."].map((t) => addHighlight(findItem(lib, id), { exact: t, intent: "keep" }).id);
    await setItemStatus(lib, id, "done");
    fakeClaude([enrichOut(["Q1?", "Q2?"], ids.map(draft)), enrichOut(["Q1?", "Q2?"], ids.slice(0, 2).map(draft))]);
    await enrichItem(lib, id);
    expect(readFileSync(join(binDir, "args.jsonl"), "utf8").split("\n")[1]).toContain("at most 5 drafts from plain highlights alone");
    expect(listCards(lib)).toHaveLength(2);
    expect(findItem(lib, id).meta.planned).toHaveLength(6);
  });

  test("D173: a Light source drafts at most 2 cards from plain highlights; archived skills aren't offered", async () => {
    const lib = await tempLibrary();
    const gtm = await addSkill(lib, "Go-to-market"); // new skills start Light
    await archiveSkill(lib, "habits", true);
    const id = (await createItem(lib, { type: "article", title: "Four", body: "A one. B two. C three. D four.", skills: [gtm.id] })).meta.id;
    await updateItemMeta(lib, id, (m) => ({ ...m, enriched_at: "2026-10-25T00:00:00Z" }));
    const ids = ["A one.", "B two.", "C three.", "D four."].map((t) => addHighlight(findItem(lib, id), { exact: t, intent: "keep" }).id);
    await setItemStatus(lib, id, "done");
    const out = (ds: object[]) => ({ ...enrichOut(["Q1?", "Q2?"], ds), skills: [gtm.id] });
    fakeClaude([out(ids.slice(0, 3).map(draft)), out(ids.slice(0, 2).map(draft))]);
    await enrichItem(lib, id);
    const lines = readFileSync(join(binDir, "args.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l) as string[]);
    const sent = JSON.parse(lines[0]![1]!.slice(lines[0]![1]!.indexOf("{"), lines[0]![1]!.lastIndexOf("}") + 1));
    expect(sent.plain_cap).toBe(2);
    expect(sent.skills.map((s: { id: string }) => s.id)).not.toContain("habits");
    expect(lines[1]!.join(" ")).toContain("at most 2 drafts from plain highlights alone");
    expect(listCards(lib)).toHaveLength(2);
  });

  test("enrich matches a new source to his open questions only with a quote it can find (D75)", async () => {
    const lib = await tempLibrary();
    const { annotation: q1 } = await addSnippet(lib, { text: "Do agents choose their own tools?", intent: "question", skills: ["ai"] });
    const { annotation: q2 } = await addSnippet(lib, { text: "Are workflows cheaper?", intent: "question", skills: ["ai"] });
    for (const id of [q1.item, q2.item]) await updateItemMeta(lib, id, (m) => ({ ...m, enriched_at: "2026-10-25T00:00:00Z" }));
    const { item } = await addSnippet(lib, { text: "Workflows follow predefined code paths. Agents direct their own tool use.", skills: ["ai"] });
    fakeClaude([{ ...enrichOut(["Q1?", "Q2?"]), question_matches: [{ question: q1.id, quote: "Agents direct their own tool use." }, { question: q2.id, quote: "Workflows cost half as much." }] }]);
    await enrichItem(lib, item.meta.id);
    const input = JSON.stringify(readFileSync(join(binDir, "args.jsonl"), "utf8"));
    expect(input).toContain(q1.id);
    expect(findItem(lib, item.meta.id).meta.question_matches).toEqual([{ question: q1.id, quote: "Agents direct their own tool use.", start: 40 }]);
  });

  test("a question typed in the note of a passage marked Question is what the AI is asked, with the passage beside it", async () => {
    const lib = await tempLibrary();
    const { meta: { id } } = await createItem(lib, { type: "article", title: "Greedy", skills: ["ai"], body: "Sort by lambda x: 1 over the cost. A greedy algorithm takes the best item first." });
    await updateItemMeta(lib, id, (m) => ({ ...m, enriched_at: "2026-10-25T00:00:00Z" }));
    const mark = (exact: string, marks: ("card" | "question")[], note: string) => {
      const item = findItem(lib, id);
      return reviseAnnotation(item, addHighlight(item, { exact, intent: "question" }), { marks, note });
    };
    const q = mark("lambda x: 1 over the cost", ["question"], "Why 1/cost?");
    const k = mark("takes the best item first", ["card", "question"], "The core of it"); // a Key point's note is no question
    const { item } = await addSnippet(lib, { text: "Agents direct their own tool use.", skills: ["ai"] });
    fakeClaude([enrichOut(["Q1?", "Q2?"]), { sources: [1, 2, 3].map((n) => ({ title: `S${n}`, url: `https://example.com/${n}`, site: "Ex", type: "article", why: "w" })) }, enrichOut([], [draft(q.id), draft(k.id)])]);
    await enrichItem(lib, item.meta.id);
    await research(lib, q.id);
    reviseAnnotation(findItem(lib, id), findAnnotation(lib, q.id).annotation, { questionStatus: "done", card: true, answers: [{ ts: q.ts, text: "Cheapest first." }] });
    await enrichItem(lib, id);
    const [matched, researched, drafted] = readFileSync(join(binDir, "args.jsonl"), "utf8").trim().split("\n").map((l) => (JSON.parse(l) as string[]).join("\n"));
    expect(matched).toMatch(/"question": "Why 1\/cost\?",\s+"passage": "lambda x: 1 over the cost"/);
    expect(matched).toMatch(/"question": "takes the best item first",\s+"passage": null/);
    expect(researched).toContain(`"note": "Why 1/cost?"`);
    expect(drafted).toContain(`"note": "Why 1/cost?"`);
  });

  test("Answered + card: enrich drafts one card from his answer", async () => {
    const lib = await tempLibrary();
    const { item, annotation: q } = await addSnippet(lib, { text: "Why space practice?", intent: "question" });
    await updateItemMeta(lib, item.meta.id, (m) => ({ ...m, enriched_at: "2026-10-25T00:00:00Z" }));
    const fresh = findItem(lib, item.meta.id);
    reviseAnnotation(fresh, q, { status: "done", card: true, answers: [{ ts: "2026-10-25T01:00:00Z", text: "Forgetting a little makes recall stronger." }] });
    fakeClaude([enrichOut(["Q1?", "Q2?"], [{ ...draft(q.id), question: "In learning, why space practice?", answer: "Forgetting a little makes recall stronger." }])]);
    await enrichItem(lib, item.meta.id);
    expect(readFileSync(join(binDir, "args.jsonl"), "utf8")).toContain("Forgetting a little makes recall stronger.");
    expect(listCards(lib).map((c) => [c.meta.annotation, c.answer])).toEqual([[q.id, "Forgetting a little makes recall stronger."]]);
  });

  test("Card here: a typed line is drafted from the whole source and keeps only quotes found in it; none at all is retried", async () => {
    const lib = await tempLibrary();
    const text = "The first reason is security. The second reason is modularity. The third reason is that language doesn't matter. Now let's code.";
    const { item } = await addSnippet(lib, { text });
    await updateItemMeta(lib, item.meta.id, (m) => ({ ...m, enriched_at: "2026-10-25T00:00:00Z" }));
    const p = addPoint(findItem(lib, item.meta.id), { at: text.indexOf("code"), note: "The 3 benefits of an API", intent: "card" });
    const pointDraft = (evidence: string[]) => ({ ...draft(p.id), kind: "prompt", content_type: "concept", question: "In web development, what are the three benefits of an API?", answer: "Security, modularity, language independence.", rubric: ["Security", "Modularity", "Language independence"], evidence });
    fakeClaude([
      enrichOut(["Q1?", "Q2?"], [pointDraft(["Invented sentence."])]),
      enrichOut(["Q1?", "Q2?"], [pointDraft(["The first reason is security.", "The second reason is modularity.", "Made up."])]),
    ]);
    await enrichItem(lib, item.meta.id);
    expect(calls()).toBe(2);
    const sent = readFileSync(join(binDir, "args.jsonl"), "utf8");
    expect(sent).toMatch(/point.{0,12}true/);
    const [c] = listCards(lib);
    expect(c!.meta.annotation).toBe(p.id);
    expect(c!.meta.evidence!.map((e) => e.exact)).toEqual(["The first reason is security.", "The second reason is modularity."]);
    expect(text.slice(c!.meta.evidence![1]!.start, c!.meta.evidence![1]!.end)).toBe("The second reason is modularity.");
    expect(lookedAt()).toBe(""); // his own words: the second look has only the source to judge them by
  });

  test("one combined passage sends the requested answer, without turning a plan into an answer or adding a second exercise", async () => {
    const lib = await tempLibrary();
    const item = await addText(lib, "# Agents\n\nAgents direct their own tool use.");
    const a = addHighlight(item, { exact: "Agents direct their own tool use.", intent: "card" });
    const changed = reviseAnnotation(item, a, {
      marks: ["card", "question", "apply"], questionStatus: "done", questionText: "Who chooses the tool?",
      card: true, answers: [{ ts: a.ts, text: "The model makes the choice." }],
      plan: "Try a secret demo.", note: "Different thought.", reflection: "Worked in rehearsal.",
    });
    fakeClaude([enrichOut(["Q1?", "Q2?"], [draft(a.id)])]);
    expect((await enrichItem(lib, item.meta.id)).cards).toHaveLength(1);
    const input = readFileSync(join(binDir, "args.jsonl"), "utf8");
    expect(input).toContain("Who chooses the tool?");
    expect(input).toContain("The model makes the choice.");
    expect(input).not.toContain("secret demo");
    reviseAnnotation(item, changed, { marks: ["question", "apply"], intent: "question", card: false });
    const fresh = findItem(lib, item.meta.id);
    expect(pendingHighlights(fresh, []).map((x) => x.id)).toEqual([a.id]); // still eligible through the try
    expect(pendingHighlights(fresh, listCards(lib))).toEqual([]);
  });

  test("an answered question whose idea an exercise of its source already asks joins that one, and gets no second", async () => {
    const lib = await tempLibrary();
    const item = await addText(lib, "# Agents\n\nAgents direct their own tool use. Workflows follow fixed paths.");
    const q = "A team wants a script whose steps never change. Which of the two do they need?";
    const has = writeNewCard(lib, { kind: "prompt", item: item.meta.id, skills: [], topics: [], content_type: "concept", question: q, answer: "A workflow.", rubric: ["A workflow", "Its path is fixed"] });
    const [a, b] = [["Agents direct their own tool use.", "When is an agent too much?"], ["Workflows follow fixed paths.", "What if its steps never change?"]].map(([exact, note]) => {
      const h = addHighlight(item, { exact: exact!, intent: "question", note });
      reviseAnnotation(item, h, { questionStatus: "done", card: true, answers: [{ ts: h.ts, text: "When the steps never change." }] });
      return h;
    }) as [Annotation, Annotation];
    const asks = (h: Annotation) => ({ prequestion: null, annotation: h.id, exercise: q });
    fakeClaude([
      { ...enrichOut(["Q1?", "Q2?"], [draft(a.id)]), already_asked: [asks(a), asks(b)] }, // both a draft and a match: sent back
      { ...enrichOut(["Q1?", "Q2?"], []), already_asked: [asks(a), asks(b)] },
    ]);
    expect((await enrichItem(lib, item.meta.id)).cards).toEqual([]);
    expect(calls()).toBe(2);
    expect(listCards(lib).map((c) => [c.meta.id, c.meta.also])).toEqual([[has.meta.id, [a.id, b.id]]]);
    expect(needsEnrich(findItem(lib, item.meta.id), listCards(lib))).toBe(false); // nor the next day
  });

  test("an answered question joins its own source's exercise, though another source of the skill asks it word for word", async () => {
    const lib = await tempLibrary();
    const item = await addText(lib, "# Agents\n\nAgents direct their own tool use. Workflows follow fixed paths.", { skills: ["ai"] });
    const other = await addText(lib, "# Robots\n\nWorkflows follow fixed paths too.", { skills: ["ai"] });
    const q = "A team wants a script whose steps never change. Which of the two do they need?";
    const [has] = [item, other].map((i) => writeNewCard(lib, { kind: "prompt", item: i.meta.id, skills: ["ai"], topics: [], content_type: "concept", question: q, answer: "A workflow.", rubric: ["A workflow", "Its path is fixed"] }));
    const h = addHighlight(item, { exact: "Workflows follow fixed paths.", intent: "question", note: "When is an agent too much?" });
    reviseAnnotation(item, h, { questionStatus: "done", card: true, answers: [{ ts: h.ts, text: "When the steps never change." }] });
    // One only the other source asks is sent back, with this one's own named.
    writeNewCard(lib, { kind: "prompt", item: other.meta.id, skills: ["ai"], topics: [], content_type: "concept", question: "What do robots follow?", answer: "Paths.", rubric: ["Paths", "Fixed ones"] });
    fakeClaude([{ ...enrichOut(["Q1?", "Q2?"], []), already_asked: [{ prequestion: null, annotation: h.id, exercise: "What do robots follow?" }] }, { ...enrichOut(["Q1?", "Q2?"], []), already_asked: [h, h].map(({ id }) => ({ prequestion: null, annotation: id, exercise: q })) }]); // said twice, joined once
    await enrichItem(lib, item.meta.id);
    expect(listCards(lib).filter((c) => c.meta.also?.length).map((c) => [c.meta.id, c.meta.also])).toEqual([[has!.meta.id, [h.id]]]);
  });

  test.each(["timestamp", "content"])("a synced revision with the same number and different %s invalidates a late exercise", async (change) => {
    const lib = await tempLibrary();
    const item = await addText(lib, "# Agents\n\nAgents direct their own tool use.");
    const a = addHighlight(item, { exact: "Agents direct their own tool use.", intent: "card" });
    fakeClaude([enrichOut(["Q1?", "Q2?"], [draft(a.id)])]);
    const winner = change === "timestamp" ? { ...a, ts: "2099-01-01T00:00:00Z" } : { ...a, note: "Different emphasis" };
    writeFileSync(join(binDir, "while.js"), `
      const { deviceLog, appendJsonl } = require(${JSON.stringify(join(import.meta.dir, "../src/fsutil.ts"))});
      appendJsonl(deviceLog(${JSON.stringify(join(item.dir, "annotations.jsonl"))}), ${JSON.stringify(winner)});
    `);
    await enrichItem(lib, item.meta.id);
    expect(readAnnotations(item)[0]?.ts).toBe(winner.ts);
    expect(readAnnotations(item)[0]?.note).toBe(winner.note);
    expect(listCards(lib)).toHaveLength(0);
  });

  test("turning off Key point while drafting drops the late exercise, keeping the passage", async () => {
    const lib = await tempLibrary();
    const item = await addText(lib, "# Agents\n\nAgents direct their own tool use.");
    const a = addHighlight(item, { exact: "Agents direct their own tool use.", intent: "card" });
    fakeClaude([enrichOut(["Q1?", "Q2?"], [draft(a.id)])]);
    writeFileSync(join(binDir, "while.js"), `
      const { findItem } = require(${JSON.stringify(join(import.meta.dir, "../src/items.ts"))});
      const { reviseAnnotation } = require(${JSON.stringify(join(import.meta.dir, "../src/annotations.ts"))});
      reviseAnnotation(findItem(${JSON.stringify(lib)}, ${JSON.stringify(item.meta.id)}), ${JSON.stringify(a)}, { intent: "question", marks: ["question"] });
    `);
    await enrichItem(lib, item.meta.id);
    expect(readAnnotations(findItem(lib, item.meta.id))[0]?.intent).toBe("question");
    expect(listCards(lib)).toHaveLength(0);
  });

  for (const deleted of ["primary", "grouped"]) test(`enrich skips a draft whose ${deleted} highlight was deleted while AI replied`, async () => {
    const lib = await tempLibrary();
    const item = await addText(lib, "# Agents\n\nAgents direct their own tool use. Workflows follow predefined paths.");
    const primary = addHighlight(item, { exact: "Agents direct their own tool use.", intent: "card" });
    const grouped = addHighlight(item, { exact: "Workflows follow predefined paths.", intent: "card" });
    fakeClaude([enrichOut(["Q1?", "Q2?"], [{ ...draft(primary.id), also: [grouped.id] }])]);
    writeFileSync(join(binDir, "while.js"), `
      const { findItem } = require(${JSON.stringify(join(import.meta.dir, "../src/items.ts"))});
      const { reviseAnnotation } = require(${JSON.stringify(join(import.meta.dir, "../src/annotations.ts"))});
      reviseAnnotation(findItem(${JSON.stringify(lib)}, ${JSON.stringify(item.meta.id)}), ${JSON.stringify(deleted === "primary" ? primary : grouped)}, { status: "deleted" });
    `);
    await enrichItem(lib, item.meta.id);
    expect(readAnnotations(findItem(lib, item.meta.id))).toHaveLength(1);
    expect(listCards(lib)).toHaveLength(0);
  });

  test("enrich keeps prequestion attempts and recall; never regenerates attempted prequestions", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Workflows follow predefined code paths. Agents direct their own tool use." });
    fakeClaude([enrichOut(["Q1?", "Q2?"])]);
    await enrichItem(lib, item.meta.id);
    await setPrequestionAttempt(lib, item.meta.id, 1, { before: "no idea" });
    await setPrequestionAttempt(lib, item.meta.id, 2, { after: "fixed paths" });
    await setRecall(lib, item.meta.id, "agents choose");
    const expected = [{ q: "Q1?", before: "no idea" }, { q: "Q2?", after: "fixed paths" }];
    // later run drafting from a new Card highlight
    const key = addHighlight(findItem(lib, item.meta.id), { exact: "Agents direct their own tool use.", intent: "card" });
    fakeClaude([enrichOut(["NEW1?", "NEW2?"], [draft(key.id)]), enrichOut(["NEW3?", "NEW4?"])]);
    expect((await enrichItem(lib, item.meta.id)).prequestions).toEqual(["Q1?", "Q2?"]);
    expect(findItem(lib, item.meta.id).meta.prequestions).toEqual(expected);
    expect(findItem(lib, item.meta.id).meta.recall?.text).toBe("agents choose");
    // a forced first run (enriched_at cleared) still keeps attempted prequestions
    await updateItemMeta(lib, item.meta.id, (m) => ({ ...m, enriched_at: undefined }));
    await enrichItem(lib, item.meta.id);
    expect(findItem(lib, item.meta.id).meta.prequestions).toEqual(expected);
    expect(calls()).toBe(2);
  });

  test("recall feedback: needs recall or after-answers; stores feedback with ai stamp", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Workflows follow predefined code paths. Agents direct their own tool use." });
    const id = item.meta.id;
    await updateItemMeta(lib, id, (m) => ({ ...m, prequestions: [{ q: "Q1?" }, { q: "Q2?" }, { q: "Q3?" }] }));
    await setPrequestionAttempt(lib, id, 1, { before: "no idea" });
    await expect(recallFeedback(lib, id)).rejects.toThrow(/nothing to give feedback on/);
    await setPrequestionAttempt(lib, id, 2, { after: "agents pick tools" });
    await setRecall(lib, id, "Workflows are fixed.");
    const out = { feedback: "You have the workflow half right.", questions: [{ n: 1, feedback: "Now you know." }, { n: 2, feedback: "Right." }], missed: ["Agents direct their own process."], section_lines: null };
    fakeClaude([{ ...out, questions: [{ n: 3, feedback: "unanswered" }] }, out]);
    const r = await recallFeedback(lib, id);
    expect(calls()).toBe(2); // n=3 was unanswered → retried
    const ai = { vendor: "claude", model: "claude-fake-1", prompt_version: "recall-feedback@4" };
    expect(r).toEqual({ item: id, ...out, ai });
    const input = JSON.parse(readFileSync(join(binDir, "args.jsonl"), "utf8").split("\n")[0]!)[1] as string;
    expect(input).toContain('"recall": "Workflows are fixed."');
    expect(input).toContain('"after": "agents pick tools"');
    expect(input).toContain(item.docPath);
    const meta = findItem(lib, id).meta;
    expect(meta.recall).toMatchObject({ text: "Workflows are fixed.", feedback: { ...out, ai } });
    await setRecall(lib, id, "Rewritten.");
    expect(findItem(lib, id).meta.recall?.feedback).toBeUndefined();
  });

  test("a deleted highlight never produces a draft; its existing card stays", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Workflows follow predefined code paths. Agents direct their own tool use." });
    const it = findItem(lib, item.meta.id);
    const kept = addHighlight(it, { exact: "Agents direct their own tool use.", intent: "card" });
    const gone = addHighlight(it, { exact: "Workflows follow predefined code paths.", intent: "card" });
    reviseAnnotation(it, findAnnotation(lib, gone.id).annotation, { status: "deleted" });
    expect(pendingHighlights(findItem(lib, item.meta.id), []).map((a) => a.id)).toEqual([kept.id]);
    fakeClaude([enrichOut(["Q1?", "Q2?"], [draft(kept.id)])]);
    await enrichItem(lib, item.meta.id);
    expect(listCards(lib).map((c) => c.meta.annotation)).toEqual([kept.id]);
    // deleting a drafted highlight leaves its card alone and does not re-trigger enrich
    reviseAnnotation(it, findAnnotation(lib, kept.id).annotation, { status: "deleted" });
    expect((await enrichItem(lib, item.meta.id)).skipped).toBeDefined();
    expect(listCards(lib)).toHaveLength(1);
    expect(calls()).toBe(1);
  });

  test("a source the AI twice names no skill for keeps its questions, filed under none (F805)", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "This note was dragged in from a Finder window. It says nothing else." });
    const none = { ...enrichOut(["Q1?", "Q2?"]), skills: [], suggested_skill: null };
    fakeClaude([none, none]);
    await enrichItem(lib, item.meta.id);
    const { meta } = findItem(lib, item.meta.id);
    expect(meta.prequestions?.map((p) => p.q)).toEqual(["Q1?", "Q2?"]);
    expect(meta.skills).toEqual([]);
    expect(meta.suggested_skill).toBeUndefined();
  });

  test("enrich suggests a missing skill instead of forcing one; accepting creates it and files item and cards", async () => {
    const lib = await tempLibrary();
    const web = (text: string) => addSnippet(lib, { text });
    const { item } = await web("Browsers send HTTP requests to servers. DNS turns names into addresses.");
    const hl = addHighlight(findItem(lib, item.meta.id), { exact: "DNS turns names into addresses.", intent: "card" });
    const suggestion = { name: "Web Development", hook: "Build and ship things on the web" };
    fakeClaude([
      { ...enrichOut(["Q1?", "Q2?"], [draft(hl.id)]), skills: [], suggested_skill: suggestion },
      { ...enrichOut(["Q1?", "Q2?"]), skills: [], suggested_skill: { name: "web development", hook: "" } },
      { ...enrichOut(["Q1?", "Q2?"]), skills: [], suggested_skill: { name: "ai", hook: "" } },
    ]);
    await enrichItem(lib, item.meta.id);
    expect(findItem(lib, item.meta.id).meta).toMatchObject({ skills: [], suggested_skill: suggestion });
    const second = (await web("HTTP status codes say what went wrong.")).item;
    await enrichItem(lib, second.meta.id);

    const r = await acceptSuggestedSkill(lib, item.meta.id);
    expect(r.created).toBe(true);
    expect(r.skill).toEqual({ id: "web-development", name: "Web Development", priority: "P3", hook: suggestion.hook });
    expect(loadSkills(lib).skills.at(-1)).toEqual(r.skill);
    expect(readFileSync(join(lib.root, "skills.yaml"), "utf8")).toContain("# Skills (D25)");
    expect(findItem(lib, item.meta.id).meta.suggested_skill).toBeUndefined();
    expect(findItem(lib, item.meta.id).meta.skills).toEqual(["web-development"]);
    expect(listCards(lib)[0]!.meta.skills).toEqual(["web-development"]);
    expect(readTopic(lib, "agent-workflows")!.meta.skills).toEqual(["web-development"]);

    // the same suggestion on another item, made before the skill existed, reuses it
    const again = await acceptSuggestedSkill(lib, second.meta.id);
    expect(again.created).toBe(false);
    expect(loadSkills(lib).skills.filter((s) => s.id === "web-development")).toHaveLength(1);

    // once a skill exists, a suggestion naming it (or any existing skill) is filed under it directly
    const third = (await web("Agents call tools.")).item;
    await enrichItem(lib, third.meta.id);
    expect(findItem(lib, third.meta.id).meta).toMatchObject({ skills: ["ai"] });
    expect(findItem(lib, third.meta.id).meta.suggested_skill).toBeUndefined();
  });

  test("dismissing a suggested skill clears it; accept then fails", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Index funds track a market." });
    fakeClaude([{ ...enrichOut(["Q1?", "Q2?"]), skills: [], suggested_skill: { name: "Personal Finance", hook: "" } }]);
    await enrichItem(lib, item.meta.id);
    await dismissSuggestedSkill(lib, item.meta.id);
    expect(findItem(lib, item.meta.id).meta.suggested_skill).toBeUndefined();
    await expect(acceptSuggestedSkill(lib, item.meta.id)).rejects.toThrow(/no suggested skill/);
  });

  test("Undo takes back a dismiss or an accept exactly, so Accept works again", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Index funds track a market. Fees compound." });
    const hl = addHighlight(findItem(lib, item.meta.id), { exact: "Fees compound.", intent: "card" });
    const suggestion = { name: "Personal Finance", hook: "Money that lasts" };
    fakeClaude([{ ...enrichOut(["Q1?", "Q2?"], [draft(hl.id)]), skills: [], suggested_skill: suggestion }]);
    await enrichItem(lib, item.meta.id);
    const topic = findItem(lib, item.meta.id).meta.topics[0]!;
    const skillsBefore = loadSkills(lib).skills.map((k) => k.id);
    await dismissSuggestedSkill(lib, item.meta.id);
    await undoSuggestedSkill(lib, item.meta.id, { suggestion });
    expect(findItem(lib, item.meta.id).meta.suggested_skill).toEqual(suggestion);

    // An accept that made the skill: undo takes it off the source, its cards and topics, and deletes it.
    const r = await acceptSuggestedSkill(lib, item.meta.id);
    expect(r.undo).toMatchObject({ skill: "personal-finance", created: true, filed: true, topics: [topic] });
    expect(r.undo.cards).toHaveLength(1);
    await undoSuggestedSkill(lib, item.meta.id, r.undo);
    expect(findItem(lib, item.meta.id).meta).toMatchObject({ skills: [], suggested_skill: suggestion });
    expect(listCards(lib)[0]!.meta.skills).toEqual([]);
    expect(readTopic(lib, topic)!.meta.skills).not.toContain("personal-finance");
    expect(loadSkills(lib).skills.map((k) => k.id)).toEqual(skillsBefore);

    // Filed elsewhere since the accept: the skill stays for that; only what the accept filed comes off.
    const again = await acceptSuggestedSkill(lib, item.meta.id);
    const other = (await addSnippet(lib, { text: "Budgets plan spending." })).item;
    await fileItemSkills(lib, other.meta.id, ["personal-finance"]);
    await undoSuggestedSkill(lib, item.meta.id, again.undo);
    expect(findItem(lib, item.meta.id).meta.skills).toEqual([]);
    expect(loadSkills(lib).skills.some((k) => k.id === "personal-finance")).toBe(true);

    // Into a skill that exists: the skill stays; the source comes off it.
    const into = await acceptSuggestedSkill(lib, item.meta.id);
    expect(into.undo).toMatchObject({ created: false, filed: true });
    await undoSuggestedSkill(lib, item.meta.id, into.undo);
    expect(findItem(lib, item.meta.id).meta).toMatchObject({ skills: [], suggested_skill: suggestion });
    expect(loadSkills(lib).skills.some((k) => k.id === "personal-finance")).toBe(true);
    await expect(undoSuggestedSkill(lib, item.meta.id, { suggestion: { name: "  " } })).rejects.toThrow(/name/);
  });

  const inputOf = (call: number) => JSON.parse(readFileSync(join(binDir, "args.jsonl"), "utf8").split("\n")[call]!)[1] as string;
  const noteDraft = (question: string) => ({ annotation: null, from_notes: true, prequestion: null, kind: "prompt", content_type: "concept", question, answer: "Agents choose steps; workflows follow fixed paths.", rubric: ["Agent chooses", "Workflow fixed"], topics: [] });

  test("a note stays to draft when one of the source's exercises can't be read, and the retry makes its exercise", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Workflows follow predefined code paths. Agents direct their own tool use." });
    const id = item.meta.id;
    await setNotes(lib, id, "Workflows are trains, agents are drivers.");
    const had = writeNewCard(lib, { kind: "card", item: id, skills: [], topics: [], content_type: "fact", question: "What do agents direct?", answer: "Their own tool use.", rubric: [] });
    // Finder's copy is here, and iCloud still has the original.
    const waiting = join(lib.root, "cards", `.${had.meta.id}.md.icloud`);
    copyFileSync(had.path, had.path.replace(/\.md$/, " 2.md"));
    renameSync(had.path, waiting);
    fakeClaude([enrichOut(["Q1?", "Q2?"], [noteDraft("Explain it with trains.")]), enrichOut(["Q1?", "Q2?"], [noteDraft("Explain it with trains.")])]);
    await expect(enrichItem(lib, id)).rejects.toThrow();
    const left = findItem(lib, id).meta;
    expect([left.notes_drafted, left.enriched_at]).toEqual([undefined, undefined]);
    renameSync(waiting, had.path);
    expect((await enrichItem(lib, id)).cards.map((c) => c.from)).toEqual(["notes"]);
  });

  test("enrich drafts from changed My notes (from: notes), records notes_drafted, and allows a pair per highlight", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Workflows follow predefined code paths. Agents direct their own tool use." });
    const id = item.meta.id;
    const hl = addHighlight(findItem(lib, id), { exact: "Agents direct their own tool use.", intent: "card" });
    const notes = "My metaphor: workflows are trains, agents are drivers.";
    await setNotes(lib, id, notes);
    fakeClaude([
      enrichOut(["Q1?", "Q2?"], [draft(hl.id), { ...draft(hl.id), kind: "prompt", content_type: "concept", question: "Apply it", rubric: ["a", "b"] }, noteDraft("Explain agents vs workflows with a metaphor.")]),
      enrichOut(["NEW1?", "NEW2?"], [noteDraft("When would a driver beat a train in your work?")]),
    ]);
    await enrichItem(lib, id);
    expect(inputOf(0)).toContain(`"notes": ${JSON.stringify(notes)}`);
    expect(inputOf(0)).toContain('"notes_cards": []');
    const cards = listCards(lib);
    expect(cards.filter((c) => c.meta.annotation === hl.id)).toHaveLength(2);
    const fromNotes = cards.filter((c) => c.meta.from === "notes");
    expect(fromNotes).toHaveLength(1);
    expect(fromNotes[0]!.meta.annotation).toBeUndefined();
    expect(readFileSync(fromNotes[0]!.path, "utf8")).toContain("from: notes");
    expect(findItem(lib, id).meta.notes_drafted).toBe(sha256(notes));
    expect(needsEnrich(findItem(lib, id), listCards(lib))).toBe(false);
    expect((await enrichItem(lib, id)).skipped).toBeDefined();

    // changed notes make the item pending again; the rerun sees earlier note cards and keeps prequestions
    const changed = await appendNote(lib, id, "Drivers can take detours.", "Use and connections");
    expect(needsEnrich(findItem(lib, id), listCards(lib))).toBe(true);
    expect(pendingItems(lib).map((i) => i.meta.id)).toEqual([id]);
    const r = await enrichItem(lib, id);
    expect(inputOf(1)).toContain('"notes_cards": [\n    "Explain agents vs workflows with a metaphor."');
    expect(r.prequestions).toEqual(["Q1?", "Q2?"]);
    expect(r.cards).toEqual([expect.objectContaining({ from: "notes", question: "When would a driver beat a train in your work?" })]);
    expect(findItem(lib, id).meta.notes_drafted).toBe(sha256(changed.text));
    expect(pendingItems(lib)).toEqual([]);
    expect(calls()).toBe(2);
    expect(lookedAt()).toContain("Apply it");
    expect(lookedAt()).not.toContain("with a metaphor"); // his own words: the second look has only the source to judge them by
  });

  test("from_notes drafts with no notes sent are asked again, and a third draft per highlight is never saved", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Workflows follow predefined code paths. Agents direct their own tool use." });
    const hl = addHighlight(findItem(lib, item.meta.id), { exact: "Agents direct their own tool use.", intent: "card" });
    fakeClaude([enrichOut(["Q1?", "Q2?"], [noteDraft("x")]), enrichOut(["Q1?", "Q2?"], [draft(hl.id), draft(hl.id), draft(hl.id)])]);
    await enrichItem(lib, item.meta.id);
    const second = JSON.parse(readFileSync(join(binDir, "args.jsonl"), "utf8").trim().split("\n")[1]!) as string[];
    expect(second[1]).toContain("from_notes drafts are only allowed when `notes` is given");
    expect(inputOf(0)).toContain('"notes": null');
    expect(listCards(lib)).toHaveLength(2);
  });

  test("a draft with a blank question or a key point over two lines is asked again, never saved unreadable (F598)", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Workflows follow predefined code paths. Agents direct their own tool use." });
    const id = item.meta.id;
    await setNotes(lib, id, "Agents are drivers.");
    fakeClaude([enrichOut(["Q1?", "Q2?"], [noteDraft("   ")]), enrichOut(["Q1?", "Q2?"], [noteDraft("Why are agents drivers?")])]);
    const r = await enrichItem(lib, id);
    expect(listCards(lib).map((c) => c.question)).toEqual(["Why are agents drivers?"]);
    expect(r.cards.map((c) => c.question)).toEqual(["Why are agents drivers?"]);
    expect(calls()).toBe(2);

    await setNotes(lib, id, "Agents are drivers. Workflows are trains.");
    const twoLines = { ...noteDraft("Why are workflows trains?"), rubric: ["Fixed\npaths", "Predictable"] };
    fakeClaude([enrichOut(["Q1?", "Q2?"], [twoLines]), enrichOut(["Q1?", "Q2?"], [twoLines])]);
    await expect(enrichItem(lib, id)).rejects.toThrow(/one line/);
    expect(listCards(lib)).toHaveLength(1);
    // Nothing was drafted from the changed note, so it is still waiting to be.
    expect(needsEnrich(findItem(lib, id), listCards(lib))).toBe(true);
  });

  // Month rehearsal: Finish drafted a source while the day's catch-up, started as Home opened, sent the same request.
  test("a second enrich of a source waits for the one running, then has nothing left to ask", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Agents direct their own tool use." });
    const a = addHighlight(findItem(lib, item.meta.id), { exact: "Agents direct their own tool use.", intent: "card" });
    fakeClaude([enrichOut(["Q1?", "Q2?"], [draft(a.id)]), enrichOut(["Q1?", "Q2?"], [draft(a.id)])]);
    const [first, second] = await Promise.all([enrichItem(lib, item.meta.id), enrichItem(lib, item.meta.id)]);
    expect(calls()).toBe(1);
    expect(first.cards).toHaveLength(1);
    expect(second.skipped).toBeDefined();
    // It doesn't wait for one that never ends.
    addHighlight(findItem(lib, item.meta.id), { exact: "Agents", intent: "card" });
    await withLock(join(lib.root, ".ore", `enrich-${item.meta.id}.lock`), async () =>
      expect((await enrichItem(lib, item.meta.id, new Date(), 0)).skipped).toBe("still being drafted"));
    expect(calls()).toBe(1);
  });

  test("at its time limit an AI run ends, though something it started still holds its output open", async () => {
    const lib = await tempLibrary();
    writeFileSync(join(binDir, "claude"), `#!/bin/sh\n(sleep 6; touch ${join(binDir, "let-go")}) &\ntouch ${join(binDir, "started")}\nwait\n`);
    chmodSync(join(binDir, "claude"), 0o755);
    jest.useFakeTimers();
    try {
      const run = runAgent(lib, { prompt: "grade", input: {}, schema: z.object({}), cwd: lib.root }).catch((e: Error) => e.message);
      while (!existsSync(join(binDir, "started"))) await new Promise((go) => setImmediate(go));
      jest.advanceTimersByTime(15 * 60_000);
      expect(await run).toContain("took over 15 minutes and was stopped");
      expect(existsSync(join(binDir, "let-go"))).toBe(false);
    } finally {
      jest.useRealTimers();
    }
  });

  // Another device's enrich of the same source runs and saves while this one waits on the AI (on this one it would wait).
  const enrichMeanwhile = (lib: { root: string }, id: string) =>
    writeFileSync(join(binDir, "while.js"), `require("fs").rmSync(${JSON.stringify(join(lib.root, ".ore", `enrich-${id}.lock`))}, { force: true }); if (require("fs").readFileSync(${JSON.stringify(join(binDir, "count"))}, "utf8") === "1") require("child_process").execFileSync("bun", [${JSON.stringify(join(import.meta.dir, "../../cli/src/ore.ts"))}, "enrich", ${JSON.stringify(id)}], { env: { ...process.env, PATH: ${JSON.stringify(`${binDir}:${savedPath}`)}, ORE_AI: "claude", ORE_LIBRARY: ${JSON.stringify(lib.root)}, ORE_NO_ENRICH: "1" } });`);

  test("two enrich runs that overlap save a draft from the same note once (F599)", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Workflows follow predefined code paths. Agents direct their own tool use." });
    const id = item.meta.id;
    await setNotes(lib, id, "Agents are drivers.");
    fakeClaude([enrichOut(["Q1?", "Q2?"], [noteDraft("Why are agents drivers?")]), enrichOut(["Q1?", "Q2?"], [noteDraft("Why are agents drivers?")])]);
    enrichMeanwhile(lib, id);
    try {
      await enrichItem(lib, id);
    } finally {
      rmSync(join(binDir, "while.js"), { force: true });
    }
    expect(calls()).toBe(2);
    expect(listCards(lib).map((c) => c.question)).toEqual(["Why are agents drivers?"]);
  });

  test("two enrich runs that overlap save one draft for key points they group the other way round (F599)", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Workflows follow predefined code paths. Agents direct their own tool use." });
    const id = item.meta.id;
    const a = addHighlight(findItem(lib, id), { exact: "Workflows follow predefined code paths.", intent: "card" });
    const b = addHighlight(findItem(lib, id), { exact: "Agents direct their own tool use.", intent: "card" });
    fakeClaude([enrichOut(["Q1?", "Q2?"], [{ ...draft(a.id), also: [b.id] }]), enrichOut(["Q1?", "Q2?"], [{ ...draft(b.id), also: [a.id] }])]);
    enrichMeanwhile(lib, id);
    try {
      await enrichItem(lib, id);
    } finally {
      rmSync(join(binDir, "while.js"), { force: true });
    }
    expect(calls()).toBe(2);
    expect(listCards(lib).map((c) => [c.meta.annotation, c.meta.also])).toEqual([[b.id, [a.id]]]);
  });

  test("chapter recall feedback covers one chapter, no prequestions, stored in chapter_recalls", async () => {
    const lib = await tempLibrary();
    const book = await createItem(lib, { type: "epub", title: "Book", body: "<!-- chapter 1 -->\n\nOne idea.\n\n<!-- chapter 2 -->\n\nTwo ideas.\n\n<!-- chapter 3 -->\n\nThree.\n" });
    const id = book.meta.id;
    await updateItemMeta(lib, id, (m) => ({ ...m, prequestions: [{ q: "Q1?", after: "something" }] }));
    await expect(chapterRecallFeedback(lib, id, 2)).rejects.toThrow(/no recall for chapter 2/);
    await setChapterRecall(lib, id, 2, "Two ideas, roughly.");
    const out = { feedback: "You have both.", questions: [], missed: ["How the two connect."], section_lines: null };
    const file = readFileSync(book.docPath, "utf8").split("\n");
    const lines = { from: file.indexOf("<!-- chapter 2 -->") + 1, to: file.indexOf("<!-- chapter 3 -->") };
    expect(file.slice(lines.from - 1, lines.to).join("\n").trim()).toBe("<!-- chapter 2 -->\n\nTwo ideas.");
    fakeClaude([{ ...out, questions: [{ n: 1, feedback: "no" }] }, out]);
    const r = await chapterRecallFeedback(lib, id, 2);
    expect(calls()).toBe(2);
    const ai = { vendor: "claude", model: "claude-fake-1", prompt_version: "recall-feedback@4" };
    expect(r).toEqual({ item: id, chapter: 2, feedback: out.feedback, missed: out.missed, section_lines: null, ai });
    const input = inputOf(0);
    expect(input).toContain('"chapter": 2');
    expect(input).toContain('"prequestions": []');
    expect(input).toContain('"recall": "Two ideas, roughly."');
    expect(JSON.parse(input.slice(input.indexOf("{"), input.lastIndexOf("}") + 1)).chapter_lines).toEqual(lines);
    expect(findItem(lib, id).meta.chapter_recalls).toEqual([{ n: 2, text: "Two ideas, roughly.", at: expect.any(String), feedback: { feedback: out.feedback, missed: out.missed, section_lines: null, ai } }]);
    expect(findItem(lib, id).meta.recall).toBeUndefined();
  });
  const preqDraft = (n: number, question: string) => ({ annotation: null, from_notes: false, prequestion: n, kind: "prompt", content_type: "concept", question, answer: "Agents choose their steps.", rubric: ["Agent chooses steps", "Workflow is fixed"], topics: [] });

  test("prequestions become prompts once the item is done: one per prequestion, from: prequestion, missed ideas sent", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Workflows follow predefined code paths. Agents direct their own tool use." });
    const id = item.meta.id;
    fakeClaude([
      enrichOut(["Why do agents differ?", "When is a workflow better?"]),
      enrichOut(["X?", "Y?"], [preqDraft(1, "In LLM systems, why do agents differ from workflows?")]), // misses n=2 → retried
      enrichOut(["X?", "Y?"], [preqDraft(1, "In LLM systems, why do agents differ from workflows?"), preqDraft(2, "In LLM systems, when is a workflow better than an agent?")]),
    ]);
    await enrichItem(lib, id);
    // still reading: the prequestions are being answered, so nothing is drafted from them
    expect(pendingPrequestions(findItem(lib, id), listCards(lib))).toEqual([]);
    expect(needsEnrich(findItem(lib, id), listCards(lib))).toBe(false);
    expect((await enrichItem(lib, id)).skipped).toBeDefined();
    expect(calls()).toBe(1);

    await setItemStatus(lib, id, "done");
    const ai = { vendor: "claude", model: "claude-fake-1", prompt_version: "recall-feedback@4" };
    await updateItemMeta(lib, id, (m) => ({ ...m, recall: { text: "agents", at: m.captured_at, feedback: { feedback: "ok", questions: [], missed: ["Workflows are predictable."], section_lines: null, ai } } }));
    expect(needsEnrich(findItem(lib, id), listCards(lib))).toBe(true);
    expect(pendingItems(lib).map((i) => i.meta.id)).toEqual([id]); // nightly catch-up picks up already-finished items
    const r = await enrichItem(lib, id);
    expect(calls()).toBe(3);
    const input = JSON.parse(inputOf(1).slice(inputOf(1).indexOf("{"), inputOf(1).lastIndexOf("}") + 1));
    expect(input.prequestions_to_draft).toEqual([{ n: 1, q: "Why do agents differ?" }, { n: 2, q: "When is a workflow better?" }]);
    expect(input.missed).toEqual(["Workflows are predictable."]);
    const retry = JSON.parse(readFileSync(join(binDir, "args.jsonl"), "utf8").trim().split("\n")[2]!) as string[];
    expect(retry[1]).toContain("exactly one prompt per number in prequestions_to_draft (1, 2); got 1");
    expect(r.prequestions).toEqual(["Why do agents differ?", "When is a workflow better?"]);
    expect(r.cards.map((c) => [c.from, c.prequestion, c.annotation])).toEqual([["prequestion", 1, undefined], ["prequestion", 2, undefined]]);
    const cards = listCards(lib);
    expect(cards.map((c) => c.meta)).toEqual([expect.objectContaining({ kind: "prompt", from: "prequestion", prequestion: 1 }), expect.objectContaining({ kind: "prompt", from: "prequestion", prequestion: 2 })]);
    expect(cards[0]!.meta.annotation).toBeUndefined();
    expect(readFileSync(cards[0]!.path, "utf8")).toContain("from: prequestion\nprequestion: 1");
    // once drafted, never again
    expect(needsEnrich(findItem(lib, id), listCards(lib))).toBe(false);
    expect((await enrichItem(lib, id)).skipped).toBeDefined();
    expect(calls()).toBe(3);
  });

  test("a finish writes no second exercise for an opening question that one he has already asks", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "There is more body text than anything else, so it decides how a page looks." });
    const id = item.meta.id;
    await updateItemMeta(lib, id, (m) => ({ ...m, status: "done" as const, enriched_at: m.captured_at, prequestions: [{ q: "Why work on the running text first?" }, { q: "Which choices decide how it looks?" }] }));
    const q = "You have half an hour for a handout. What do you work on first, and why?";
    const has = writeNewCard(lib, { kind: "prompt", item: id, skills: [], topics: [], content_type: "concept", question: q, answer: "The body text.", rubric: ["Body text first", "There is most of it"] });
    const second = [preqDraft(2, "In typography, which few choices decide how a page looks?")];
    fakeClaude([
      { ...enrichOut(["X?", "Y?"], second), already_asked: [{ prequestion: 1, exercise: "What do you work on first?" }] }, // not one he has: sent back
      { ...enrichOut(["X?", "Y?"], second), already_asked: [{ prequestion: 1, exercise: q }] },
    ]);
    const r = await enrichItem(lib, id);
    expect(calls()).toBe(2);
    expect(r.cards.map((c) => c.prequestion)).toEqual([2]);
    expect(r.all_asked).toBeUndefined(); // it drafted one
    expect(findItem(lib, id).meta.prequestions!.map((p) => [p.asked_by, p.skipped])).toEqual([[has.meta.id, undefined], [undefined, undefined]]);
    expect(needsEnrich(findItem(lib, id), listCards(lib))).toBe(false); // nor the next day
    const finished = findItem(lib, id);
    const pending = [{ n: 1, q: "Why work on the running text first?" }];
    const other = listCards(lib).filter((c) => c.meta.id !== has.meta.id);
    expect(pendingPrequestions(finished, other)).toEqual(pending);
    expect(pendingPrequestions(finished, [...other, { ...has, meta: { ...has.meta, state: "retired" } }])).toEqual(pending);
    expect(pendingPrequestions(finished, [...other, { ...has, question: "How wide is the margin?" }])).toEqual(pending);
    expect(finished.meta.prequestions![0]?.asked_ai).toEqual(r.ai);
    // Only a source with every question asked, and nothing else to draft, needs no exercise of its own.
    const both = { ...finished, meta: { ...finished.meta, prequestions: [finished.meta.prequestions![0]!] } };
    expect(allAsked(both, listCards(lib))).toBe(true);
    expect(allAsked(both, other)).toBe(false);
    expect(allAsked({ ...both, meta: { ...both.meta, prequestions: [...both.meta.prequestions, { q: "Later?", skipped: "past" }] } }, listCards(lib))).toBe(false);
  });

  test("an exercise edited during Finish leaves its opening question pending for the next run", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Agents choose their steps. Workflows follow fixed paths." });
    const id = item.meta.id;
    const q = "How do agents differ from workflows?";
    await updateItemMeta(lib, id, (m) => ({ ...m, status: "done" as const, enriched_at: m.captured_at, prequestions: [{ q }] }));
    const has = writeNewCard(lib, { kind: "card", item: id, skills: [], topics: [], content_type: "fact", question: q, answer: "Agents choose their steps.", rubric: [] });
    fakeClaude([{ ...enrichOut(["X?", "Y?"], []), already_asked: [{ prequestion: 1, exercise: q }] }]);
    writeFileSync(join(binDir, "while.js"), `
      const { findCard, writeCardContent } = require(${JSON.stringify(join(import.meta.dir, "../src/cards.ts"))});
      writeCardContent(findCard(${JSON.stringify(lib)}, ${JSON.stringify(has.meta.id)}), { question: "What is a tool?" });
    `);
    await enrichItem(lib, id);
    expect(findCard(lib, has.meta.id).question).toBe("What is a tool?");
    expect(findItem(lib, id).meta.prequestions).toEqual([{ q }]);
    expect(pendingPrequestions(findItem(lib, id), listCards(lib))).toEqual([{ n: 1, q }]);
    rmSync(join(binDir, "while.js"));
    fakeClaude([enrichOut(["X?", "Y?"], [preqDraft(1, "In LLM systems, why do agents differ from workflows?")])]);
    expect((await enrichItem(lib, id)).cards.map((c) => c.prequestion)).toEqual([1]);
    expect(needsEnrich(findItem(lib, id), listCards(lib))).toBe(false);
  });

  // Real-use round 7: an exercise drafted from a prequestion had no passage, so Review showed no quote after the
  // answer and Open in source went to wherever he last was in it (a video, 11:39 instead of 09:47).
  test("a prequestion's exercise keeps the passages its key points were found in", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Workflows follow predefined code paths. Agents direct their own tool use." });
    const id = item.meta.id;
    fakeClaude([enrichOut(["Why do agents differ?", "When is a workflow better?"]), enrichOut(["X?", "Y?"], [preqDraft(1, "In LLM systems, why do agents differ from workflows?"), preqDraft(2, "In LLM systems, when is a workflow better than an agent?")])]);
    await enrichItem(lib, id);
    const body = findItem(lib, id).body;
    const evidence = anchorEvidence(body, ["Agents direct their own tool use."]);
    expect(evidence).toHaveLength(1);
    await updatePrequestion(lib, id, 1, (p) => ({ ...p, points: [{ text: "Agents choose their steps", evidence }, { text: "Again, the same passage", evidence }] }));
    await setItemStatus(lib, id, "done");
    await enrichItem(lib, id);
    const [one, two] = listCards(lib);
    expect(one!.meta.evidence).toEqual(evidence);
    // No key points found yet for the second: it is drafted as before, with no passage.
    expect(two!.meta.evidence).toBeUndefined();
  });

  // The plan folds a highlight whose idea a prequestion already asks into that prequestion's prompt, so
  // the idea comes back once (eval:questions found it asked twice): the prompt keeps the highlight.
  test("a highlight folded into a prequestion's prompt is drafted, not drafted again", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Workflows follow predefined code paths. Agents direct their own tool use." });
    const id = item.meta.id;
    fakeClaude([enrichOut(["Why do agents differ?", "When is a workflow better?"])]);
    await enrichItem(lib, id);
    const key = addHighlight(findItem(lib, id), { exact: "Agents direct their own tool use.", intent: "card" });
    const plain = addHighlight(findItem(lib, id), { exact: "Workflows follow predefined code paths.", intent: "keep" });
    await setItemStatus(lib, id, "done");
    fakeClaude([enrichOut(["X?", "Y?"], [{ ...preqDraft(1, "In LLM systems, why do agents differ from workflows?"), also: [key.id, plain.id] }, preqDraft(2, "In LLM systems, when is a workflow better than an agent?")])]);
    await enrichItem(lib, id);
    const first = listCards(lib).find((c) => c.meta.prequestion === 1)!;
    expect(first.meta.also).toEqual([key.id, plain.id]);
    expect(pendingHighlights(findItem(lib, id), listCards(lib))).toEqual([]);
    expect(needsEnrich(findItem(lib, id), listCards(lib))).toBe(false);
  });

  // A mistyped id in `also` (eval:questions saw a whole enrich fail on one, twice) is dropped, not a failed run:
  // the key point it should have named is still checked for a draft.
  test("an unknown highlight id in also is dropped; an unknown annotation is never saved", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Workflows follow predefined code paths. Agents direct their own tool use." });
    const id = item.meta.id;
    fakeClaude([enrichOut(["Why do agents differ?", "When is a workflow better?"])]);
    await enrichItem(lib, id);
    const key = addHighlight(findItem(lib, id), { exact: "Agents direct their own tool use.", intent: "card" });
    fakeClaude([enrichOut(["X?", "Y?"], [{ ...draft(key.id), also: ["01NOPE"] }])]);
    await enrichItem(lib, id);
    expect(calls()).toBe(1);
    expect(listCards(lib)[0]!.meta.also).toBeUndefined();
    fakeClaude([enrichOut(["X?", "Y?"], [draft("01NOPE")]), enrichOut(["X?", "Y?"], [draft("01NOPE")])]);
    addHighlight(findItem(lib, id), { exact: "Workflows follow predefined code paths.", intent: "card" });
    await expect(enrichItem(lib, id)).rejects.toThrow(/unknown highlight ids: 01NOPE/);
  });

  test("a draft for nothing he marked is left out, and costs the source none of its questions", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Agents direct their own tool use. Workflows follow fixed paths." });
    const key = addHighlight(findItem(lib, item.meta.id), { exact: "Agents direct their own tool use.", intent: "card" });
    fakeClaude([enrichOut(["Why do agents differ?", "When is a workflow better?"], [draft(key.id), { ...draft(key.id), annotation: null, question: "What is a tool?" }])]);
    const r = await enrichItem(lib, item.meta.id);
    expect([calls(), r.prequestions.length, listCards(lib).map((c) => c.meta.annotation)]).toEqual([1, 2, [key.id]]);
  });

  // The question eval on the Mac: two of six sources got no questions, each for one bad draft in both answers.
  test("one bad draft in both answers costs a source only that draft, and what it was for is drafted by a later run", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Agents direct their own tool use. Workflows follow fixed paths. Tools have names." });
    const id = item.meta.id;
    const [good, bad, bare] = ["Agents direct their own tool use.", "Workflows follow fixed paths.", "Tools have names."].map((exact) => addHighlight(findItem(lib, id), { exact, intent: "card" }).id) as [string, string, string];
    await setNotes(lib, id, "Agents are drivers.");
    const broken = enrichOut(["Why do agents differ?", "When is a workflow better?"], [draft(good), draft("01NOPE"), { ...draft(bad), question: " " }, { ...noteDraft("Why drivers?"), rubric: ["One\ntwo", "Three"] }]);
    fakeClaude([broken, broken]);
    const r = await enrichItem(lib, id);
    expect([calls(), r.prequestions.length, listCards(lib).map((c) => c.meta.annotation)]).toEqual([2, 2, [good]]);
    expect(inputOf(1)).toContain("An exercise needs a question.");
    const left = findItem(lib, id);
    expect([pendingHighlights(left, listCards(lib)).map((a) => a.id), left.meta.notes_drafted]).toEqual([[bad, bare], undefined]);
    // A later run is sent only those, and one that saves nothing fails with its reason.
    const none = enrichOut([], [draft("01NOPE")]);
    fakeClaude([none, none]);
    await expect(enrichItem(lib, id)).rejects.toThrow(/unknown highlight ids: 01NOPE/);
    expect(inputOf(2)).not.toContain(good);
    // One good exercise from his notes is enough, a broken one beside it or not: it came again on every run.
    const half = enrichOut([], [draft(bad), draft(bare), noteDraft("Why drivers?"), noteDraft(" ")]);
    fakeClaude([half, half]);
    await enrichItem(lib, id);
    expect(needsEnrich(findItem(lib, id), listCards(lib))).toBe(false);
  });

  test("a prequestion or plain highlight whose draft was left out of a finish is neither skipped nor planned", async () => {
    const lib = await tempLibrary();
    const body = `# Agents\n\nAgents direct their own tool use. Workflows follow fixed paths.\n\n${"More on tools. ".repeat(60)}`;
    const id = (await createItem(lib, { type: "article", title: "Agents", body })).meta.id;
    await updateItemMeta(lib, id, (m) => ({ ...m, enriched_at: "2026-10-25T00:00:00Z", status: "done", reached: body.indexOf("More"), prequestions: [{ q: "Why agents?" }, { q: "Why workflows?" }] }));
    const [kept, lost] = ["Agents direct their own tool use.", "Workflows follow fixed paths."].map((exact) => addHighlight(findItem(lib, id), { exact, intent: "keep" }).id) as [string, string];
    const broken = enrichOut([], [preqDraft(1, "Why agents, in AI?"), preqDraft(1, "Why agents at all?"), { ...preqDraft(2, "Why workflows, in AI?"), kind: "card" }, draft(kept), { ...draft(lost), question: " " }]);
    fakeClaude([broken, broken]);
    await enrichItem(lib, id);
    const now = findItem(lib, id);
    expect([now.meta.planned, pendingPrequestions(now, listCards(lib)).map((p) => p.n)]).toEqual([[kept], [2]]);
    expect(listCards(lib).map((c) => c.question)).toEqual(["Why agents, in AI?", draft(kept).question]);
    // One under a mistyped id was some highlight's: none it may be is planned.
    const typo = enrichOut([], [preqDraft(2, "Why workflows, in AI?"), draft("01NOPE")]);
    fakeClaude([typo, typo]);
    await enrichItem(lib, id);
    expect(findItem(lib, id).meta.planned).toEqual([kept]);
  });

  test("a second answer's empty draft goes alone: the good one for the same question stays, and one he left unread is still skipped", async () => {
    const lib = await tempLibrary();
    const body = `# Agents\n\nAgents direct their own tool use. Workflows follow fixed paths.\n\n${"More on tools. ".repeat(60)}`;
    const id = (await createItem(lib, { type: "article", title: "Agents", body })).meta.id;
    await updateItemMeta(lib, id, (m) => ({ ...m, enriched_at: "2026-10-25T00:00:00Z", status: "done", reached: body.indexOf("More"), prequestions: [{ q: "Why agents?" }, { q: "Why workflows?" }] }));
    const broken = enrichOut([], [{ ...preqDraft(1, "Why agents, in AI?"), answer: "" }, preqDraft(1, "Why agents at all?")]);
    fakeClaude([broken, broken]);
    await enrichItem(lib, id);
    expect(listCards(lib).map((c) => c.question)).toEqual(["Why agents at all?"]);
    expect(findItem(lib, id).meta.prequestions![1]!.skipped).toBe("past");
  });

  test("a second answer that forgets a question, or misnames its number, leaves it waiting; one that ties it to a try keeps it", async () => {
    const lib = await tempLibrary();
    const body = `# Agents\n\nAgents direct their own tool use. Workflows follow fixed paths.\n\n${"More on tools. ".repeat(60)}`;
    const id = (await createItem(lib, { type: "article", title: "Agents", body })).meta.id;
    const start = body.indexOf("Agents direct");
    const read = [{ exact: "Agents direct their own tool use.", prefix: "", suffix: "", start, end: start + 33 }];
    await updateItemMeta(lib, id, (m) => ({ ...m, enriched_at: "2026-10-25T00:00:00Z", status: "done", reached: body.indexOf("More"), prequestions: [{ q: "Why agents?", points: [{ text: "They choose", evidence: read }] }, { q: "Why workflows?" }, { q: "Why tools?" }] }));
    const kept = addHighlight(findItem(lib, id), { exact: "Workflows follow fixed paths.", intent: "keep" }).id;
    const waits = () => pendingPrequestions(findItem(lib, id), listCards(lib)).map((p) => p.n);
    const forgot = { ...enrichOut([], [draft(kept)]), already_asked: [{ prequestion: 0, annotation: null, exercise: "Why?" }] };
    fakeClaude([forgot, forgot]);
    await enrichItem(lib, id);
    expect(waits()).toEqual([1, 2, 3]);
    const tried = addHighlight(findItem(lib, id), { exact: "Agents direct their own tool use.", intent: "apply", note: "at work" }).id;
    await markTried(lib, tried, { reflection: "It chose well." });
    const tie = enrichOut([], [{ ...preqDraft(1, "Why agents, in AI?"), also: [tried] }, preqDraft(1, "Why agents at all?")]);
    fakeClaude([tie, tie]);
    await enrichItem(lib, id);
    expect(listCards(lib).map((c) => c.question)).toContain("Why agents, in AI?");
  });

  test("a prequestion's draft before the item is done is never saved, and the prequestions are", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Workflows follow predefined code paths. Agents direct their own tool use." });
    fakeClaude([enrichOut(["Q1?", "Q2?"], [preqDraft(1, "x")]), enrichOut(["Q1?", "Q2?"], [preqDraft(1, "x")])]);
    expect((await enrichItem(lib, item.meta.id)).prequestions).toEqual(["Q1?", "Q2?"]);
    expect(inputOf(1)).toContain("exactly one prompt per number in prequestions_to_draft (none); got 1");
    expect(inputOf(0)).toContain('"prequestions_to_draft": []');
    expect(listCards(lib)).toEqual([]);
  });

  test("recall feedback judges section lines, stores section_lines; reserved headings are not section lines", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Workflows follow predefined code paths. Agents direct their own tool use." });
    const id = item.meta.id;
    await setNotes(lib, id, "## Workflows\n\nFixed paths, predictable.\n\n## Use and connections\n\nIn my course.");
    await setRecall(lib, id, "Workflows are fixed.");
    const out = { feedback: "Right.", questions: [], missed: [], section_lines: "Your line states the main idea in your words." };
    fakeClaude([{ ...out, section_lines: null }, out]);
    const r = await recallFeedback(lib, id);
    expect(calls()).toBe(2); // null with section lines given → retried
    const input = JSON.parse(inputOf(0).slice(inputOf(0).indexOf("{"), inputOf(0).lastIndexOf("}") + 1));
    expect(input.section_lines).toEqual([{ heading: "Workflows", text: "Fixed paths, predictable." }]);
    expect(r.section_lines).toBe(out.section_lines);
    expect(findItem(lib, id).meta.recall?.feedback?.section_lines).toBe(out.section_lines);
  });

  test("chapter recall feedback gets only that chapter's section lines", async () => {
    const lib = await tempLibrary();
    const body = "<!-- chapter 1 -->\n\n## Alpha basics\n\nOne idea.\n\n<!-- chapter 2 -->\n\n## Beta methods\n\nTwo ideas.\n";
    const id = (await createItem(lib, { type: "epub", title: "Book", body })).meta.id;
    await setNotes(lib, id, "## Alpha basics\n\nAlpha is one idea.\n\n## Beta methods\n\nBeta has two.");
    await setChapterRecall(lib, id, 2, "Two ideas.");
    const out = { feedback: "Yes.", questions: [], missed: [], section_lines: "Main idea, your words." };
    fakeClaude([out]);
    const r = await chapterRecallFeedback(lib, id, 2);
    const input = JSON.parse(inputOf(0).slice(inputOf(0).indexOf("{"), inputOf(0).lastIndexOf("}") + 1));
    expect(input.section_lines).toEqual([{ heading: "Beta methods", text: "Beta has two." }]);
    expect(r.section_lines).toBe(out.section_lines);
    expect(findItem(lib, id).meta.chapter_recalls?.[0]?.feedback?.section_lines).toBe(out.section_lines);
  });
});

describe("quiz check (D56)", () => {
  const body = "# Testing\n\nRetrieval changes the memory itself. Rereading feels **fluent** but fades.\n\nThe benefit grows with delay.\n";
  async function quizItem() {
    const lib = await tempLibrary();
    const id = (await createItem(lib, { type: "markdown", title: "Testing", body })).meta.id;
    await updateItemMeta(lib, id, (m) => ({ ...m, prequestions: [{ q: "Why test?" }, { q: "When does it pay off?" }] }));
    return { lib, id };
  }

  test("evidence anchors exact and Markdown-stripped quotes, drops invented ones and repeats", () => {
    const ev = anchorEvidence(body, ["Retrieval changes the memory itself.", "Rereading feels fluent but fades.", "Testing is fun.", "Retrieval changes the memory itself."]);
    expect(ev.map((e) => e.exact)).toEqual(["Retrieval changes the memory itself.", "Rereading feels **fluent** but fades."]);
    expect(body.slice(ev[0]!.start, ev[0]!.end)).toBe(ev[0]!.exact);
  });

  test("key points are written once per prequestion, with anchored passages and an AI stamp", async () => {
    const { lib, id } = await quizItem();
    fakeClaude([
      { questions: [{ n: 1, points: [{ text: "Retrieval strengthens memory", evidence: ["Retrieval changes the memory itself."] }, { text: "Rereading fades", evidence: ["Made up sentence."] }] }] },
      {
        questions: [
          { n: 1, points: [{ text: "Retrieval strengthens memory", evidence: ["Retrieval changes the memory itself."] }, { text: "Rereading fades", evidence: ["Made up sentence."] }] },
          { n: 2, points: [{ text: "After a delay", evidence: ["The benefit grows with delay."] }, { text: "Not at once", evidence: ["The benefit grows with delay."] }] },
        ],
      },
    ]);
    const r = await writeKeyPoints(lib, id);
    expect(calls()).toBe(2); // the first answer missed prequestion 2 and was retried
    const [p1, p2] = findItem(lib, id).meta.prequestions!;
    expect(p1!.points!.map((k) => k.evidence.length)).toEqual([1, 0]);
    expect(p2!.points![0]!.evidence[0]!.exact).toBe("The benefit grows with delay.");
    expect(p1!.points_ai?.prompt_version).toBe("key-points@2");
    expect(r.prequestions).toHaveLength(2);
    expect((await writeKeyPoints(lib, id)).skipped).toBeDefined();
    expect(calls()).toBe(2);
  });

  test("key points land on the question they were written for, even when the prequestions move while the AI runs", async () => {
    const { lib, id } = await quizItem();
    const doc = findItem(lib, id).docPath;
    // While the AI works, the prequestions are reordered and the second is replaced.
    writeFileSync(join(binDir, "while.js"), `const fs = require("fs"); const p = ${JSON.stringify(doc)};
fs.writeFileSync(p, fs.readFileSync(p, "utf8").replace("Why test?", "@@").replace("When does it pay off?", "Does it pay off at all?").replace("@@", "When does it pay off?").replace("Does it pay off at all?", "Why test?"));`);
    try {
      fakeClaude([{ questions: [{ n: 1, points: [{ text: "For 1", evidence: ["Retrieval changes the memory itself."] }, { text: "Also 1", evidence: ["x"] }] }, { n: 2, points: [{ text: "For 2", evidence: ["The benefit grows with delay."] }, { text: "Also 2", evidence: ["x"] }] }] }]);
      await writeKeyPoints(lib, id);
    } finally {
      rmSync(join(binDir, "while.js"), { force: true });
    }
    const [p1, p2] = findItem(lib, id).meta.prequestions!;
    expect(p1!.q).toBe("When does it pay off?");
    expect(p1!.points!.map((k) => k.text)).toEqual(["For 2", "Also 2"]);
    expect(p2!.q).toBe("Why test?");
    expect(p2!.points!.map((k) => k.text)).toEqual(["For 1", "Also 1"]);
  });

  test("key points for a question that was replaced while the AI ran are not kept", async () => {
    const { lib, id } = await quizItem();
    const doc = findItem(lib, id).docPath;
    writeFileSync(join(binDir, "while.js"), `const fs = require("fs"); const p = ${JSON.stringify(doc)};
fs.writeFileSync(p, fs.readFileSync(p, "utf8").replace("When does it pay off?", "Does it pay off at all?"));`);
    try {
      fakeClaude([{ questions: [{ n: 1, points: [{ text: "For 1", evidence: ["x"] }, { text: "Also 1", evidence: ["x"] }] }, { n: 2, points: [{ text: "For 2", evidence: ["x"] }, { text: "Also 2", evidence: ["x"] }] }] }]);
      await writeKeyPoints(lib, id);
    } finally {
      rmSync(join(binDir, "while.js"), { force: true });
    }
    const [p1, p2] = findItem(lib, id).meta.prequestions!;
    expect(p1!.points!.map((k) => k.text)).toEqual(["For 1", "Also 1"]);
    expect(p2!.q).toBe("Does it pay off at all?");
    expect(p2!.points).toBeUndefined();
  });

  test("a key point its question doesn't ask for is no miss: the check leaves it out, unless he said it or nothing would be left", async () => {
    const { lib, id } = await quizItem();
    // The month rehearsal's maker, M27: "What should you do while they look at it?", answered in full.
    const points = ["Keep quiet while they look", "Choose someone who doesn't know what the page is for"].map((text) => ({ text, evidence: [] }));
    await updateItemMeta(lib, id, (m) => ({ ...m, prequestions: [{ q: "What should you do while they look at it?", points, after: "say nothing" }] }));
    const checked = async (reply: object) => {
      await updateItemMeta(lib, id, (m) => ({ ...m, prequestions: [{ ...m.prequestions![0]!, points, check: undefined }] }));
      fakeClaude([reply]);
      const r = await checkPrequestion(lib, id, 1);
      return [r.points!.map((k) => k.text), r.check!.covered];
    };
    expect(await checked({ asked: [true, false], covered: [true, false] })).toEqual([[points[0]!.text], [true]]);
    expect(await checked({ asked: [true, false], covered: [true, true] })).toEqual([points.map((k) => k.text), [true, true]]);
    expect(await checked({ asked: [true, true], covered: [true, false] })).toEqual([points.map((k) => k.text), [true, false]]);
    expect(await checked({ asked: [false, false], covered: [false, false] })).toEqual([points.map((k) => k.text), [false, false]]);
  });

  test("check marks the answer, a new answer drops the check, and his flips are stored", async () => {
    const { lib, id } = await quizItem();
    await updateItemMeta(lib, id, (m) => ({ ...m, prequestions: m.prequestions!.map((p) => ({ ...p, points: [{ text: "A", evidence: [] }, { text: "B", evidence: [] }] })) }));
    await expect(checkPrequestion(lib, id, 1)).rejects.toThrow(/record an answer first/);
    await setPrequestionAttempt(lib, id, 1, { after: "it strengthens memory", confidence: 3 });
    fakeClaude([{ asked: [true], covered: [true] }, { asked: [true, true], covered: [true, false] }]);
    const r = await checkPrequestion(lib, id, 1);
    expect(r.check?.covered).toEqual([true, false]);
    expect(r.confidence).toBe(3);
    const flipped = await setCovered(lib, id, 1, [true, true]);
    expect(flipped.check).toMatchObject({ covered: [true, true], edited: true });
    await expect(setCovered(lib, id, 1, [true])).rejects.toThrow(/one mark per key point/);
    // the same answer keeps its check; a new one drops it
    expect((await setPrequestionAttempt(lib, id, 1, { after: "it strengthens memory" })).check).toBeDefined();
    expect((await setPrequestionAttempt(lib, id, 1, { after: "no idea" })).check).toBeUndefined();
    await expect(setPrequestionAttempt(lib, id, 1, { before: "x", confidence: 2 })).rejects.toThrow(/--confidence/);
  });

  test("marks he corrects while a second check runs are kept, not replaced by the late AI reply (F596)", async () => {
    const { lib, id } = await quizItem();
    await updateItemMeta(lib, id, (m) => ({ ...m, prequestions: m.prequestions!.map((p) => ({ ...p, points: [{ text: "A", evidence: [] }, { text: "B", evidence: [] }] })) }));
    await setPrequestionAttempt(lib, id, 1, { after: "it strengthens memory" });
    fakeClaude([...Array(3).fill({ asked: [true, true], covered: [false, false] })]);
    await checkPrequestion(lib, id, 1);
    // He flips both marks from another window while the second check is still out.
    writeFileSync(join(binDir, "while.js"), `require("child_process").execFileSync("bun", [${JSON.stringify(join(import.meta.dir, "../../cli/src/ore.ts"))}, "check", ${JSON.stringify(id)}, "1", "--covered", "1,1"], { env: { ...process.env, ORE_LIBRARY: ${JSON.stringify(lib.root)}, ORE_NO_ENRICH: "1" } });`);
    try {
      await checkPrequestion(lib, id, 1);
    } finally {
      rmSync(join(binDir, "while.js"), { force: true });
    }
    expect(findItem(lib, id).meta.prequestions![0]!.check).toMatchObject({ covered: [true, true], edited: true });
    // Asked again with nothing in between, the AI's marks replace his, as before.
    await checkPrequestion(lib, id, 1);
    expect(findItem(lib, id).meta.prequestions![0]!.check).toMatchObject({ covered: [false, false] });
  });

  test("a check never lands on an answer he changed while it ran", async () => {
    const { lib, id } = await quizItem();
    await updateItemMeta(lib, id, (m) => ({ ...m, prequestions: m.prequestions!.map((p) => ({ ...p, points: [{ text: "A", evidence: [] }, { text: "B", evidence: [] }] })) }));
    await setPrequestionAttempt(lib, id, 1, { after: "it strengthens memory" });
    fakeClaude([{ asked: [true, true], covered: [true, true] }]);
    writeFileSync(join(binDir, "while.js"), `require("child_process").execFileSync("bun", [${JSON.stringify(join(import.meta.dir, "../../cli/src/ore.ts"))}, "prequestion", ${JSON.stringify(id)}, "1", "--after", "no idea"], { env: { ...process.env, ORE_LIBRARY: ${JSON.stringify(lib.root)}, ORE_NO_ENRICH: "1" } });`);
    try {
      await expect(checkPrequestion(lib, id, 1)).rejects.toThrow("the answer changed while checking");
    } finally {
      rmSync(join(binDir, "while.js"), { force: true });
    }
    expect(findItem(lib, id).meta.prequestions![0]).toMatchObject({ after: "no idea" });
    expect(findItem(lib, id).meta.prequestions![0]!.check).toBeUndefined();
  });
});

describe("side quests: a term he doesn't know", () => {
  const body = "# Claude\n\nIntro line.\n\nClaude is reached through a RESTful API. Each request is an HTTPS call.\n\n## Streaming\n\nThe RESTful API streams events.";

  test("paragraphAt gives the paragraph around an offset, cut around it when long", () => {
    expect(paragraphAt(body, body.indexOf("RESTful"))).toBe("Claude is reached through a RESTful API. Each request is an HTTPS call.");
    expect(paragraphAt(body, 0)).toBe("# Claude");
    const long = "a ".repeat(2000) + "TERM " + "b ".repeat(2000);
    const p = paragraphAt(long, long.indexOf("TERM"), 200);
    expect(p).toContain("TERM");
    expect(p.length).toBeLessThanOrEqual(202);
  });

  test("explain sends the term and its own paragraph, writes nothing, and stamps the AI", async () => {
    const lib = await tempLibrary();
    const item = await createItem(lib, { type: "markdown", title: "Claude", body, skills: [] });
    fakeClaude([{ here: "You call Claude with web requests.", general: "An API used over plain HTTP.", earlier: "It is how Claude is reached." }]);
    const r = await explainTerm(lib, item.meta.id, "RESTful API", body.lastIndexOf("RESTful"));
    expect(r).toMatchObject({ here: "You call Claude with web requests.", earlier: "It is how Claude is reached.", first: { at: body.indexOf("RESTful"), section: "Claude" }, ai: { vendor: "claude", prompt_version: "explain@2" } });
    const [args] = readFileSync(join(binDir, "args.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l) as string[]);
    const input = JSON.parse(args![1]!.slice(args![1]!.indexOf("{")));
    expect(input.paragraph).toBe("The RESTful API streams events.");
    // The paragraph before, where it came up first, goes as the source's earlier words on it.
    expect(input.earlier).toEqual(["Claude is reached through a RESTful API. Each request is an HTTPS call."]);
    expect(readAnnotations(findItem(lib, item.meta.id))).toEqual([]);
    await expect(explainTerm(lib, item.meta.id, "  ")).rejects.toThrow(/nothing to explain/);
  });

  test("earlierIn gives the source's own earlier passages on a term: the first and the latest few, never its own paragraph or anything after", () => {
    const parts = ["# Book", "## One", "Spacing is spreading practice out.", "Filler.", "## Two", "More on spacing here.", "Spacing again.", "Spacing a third time.", "Spacing a fourth time.", "## Three", "Now spacing and spacing in the paragraph he reads.", "Later spacing he hasn't read."];
    const book = parts.join("\n\n");
    const at = book.indexOf("Now spacing");
    const e = earlierIn(book, at, "spacing", 2)!;
    expect(e.first).toBe(book.indexOf("Spacing is"));
    expect(e.section).toBe("One");
    expect(e.passages).toEqual(["Spacing is spreading practice out.", "Spacing a third time.", "Spacing a fourth time."]);
    expect(e.passages.join(" ")).not.toContain("Later");
    // A word inside another word isn't the term; the first paragraph it comes up in has nothing earlier.
    expect(earlierIn("Respacing.\n\nSpacing here.", 12, "spacing")).toBeNull();
    expect(earlierIn(book, book.indexOf("Spacing is"), "spacing")).toBeNull();
    // A letter whose lower case is longer ("İ") shifts nothing: the offset is where the term is in the text itself.
    const turkish = "İİİ spacing first.\n\nNow spacing.";
    expect(earlierIn(turkish, turkish.indexOf("Now"), "spacing")!.first).toBe(turkish.indexOf("spacing"));
    // Plurals and phrases split over a line still count; a longer word that starts with the term doesn't.
    expect(mentions("Classes, a class.\nRetrieval\npractice, spacings, classy", "class")).toEqual([0, 11]);
    expect(mentions("Retrieval\npractice", "retrieval practice")).toEqual([0]);
  });

  test("explain with nothing earlier in the source sends no earlier passages and shows none, whatever the AI says", async () => {
    const lib = await tempLibrary();
    const item = await createItem(lib, { type: "markdown", title: "Claude", body, skills: [] });
    fakeClaude([{ here: "h", general: "g", earlier: "made up" }]);
    const r = await explainTerm(lib, item.meta.id, "RESTful API", body.indexOf("RESTful"));
    expect(r).toMatchObject({ earlier: null, first: null });
    const [args] = readFileSync(join(binDir, "args.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l) as string[]);
    expect(args![1]).not.toContain('"earlier"');
  });

  test("lastRead takes about the last N words he read, from a paragraph's start, and nothing after his place", () => {
    const book = ["First paragraph one two three.", "Second paragraph four five six.", "Third seven eight. AFTER"].join("\n\n");
    const to = book.indexOf(" AFTER");
    expect(lastRead(book, to, 4)).toBe("Third seven eight.");
    expect(lastRead(book, to, 8)).toBe("Second paragraph four five six.\n\nThird seven eight.");
    expect(lastRead(book, to, 1000)).toBe(book.slice(0, to));
    expect(lastRead(book, 0)).toBe("");
  });

  test("recap sends the last pages he read, writes nothing, and stamps the AI; with nothing read it refuses", async () => {
    const lib = await tempLibrary();
    const book = "# A\n\nHolmes meets Watson.\n\nThey take rooms on Baker Street.\n\nA murder in Brixton.";
    const item = await createItem(lib, { type: "markdown", title: "A", body: book, skills: [] });
    fakeClaude([{ recap: "Holmes and Watson share rooms." }]);
    const r = await recapAt(lib, item.meta.id, book.indexOf("A murder"));
    expect(r).toMatchObject({ recap: "Holmes and Watson share rooms.", ai: { vendor: "claude", prompt_version: "recap@1" } });
    const [args] = readFileSync(join(binDir, "args.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l) as string[]);
    expect(args![1]).toContain("Baker Street");
    expect(args![1]).not.toContain("Brixton");
    expect(readAnnotations(findItem(lib, item.meta.id))).toEqual([]);
    // His place is the end of the last block in view, often half read: the recap stops before that block.
    fakeClaude([{ recap: "r" }]);
    await recapAt(lib, item.meta.id, book.length);
    const second = readFileSync(join(binDir, "args.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l) as string[])[1]!;
    expect(second[1]).toContain("Baker Street");
    expect(second[1]).not.toContain("Brixton");
    await expect(recapAt(lib, item.meta.id, 0)).rejects.toThrow(/nothing read yet/);
  });

  test("research on a question sends the paragraph it was asked in and keeps each source's minutes, null when it can't tell", async () => {
    const lib = await tempLibrary();
    const item = await createItem(lib, { type: "markdown", title: "Claude", body, skills: [] });
    const q = addHighlight(findItem(lib, item.meta.id), { exact: "RESTful API", intent: "question", note: "What is a RESTful API?" });
    const src = (n: number, minutes?: number | null) => ({ title: `S${n}`, url: `https://example.com/${n}`, site: "Ex", type: "article", why: "w", ...(minutes !== undefined && { minutes }) });
    fakeClaude([{ sources: [src(1, 6), src(2, null), src(3)] }]);
    const r = await research(lib, q.id);
    expect(r.sources.map((s) => s.minutes)).toEqual([6, null, null]);
    const [args] = readFileSync(join(binDir, "args.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l) as string[]);
    expect(args![1]).toContain("Each request is an HTTPS call.");
    expect(r.ai.prompt_version).toBe("research@3");
  });
});

describe("a partway finish (D100)", () => {
  const theory = "The first reason is security. The second reason is modularity.";
  const code = "Now install Flask and write the first route.";
  const body = `# REST\n\n${theory}\n\n${"Filler about the theory. ".repeat(20)}\n\n${code}\n\n${"Filler about the code. ".repeat(30)}\n`;
  const ev = (q: string) => anchorEvidence(body, [q]);
  async function finishing() {
    const lib = await tempLibrary();
    const id = (await createItem(lib, { type: "markdown", title: "REST", body })).meta.id;
    await updateItemMeta(lib, id, (m) => ({
      ...m,
      prequestions: [
        { q: "Why an API?", points: [{ text: "Security", evidence: ev("The first reason is security.") }] },
        { q: "How do you start a Flask app?", points: [{ text: "Install Flask", evidence: ev("Now install Flask and write the first route.") }] },
        { q: "What is a route?", points: [{ text: "Unanchored", evidence: [] }] },
      ],
    }));
    return { lib, id };
  }

  test("questions answered only past where he stopped are left out; finishing again further brings them back", async () => {
    const { lib, id } = await finishing();
    const reached = body.indexOf(code) - 10;
    const r = await scopeFinish(lib, id, { reached });
    expect(r.prequestions.map((p) => p.skipped ?? null)).toEqual([null, "past", null]); // no passages: kept
    expect(finishScope(findItem(lib, id))).toEqual({ stopped_after: expect.stringContaining("Filler about the theory."), leave_out: null });
    await setItemStatus(lib, id, "done");
    expect(pendingPrequestions(findItem(lib, id), []).map((p) => p.n)).toEqual([1, 3]);
    // Read to the end: the whole source again.
    const again = await scopeFinish(lib, id, { reached: body.length - 5 });
    expect(again.prequestions.every((p) => !p.skipped)).toBe(true);
    expect(again.reached).toBeNull();
    expect(finishScope(findItem(lib, id))).toBeNull();
  });

  // Month rehearsal: "[Analogy: The Calculus Camera](https://betterexplained." was sent as where he stopped.
  test("where he stopped is a whole sentence as it reads, never its Markdown", async () => {
    const lib = await tempLibrary();
    const line = "Read [the **Calculus** Camera](https://betterexplained.com/camera/) at 3.5 frames a second.";
    const at = `# Film\n\n${line}`;
    const id = (await createItem(lib, { type: "markdown", title: "Film", body: `${at}\n\n${"More on film. ".repeat(40)}\n` })).meta.id;
    await scopeFinish(lib, id, { reached: at.indexOf("Camera") });
    expect(finishScope(findItem(lib, id))!.stopped_after).toBe("Read the Calculus Camera at 3.5 frames a second.");
  });

  // Month rehearsal: the Mac's place was chapter 20, and the rest was read, and highlighted, on the iPhone.
  test("a highlight past the place he stopped says he read up to there", async () => {
    const { lib, id } = await finishing();
    addHighlight(findItem(lib, id), { exact: code, intent: "keep" });
    const r = await scopeFinish(lib, id, { reached: body.indexOf("Filler about the theory.") });
    expect(r.prequestions.map((p) => p.skipped ?? null)).toEqual([null, null, null]);
    expect(finishScope(findItem(lib, id))!.stopped_after).toBe(code);
    // One made after the finish counts too.
    const last = addHighlight(findItem(lib, id), { exact: body.trimEnd().slice(-24), start: body.trimEnd().length - 24, intent: "keep" });
    expect(finishScope(findItem(lib, id))).toBeNull();
    // Words a reimport lost keep the place they had in the longer text: they say nothing of what he read in this one.
    reviseAnnotation(findItem(lib, id), last, { exact: "Words this text no longer has." });
    expect(finishScope(findItem(lib, id))!.stopped_after).toBe(code);
  });

  test("with only references, footnotes and thanks left, he read it all; a section after them is still to read", async () => {
    const lib = await tempLibrary();
    const refs = Array.from({ length: 12 }, (_, i) => `${i + 1}. Author, A. A paper about sleep and memory. *Journal* **2009**, *${i}*, 1–9.`).join("\n\n");
    const made = async (rest: string, stop = "Naps help.") => {
      const { meta: { id }, body } = await createItem(lib, { type: "pdf", title: `Naps ${rest.length}`, body: `# Naps\n\nNaps help.\n\n${rest}\n` });
      return (await scopeFinish(lib, id, { reached: body.indexOf(stop) + stop.length })).reached;
    };
    expect(await made(`## 6. References\n\n${refs}`)).toBeNull();
    expect(await made(`## 6. References\n\n${refs}`, "5. Author")).toBeNull();
    // A journal's page break put the list's heading before its last notes (Potential Benefits of Daytime Naps).
    const notes = `**Author Contributions:** All authors ${"wrote ".repeat(90)}and agreed.\n\n**Funding:** None.`;
    expect(await made(`## References\n\n${notes}\n\n**References**\n\n${refs}`, "and agreed.")).toBeNull();
    expect(await made(Array.from({ length: 12 }, (_, i) => `[^${i}]: Author, A. A paper about sleep and memory.`).join("\n\n"))).toBeNull();
    expect(await made(`### Acknowledgements\n\nThanks.\n\n### Methods\n\n${"People slept. ".repeat(40)}`)).not.toBeNull();
    const more = "Ask early. ".repeat(50);
    expect(await made(`**Funding**\n\nAsk.\n\n**Hiring**\n\n${more}`)).not.toBeNull();
    expect(await made(`## References\n\n${refs}\n\n**Appendix A**\n\n${more}`)).not.toBeNull();
    expect(await made(`## Acknowledgments\n\nThanks.\n\n**Chapter 1**\n\n${more}`, "Thanks.")).not.toBeNull();
    // A book's next chapter may open with no heading, and a comment in code is none.
    expect(await made(`## References\n\n${refs}\n\n<!-- chapter 2 -->\n\n${more}`)).not.toBeNull();
    expect(await made(`\`\`\`python\n# References\n\`\`\`\n\n${more}`)).not.toBeNull();
  });

  // Month 6: "stopped in “F”", a letter of Sapir's index; a paper's declarations; a reference sent as where he stopped.
  test("a book's index and a paper's declarations are nothing left to read, and a reference is never where he stopped", async () => {
    const lib = await tempLibrary();
    const scope = async (rest: string, stop: string) => {
      const { meta: { id }, body } = await createItem(lib, { type: "epub", title: `Speech ${rest.length}`, body: `# Speech\n\nEvery child learns its speech from the people around it.\n\n${rest}\n` });
      await scopeFinish(lib, id, { reached: body.indexOf(stop) + stop.length });
      return finishScope(findItem(lib, id));
    };
    const entries = "1.  Accent, [(26)](#a) importance of\n".repeat(20);
    expect(await scope(`# Index\n\n## A\n\n${entries}\n## F\n\n${entries}`, "## A")).toBeNull();
    const said = "The authors declare what the journal asks them to. ".repeat(6);
    const heads = ["Author contributions", "Conflict of interest", "Competing interests", "Data, Materials, and Software Availability", "Data Availability Statement", "Supporting Information"];
    expect(await scope(heads.map((h) => `### ${h}\n\n${said}`).join("\n\n"), "around it.")).toBeNull();
    const refs = "Been, V. (2019). Supply skepticism.";
    expect((await scope(`## Bibliography\n\n${refs}\n\n## Figures\n\n${"A figure's note. ".repeat(40)}`, refs))!.stopped_after).toBe("Every child learns its speech from the people around it.");
    // Letters that are no index are parts of the text.
    expect(await scope(`## A\n\n${"Aspiration is a puff of air. ".repeat(20)}`, "around it.")).not.toBeNull();
  });

  test("where he stopped is never a scrap a figure's number cut off", async () => {
    const lib = await tempLibrary();
    const at = "# Spacing\n\nThe best gap comes from two assumptions (FIG. 1f).";
    const id = (await createItem(lib, { type: "article", title: "Spacing", body: `${at}\n\n${"More on gaps. ".repeat(40)}\n` })).meta.id;
    await scopeFinish(lib, id, { reached: at.length });
    expect(finishScope(findItem(lib, id))!.stopped_after).toBe("The best gap comes from two assumptions (FIG. 1f).");
  });

  test("where he stopped is the last thing he read, never the next section's heading or a picture or link above it", async () => {
    const lib = await tempLibrary();
    const read = "# Diet\n\nA healthy diet costs more than a filling one.";
    const at = `${read}\n\n[View original](https://example.com/diet)\n\n![](assets/a.png)\n\n## All charts (19 charts)`;
    const id = (await createItem(lib, { type: "article", title: "Diet", body: `${at}\n\n${"More on charts. ".repeat(40)}\n` })).meta.id;
    for (const reached of [at.length, at.length - 8, read.length]) {
      await scopeFinish(lib, id, { reached });
      expect(finishScope(findItem(lib, id))!.stopped_after).toBe("A healthy diet costs more than a filling one.");
    }
    await scopeFinish(lib, id, { reached: 4 }); // in the title, with nothing read
    expect(finishScope(findItem(lib, id))!.stopped_after).toBe("Diet");
  });

  test("with only a list of links left (Other posts in this series), he read it all", async () => {
    const lib = await tempLibrary();
    const links = Array.from({ length: 12 }, (_, i) => `${i + 1}. [Post ${i} (part ${i})](https://example.com/articles/post-${i}/ "Post ${i} (part ${i})")`).join("\n");
    const text = "# Film\n\nHappy math.";
    const id = (await createItem(lib, { type: "markdown", title: "Film", body: `${text}\n\n## Other posts\n\n${links}\n` })).meta.id;
    const mid = findItem(lib, id).body.indexOf("post-4");
    for (const reached of [text.length, mid]) expect((await scopeFinish(lib, id, { reached })).reached).toBeNull();
    // Links with words of their own are text he has not read.
    const said = (await createItem(lib, { type: "markdown", title: "Said", body: `${text}\n\n${links.replace(/\)$/gm, ") on how film works, and why")}\n` })).meta.id;
    expect((await scopeFinish(lib, said, { reached: text.length })).reached).toBe(text.length);
  });

  test("his leave-out note has the AI drop what it rules out, with its stamp; numbers it can't have are retried", async () => {
    const { lib, id } = await finishing();
    fakeClaude([{ drop: [9] }, { drop: [3] }]);
    const r = await scopeFinish(lib, id, { reached: body.indexOf(code) - 10, leaveOut: " the coding part " });
    expect(calls()).toBe(2);
    expect(r.prequestions.map((p) => p.skipped ?? null)).toEqual([null, "past", "left_out"]);
    expect(r.leave_out).toEqual({ text: "the coding part", ai: { vendor: "claude", model: "claude-fake-1", prompt_version: "leave-out@2" } });
    const [args] = readFileSync(join(binDir, "args.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l) as string[]);
    expect(args!.join(" ")).not.toContain("How do you start a Flask app?"); // already out: not sent
  });

  test("going on without the AI still keeps where he stopped and his words, for the drafting", async () => {
    const { lib, id } = await finishing();
    fakeClaude([]);
    const r = await scopeFinish(lib, id, { reached: body.indexOf(code) - 10, leaveOut: "the coding part", ai: false });
    expect(calls()).toBe(0);
    expect(r.prequestions.map((p) => p.skipped ?? null)).toEqual([null, "past", null]);
    expect(finishScope(findItem(lib, id))).toEqual({ stopped_after: expect.stringContaining("Filler about the theory."), leave_out: "the coding part" });
    // No AI said which questions that rules out, so the drafting does (month rehearsal: it had to draft every one).
    await updateItemMeta(lib, id, (m) => ({ ...m, status: "done", enriched_at: "2026-10-25T00:00:00Z" }));
    const drafted = { annotation: null, from_notes: false, prequestion: 1, kind: "prompt", content_type: "concept", question: "In web development, why an API?", answer: "Security and modularity.", rubric: ["Security", "Modularity"], topics: [] };
    fakeClaude([{ prequestions: [], skills: ["ai"], suggested_skill: null, topics: [{ slug: "apis", name: "APIs", summary: "" }], drafts: [drafted] }]);
    await enrichItem(lib, id);
    expect(calls()).toBe(1);
    expect(listCards(lib).map((c) => c.meta.prequestion)).toEqual([1]);
    expect(findItem(lib, id).meta.prequestions!.map((p) => p.skipped ?? null)).toEqual([null, "past", "left_out"]);
    expect(needsEnrich(findItem(lib, id), listCards(lib))).toBe(false);
  });

  test("a partway finish's drafting must cover each question whose answer he read; one that may lie past there can go without", async () => {
    const { lib, id } = await finishing();
    await scopeFinish(lib, id, { reached: body.indexOf(code) - 10 });
    await updateItemMeta(lib, id, (m) => ({ ...m, status: "done", enriched_at: "2026-10-25T00:00:00Z" }));
    const out = (drafts: unknown[]) => ({ prequestions: [], skills: ["ai"], suggested_skill: null, topics: [{ slug: "apis", name: "APIs", summary: "" }], drafts });
    const drafted = { annotation: null, from_notes: false, prequestion: 1, kind: "prompt", content_type: "concept", question: "In web development, why an API?", answer: "Security and modularity.", rubric: ["Security", "Modularity"], topics: [] };
    fakeClaude([out([]), out([drafted])]);
    await enrichItem(lib, id);
    expect(calls()).toBe(2);
    expect(findItem(lib, id).meta.prequestions!.map((p) => p.skipped ?? null)).toEqual([null, "past", "past"]);
  });
});

// F263: `--allowedTools Read` let a run open any file on the Mac, at the word of text Ore didn't write.
describe("what a claude task may read (D292)", () => {
  test("a task with files reads their folders and nothing else; with the web too, the files alone and no search tools; with neither, no tools", async () => {
    const { claudeTools } = await import("../src/ai/adapter.ts");
    const { mkdtempSync, realpathSync, symlinkSync, writeFileSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const dir = realpathSync(mkdtempSync(join(tmpdir(), "ore scope (1) ")));
    writeFileSync(join(dir, "doc.md"), "x");
    writeFileSync(join(dir, "b.png"), "x");
    expect(claudeTools({ files: [join(dir, "doc.md"), join(dir, "b.png")] })).toEqual({ tools: ["Read", "Grep", "Glob"], allowed: [`Read(/${dir}/**)`] });
    expect(claudeTools({ files: [join(dir, "doc.md")], web: true })).toEqual({ tools: ["Read", "WebSearch", "WebFetch"], allowed: [`Read(/${dir}/doc.md)`, "WebSearch", "WebFetch"] });
    expect(claudeTools({ web: true })).toEqual({ tools: ["WebSearch", "WebFetch"], allowed: ["WebSearch", "WebFetch"] });
    expect(claudeTools({})).toEqual({ tools: [], allowed: [] });
    // The rule names the real path: claude refuses a read through a symlink's name (a Mac's /tmp).
    symlinkSync(dir, `${dir}-link`);
    expect(claudeTools({ files: [join(`${dir}-link`, "doc.md")], web: true }).allowed[0]).toBe(`Read(/${dir}/doc.md)`);
  });
});

describe("the mole's line on a use of a try (D324)", () => {
  const TEXT = "# Openings\n\nOpen on the moment of change, then rewind to how we got there.\n";
  const inputOf = (call: number) => JSON.parse(readFileSync(join(binDir, "args.jsonl"), "utf8").split("\n")[call]!)[1] as string;
  test("it reads the last use he wrote up against his plan and earlier rounds, and is kept beside that use with its stamp; a round and a try that is his each keep their own", async () => {
    const lib = await tempLibrary();
    const src = await addText(lib, TEXT, { skills: ["storytelling"] });
    const a = addHighlight(findItem(lib, src.meta.id), { exact: "Open on the moment of change", intent: "apply", note: "Cold open first" });
    await expect(tryLine(lib, a.id)).rejects.toThrow(/write how it went first/);
    await planTry(lib, a.id, { when: "outlining a video" });
    await markTried(lib, a.id, { reflection: "Hooked better; the rewind ran long.", again: true });
    fakeClaude([{ line: "The hook landed. Cut the rewind to two beats next time." }, { line: "Three is a clear stop." }, { line: "Twice on videos now. Try it on a newsletter." }]);
    const first = await tryLine(lib, a.id);
    expect(first.line).toEqual({ text: "The hook landed. Cut the rewind to two beats next time.", ai: { vendor: "claude", model: "claude-fake-1", prompt_version: "try-line@2" } });
    const sent = JSON.parse(inputOf(0).slice(inputOf(0).indexOf("{"), inputOf(0).lastIndexOf("}") + 1));
    expect(sent).toMatchObject({ plan: "Cold open first", when: "outlining a video", went: "Hooked better; the rewind ran long.", next: null, rounds: [], passage: "Open on the moment of change" });
    expect(findAnnotation(lib, a.id).annotation.uses![0]!.line!.text).toBe(first.line.text);

    // With "Next time I'll…" he hears about that plan too, and the use keeps the one it was done with.
    await markTried(lib, a.id, { undo: true });
    await markTried(lib, a.id, { undo: true });
    await markTried(lib, a.id, { reflection: "The rewind ran long.", next: "Rewind in three beats" });
    await tryLine(lib, a.id);
    const third = JSON.parse(inputOf(1).slice(inputOf(1).indexOf("{"), inputOf(1).lastIndexOf("}") + 1));
    expect(third).toMatchObject({ plan: "Cold open first", went: "The rewind ran long.", next: "Rewind in three beats" });

    // The third use makes it his: the line is the try's own, and the round's stays.
    await markTried(lib, a.id, { reflection: "Two beats worked." });
    await tryLine(lib, a.id);
    const now = findAnnotation(lib, a.id).annotation;
    expect([now.uses![0]!.line!.text, now.line!.text]).toEqual(["Three is a clear stop.", "Twice on videos now. Try it on a newsletter."]);
    const second = JSON.parse(inputOf(2).slice(inputOf(2).indexOf("{"), inputOf(2).lastIndexOf("}") + 1));
    expect(second.rounds).toEqual([{ plan: "Cold open first", when: "outlining a video", went: "The rewind ran long." }]);
    // Put back to try again, what the mole said about a use that no longer stands goes with it.
    await markTried(lib, a.id, { undo: true });
    expect(findAnnotation(lib, a.id).annotation.line).toBeUndefined();
  });

  for (const [plan, said] of [[undefined, "Ask Sam about it"], ["On Friday", "On Friday · Ask Sam about it"]] as const) test(`a try whose plan he wrote as the highlight's note reaches the mole and the exercise writer with it${plan ? ", after a plan that only says when" : ""}`, async () => {
    const lib = await tempLibrary();
    const src = await addText(lib, TEXT, { skills: ["storytelling"] });
    const item = findItem(lib, src.meta.id);
    const a = reviseAnnotation(item, addHighlight(item, { exact: "Open on the moment of change", intent: "apply" }), { marks: ["apply"], note: "Ask Sam about it", plan });
    await markTried(lib, a.id, { reflection: "He liked it." });
    fakeClaude([{ line: "Good." }, { nothing: true }]);
    await tryLine(lib, a.id);
    await enrichItem(lib, src.meta.id).catch(() => {});
    expect(inputOf(0)).toContain(`"plan": "${said}"`);
    expect(inputOf(1)).toContain(`"note": "${said}"`);
  });

  test("a When he gives the next use says nothing about the last one, whose note still reaches the mole", async () => {
    const lib = await tempLibrary();
    const src = await addText(lib, TEXT, { skills: ["storytelling"] });
    const item = findItem(lib, src.meta.id);
    const a = reviseAnnotation(item, addHighlight(item, { exact: "Open on the moment of change", intent: "apply" }), { marks: ["apply"], note: "Ask Sam about it", plan: "On Friday" });
    await markTried(lib, a.id, { reflection: "He liked it.", again: true });
    await planTry(lib, a.id, { when: "Monday" });
    fakeClaude([{ line: "Good." }]);
    await tryLine(lib, a.id);
    expect(inputOf(0)).toContain('"plan": "On Friday · Ask Sam about it"');
  });

  test("a use written again while the mole was thinking keeps no line for the old words", async () => {
    const lib = await tempLibrary();
    const src = await addText(lib, TEXT, { skills: ["storytelling"] });
    const a = addHighlight(findItem(lib, src.meta.id), { exact: "Open on the moment of change", intent: "apply", note: "Cold open first" });
    await markTried(lib, a.id, { reflection: "Fine." });
    fakeClaude([{ line: "What changed because of it?" }]);
    writeFileSync(join(binDir, "while.js"), `require("child_process").execFileSync("bun", [${JSON.stringify(join(import.meta.dir, "../../cli/src/ore.ts"))}, "tried", ${JSON.stringify(a.id)}, "--text", "It hooked them."], { env: { ...process.env, ORE_LIBRARY: ${JSON.stringify(lib.root)}, ORE_NO_ENRICH: "1" } });`);
    await expect(tryLine(lib, a.id)).rejects.toThrow(/changed while the mole was thinking/);
    expect(findAnnotation(lib, a.id).annotation).toMatchObject({ reflection: "It hooked them." });
    expect(findAnnotation(lib, a.id).annotation.line).toBeUndefined();
  });
});

describe("the Dig: the mole reads a skill explained from memory (D325)", () => {
  const TEXT = "# Learning\n\nTesting yourself beats rereading.\n\nSpace the sessions out.\n\nMix the topics.\n";
  const sentAt = (call: number) => {
    const raw = JSON.parse(readFileSync(join(binDir, "args.jsonl"), "utf8").split("\n")[call]!)[1] as string;
    return JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1));
  };
  async function dug() {
    const lib = await tempLibrary();
    const src = await addText(lib, TEXT, { skills: ["learning"] });
    for (const exact of ["Testing yourself beats rereading.", "Space the sessions out.", "Mix the topics."]) addHighlight(findItem(lib, src.meta.id), { exact, intent: "card" });
    await setSkillLook(lib, "learning", { goal: "Explain how to study, from memory" });
    await startDig(lib, "learning", "Quiz yourself instead of rereading.");
    return lib;
  }

  test("ideas in what he wrote came on their own; an idea he pulls out after the mole's question came with a nudge; the rest didn't come", async () => {
    const lib = await dug();
    // Ideas are numbered newest first: 1 mix, 2 space, 3 testing.
    fakeClaude([{ came: [3], asks: [{ n: 2, q: "You quiz yourself. When do you do the next one, and why then?" }, { n: 1, q: "What if you have three subjects to study in one evening?" }] }, { came: [2], asks: [] }]);
    const asked = await digAsk(lib, "learning");
    expect(sentAt(0)).toMatchObject({ stage: "ask", goal: "Explain how to study, from memory", text: "Quiz yourself instead of rereading.", ideas: [{ n: 1, text: "Mix the topics.", source: "Learning" }, { n: 2 }, { n: 3 }] });
    expect(asked.ideas.map((i) => i.state)).toEqual([undefined, undefined, "own"]);
    expect(asked.asks!.map((a) => a.q)).toEqual(["You quiz yourself. When do you do the next one, and why then?", "What if you have three subjects to study in one evening?"]);
    expect(asked.done_at).toBeUndefined();
    await expect(digAsk(lib, "learning")).rejects.toThrow(/asked already/);

    // He answers the first and skips the second: only the answered one goes to the mole.
    const done = await digAnswer(lib, "learning", ["A few days later, when it has started to fade.", ""]);
    expect(sentAt(1)).toMatchObject({ stage: "check", ideas: [{ n: 2, text: "Space the sessions out." }], asks: [{ n: 2, answer: "A few days later, when it has started to fade." }] });
    expect(done.ideas.map((i) => i.state)).toEqual(["missed", "nudge", "own"]);
    expect(done.asks!.map((a) => a.answer)).toEqual(["A few days later, when it has started to fade.", undefined]);
    expect(done.ai).toEqual({ vendor: "claude", model: "claude-fake-1", prompt_version: "dig@2" });
    expect(readDigs(lib, "learning")[0]!.done_at).toBeDefined();
    await expect(digAnswer(lib, "learning", ["More."])).rejects.toThrow(/finished/);
  });

  test("an answer to the mole's question is kept before the mole reads it, so a read that fails loses none (real-use round 14)", async () => {
    const lib = await dug();
    // The check names an idea that wasn't asked about, twice: the mole's read fails.
    fakeClaude([{ came: [3], asks: [{ n: 2, q: "When do you do the next one?" }, { n: 1, q: "Three subjects in one evening?" }] }, { came: [3], asks: [] }, { came: [3], asks: [] }]);
    await digAsk(lib, "learning");
    await expect(digAnswer(lib, "learning", ["A few days later.", "Mix them."])).rejects.toThrow();
    const kept = readDigs(lib, "learning")[0]!;
    expect(kept.asks!.map((a) => a.answer)).toEqual(["A few days later.", "Mix them."]);
    expect(kept.done_at).toBeUndefined();
    // Ended without the mole, they stay.
    expect((await endDig(lib, "learning", kept.id)).asks!.map((a) => a.answer)).toEqual(["A few days later.", "Mix them."]);
  });

  test("nothing central left out: no question, and the dig is done; an idea may not be both in his text and asked about", async () => {
    const lib = await dug();
    fakeClaude([{ came: [3], asks: [{ n: 3, q: "Why does that work?" }] }, { came: [1, 2, 3], asks: [] }]);
    const d = await digAsk(lib, "learning");
    expect(sentAt(1)).toBeDefined(); // asked again after the answer that named idea 3 twice
    expect(d.ideas.map((i) => i.state)).toEqual(["own", "own", "own"]);
    expect(d.asks).toEqual([]);
    expect(d.done_at).toBeDefined();
  });
});


describe("Recall a part of the skill note (D440)", () => {
  const NOTE = "# Learning\n\nIntro line.\n\n## Spacing\n\n- Space the sessions out.\n- Wait until it starts to fade.\n\n### Why\n\nForgetting makes the next recall stronger.\n\n## Mixing\n\n```\n# not a heading\n```\nMix the topics.\n";
  const sentAt = (call: number) => {
    const raw = JSON.parse(readFileSync(join(binDir, "args.jsonl"), "utf8").split("\n")[call]!)[1] as string;
    return JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1));
  };
  async function noted() {
    const lib = await tempLibrary();
    await addText(lib, "# Notes\n\nA line.\n", { skills: ["learning"] });
    await setSkillLook(lib, "learning", { goal: "Explain how to study" });
    await setNotes(lib, { skill: "learning" }, NOTE);
    return lib;
  }

  test("a part runs to the next heading of its level; its lines are the ideas under it, code kept out", () => {
    expect(noteParts(NOTE)).toEqual([
      { heading: "Learning", depth: 1, lines: ["Intro line.", "Space the sessions out.", "Wait until it starts to fade.", "Forgetting makes the next recall stronger.", "Mix the topics."] },
      { heading: "Spacing", depth: 2, lines: ["Space the sessions out.", "Wait until it starts to fade.", "Forgetting makes the next recall stronger."] },
      { heading: "Why", depth: 3, lines: ["Forgetting makes the next recall stronger."] },
      { heading: "Mixing", depth: 2, lines: ["Mix the topics."] },
    ]);
  });

  test("the mole marks which lines came and the central ones left out, and the try is kept with the part as it stood", async () => {
    const lib = await noted();
    fakeClaude([{ came: [1], left_out: [3] }]);
    const r = await recallPart(lib, "learning", "Spacing", "Spread the sessions over days.");
    expect(sentAt(0)).toMatchObject({ skill: "Learning", goal: "Explain how to study", part: "Spacing", text: "Spread the sessions over days.", lines: [{ n: 1, text: "Space the sessions out." }, { n: 2 }, { n: 3 }] });
    expect(r).toMatchObject({ part: "Spacing", came: [1], left_out: [3], lines: ["Space the sessions out.", "Wait until it starts to fade.", "Forgetting makes the next recall stronger."] });
    expect(r.ai).toEqual({ vendor: "claude", model: "claude-fake-1", prompt_version: "part-recall@1" });
    expect(readPartRecalls(lib, "learning").map((x) => x.id)).toEqual([r.id]);
  });

  test("two parts of one name: the one at its place is read, and a note changed since is refused", async () => {
    const lib = await noted();
    await setNotes(lib, { skill: "learning" }, "## Spacing\n\n### Examples\n\nGaps.\n\n## Mixing\n\n### Examples\n\nMix maths and French.\n");
    fakeClaude([{ came: [1], left_out: [] }]);
    const r = await recallPart(lib, "learning", "Examples", "Mixed subjects.", 3);
    expect(r.lines).toEqual(["Mix maths and French."]);
    await expect(recallPart(lib, "learning", "Examples", "x", 0)).rejects.toThrow(/part 1 is no longer "Examples"/);
  });

  test("a line named twice or out of range is asked again; nothing is kept from a read that fails", async () => {
    const lib = await noted();
    fakeClaude([{ came: [1], left_out: [1] }, { came: [4], left_out: [] }, { came: [1, 1], left_out: [] }]);
    await expect(recallPart(lib, "learning", "Spacing", "Spread them.")).rejects.toThrow();
    expect(calls()).toBeGreaterThan(1);
    expect(readPartRecalls(lib, "learning")).toEqual([]);
  });

  test("what he missed is found in the skill's own sources, not another skill's, not an archived one, not his notes; no AI", async () => {
    const lib = await tempLibrary();
    const here = await addText(lib, "# Testing\n\nSpacing is fine.\n\nA wrong answer given with high confidence, once corrected, is remembered better: the hypercorrection effect.\n", { skills: ["learning"] });
    await addText(lib, "# Other\n\nConfident wrong answers corrected stick, hypercorrection effect, confidence.\n", { skills: ["teaching"] });
    const gone = await addText(lib, "# Old\n\nConfident mistakes corrected hardest, hypercorrection, confidence, corrected.\n", { skills: ["learning"] });
    await setItemArchived(lib, gone.meta.id, true);
    await setNotes(lib, { skill: "learning" }, "## Retrieval\n\nConfident mistakes get corrected hardest once you see the answer.\n");
    fakeClaude([]);
    const [p, ...rest] = missedPassages(lib, "learning", "Confident mistakes get corrected hardest once you see the answer.");
    expect(rest).toEqual([]);
    expect(p).toMatchObject({ item: here.meta.id, title: "Testing" });
    expect(p!.text).toContain("hypercorrection effect");
    expect(missedPassages(lib, "learning", "Nothing about this zebra.")).toEqual([]);
    expect(calls()).toBe(0);
  });

  test("a book's contents page is not what he missed: its chapter names match his line but say nothing (F2304)", async () => {
    const lib = await tempLibrary();
    const book = await addText(lib, "# Plans\n\n## CONTENTS\n\n[Bad strategy is fluff](#fluff) [Why not facing the problem is bad strategy](#facing) [Bad strategic objectives](#objectives)\n\n## Fluff\n\nA hallmark of bad strategy is fluff: restating the obvious in grand words, as if that were a plan.\n", { skills: ["learning"] });
    const [p] = missedPassages(lib, "learning", "Bad strategy is fluff, not facing the problem, and bad objectives.");
    expect(p).toMatchObject({ item: book.meta.id, heading: "Fluff" });
    // A book whose chapters came in with no heading after its contents keeps its text (code review).
    await addText(lib, "# Notes on plans\n\n## Contents\n\nOne\nTwo\n\nThe hypercorrection of a plan comes when its diagnosis is checked against what the team actually saw that quarter.\n", { skills: ["learning"] });
    expect(missedPassages(lib, "learning", "hypercorrection diagnosis checked")[0]?.text).toContain("The hypercorrection of a plan");
  });

  test("what he missed is named by its chapter, not by the date line under the chapter's title (month 5, historian M19)", async () => {
    const lib = await tempLibrary();
    await addText(lib, "# The papers\n\n## No. 62. The Senate\n\n### For the Independent Journal. Wednesday, February 27, 1788\n\nMutable laws benefit the sagacious few over the industrious mass.\n\n### Terms\n\nA term of six years steadies a chamber against sudden passions.\n", { skills: ["learning"] });
    expect(missedPassages(lib, "learning", "Mutable laws benefit the sagacious few.")[0]?.heading).toBe("No. 62. The Senate");
    expect(missedPassages(lib, "learning", "Six years steadies a chamber.")[0]?.heading).toBe("Terms");
    // A chapter's first section keeps its own name (Codex's review).
    await addText(lib, "# A field guide\n\n## Methods\n\n### Sampling\n\nQuadrats thrown at random catch the rare orchids.\n\n## Prices\n\n### Market Trends in 2024\n\nTulip bulbs doubled in price by midsummer.\n\n## History\n\n### March 3, 2024: Strike begins\n\nDockers walked out at noon over unpaid overtime.\n", { skills: ["learning"] });
    expect(missedPassages(lib, "learning", "Dockers walked out over overtime.")[0]?.heading).toBe("March 3, 2024: Strike begins");
    expect(missedPassages(lib, "learning", "Tulip bulbs doubled in price.")[0]?.heading).toBe("Market Trends in 2024");
    expect(missedPassages(lib, "learning", "Quadrats at random catch rare orchids.")[0]?.heading).toBe("Sampling");
  });

  test("a try he typed, or a question, is not a source: what he missed is never found in one (Simulator check of #873)", async () => {
    const lib = await tempLibrary();
    await addTry(lib, { skill: "learning", plan: "I'll quiz myself on Monday's notes every morning before email" });
    await setNotes(lib, { skill: "learning" }, "## Retrieval\n\nTest yourself before you feel ready.\n");
    expect(missedPassages(lib, "learning", "Test yourself before you feel ready.")).toEqual([]);
  });

  test("his own marks (the iPhone, where no AI runs): kept as he marked them, no AI asked and none stamped", async () => {
    const lib = await noted();
    fakeClaude([]);
    const r = await recallPart(lib, "learning", "Spacing", "Spread the sessions over days.", undefined, ["Forgetting makes the next recall stronger.", "Wait until it starts to fade."]);
    expect(r).toMatchObject({ part: "Spacing", came: [1], left_out: [2, 3] });
    expect(r.ai).toBeUndefined();
    expect(calls()).toBe(0);
    // Marked by their words, so a line added above them since (a sync from the Mac) can't move his marks; a line
    // changed since is refused.
    await setNotes(lib, { skill: "learning" }, NOTE.replace("Space the sessions out.", "New first line.\n\nSpace the sessions out."));
    expect((await recallPart(lib, "learning", "Spacing", "x", undefined, ["Wait until it starts to fade."])).left_out).toEqual([3]);
    await expect(recallPart(lib, "learning", "Spacing", "x", undefined, ["A line no longer there."])).rejects.toThrow(/changed since you marked it/);
    expect(readPartRecalls(lib, "learning")).toHaveLength(2);
  });

  test("his mark on the second copy of a sentence stays on that copy, even after a sync above it", async () => {
    const lib = await noted();
    fakeClaude([]);
    const line = "Try again.", note = `## Spacing\n\nWait a day. ${line}\n\nWait a week. ${line}\n`;
    const second = { lines: ["Wait a day.", line, "Wait a week.", line], left_out: [4] };
    await setNotes(lib, { skill: "learning" }, note);
    expect(await recallPart(lib, "learning", "Spacing", "Wait.", 0, second)).toMatchObject({ came: [1, 2, 3], left_out: [4] });
    await setNotes(lib, { skill: "learning" }, note.replace("Wait a day.", "Start here. Wait a day."));
    // The first line arrived after he compared. Nobody marked it as remembered.
    expect(await recallPart(lib, "learning", "Spacing", "Wait.", 0, second)).toMatchObject({ came: [2, 3, 4], left_out: [5] });
    expect((await recallPart(lib, "learning", "Spacing", "Wait.", 0, { ...second, left_out: [4, 2] })).left_out).toEqual([3, 5]);
    await expect(recallPart(lib, "learning", "Spacing", "Wait.", 0, [line])).rejects.toThrow(/changed since you marked it/);
    await expect(recallPart(lib, "learning", "Spacing", "Wait.", 0, { ...second, left_out: [5] })).rejects.toThrow(/changed since you marked it/);
    // Reordering the paragraphs leaves the same two sentences, but reverses which copy he marked.
    await setNotes(lib, { skill: "learning" }, `## Spacing\n\nWait a week. ${line}\n\nWait a day. ${line}\n`);
    await expect(recallPart(lib, "learning", "Spacing", "Wait.", 0, second)).rejects.toThrow(/changed since you marked it/);
    await setNotes(lib, { skill: "learning" }, note + line);
    await expect(recallPart(lib, "learning", "Spacing", "Wait.", 0, second)).rejects.toThrow(/changed since you marked it/);
    expect(readPartRecalls(lib, "learning")).toHaveLength(3);
    expect(calls()).toBe(0);
  });

  test("an empty try, an unknown part or a part with nothing under it is refused before the mole is asked", async () => {
    const lib = await noted();
    fakeClaude([]);
    await expect(recallPart(lib, "learning", "Spacing", "  ")).rejects.toThrow(/write what you remember/);
    await expect(recallPart(lib, "learning", "Nope", "x")).rejects.toThrow(/no part "Nope"/);
    await setNotes(lib, { skill: "learning" }, "## Empty\n\n## Full\n\nA line.\n");
    await expect(recallPart(lib, "learning", "Empty", "x")).rejects.toThrow(/nothing under it/);
    expect(calls()).toBe(0);
  });
});
