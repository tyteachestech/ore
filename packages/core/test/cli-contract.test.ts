// What an agent relies on when it drives `ore` (Codex sweep 3, cli): a command that fails changes nothing
// and exits non-zero, `--json` stays JSON, and what doctor suggests clears what it found.
import { describe, expect, test } from "bun:test";
import { touches } from "../../cli/src/answers.ts";
import { addHighlight, reviseAnnotation } from "../src/annotations.ts";
import { appendFileSync, chmodSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { findCard, writeNewCard } from "../src/cards.ts";
import { doctor } from "../src/doctor.ts";
import { addText } from "../src/ingest/index.ts";
import { findItem, listItems, updateItemMeta } from "../src/items.ts";
import { anchorEvidence } from "../src/ai/check.ts";
import { paths } from "../src/library.ts";
import { lineId, readReviews } from "../src/reviews.ts";
import { endSession, readSessions, startSession } from "../src/sessions.ts";
import { recordReview } from "../src/study.ts";
import { tempLibrary } from "./helpers.ts";

const CLI = join(import.meta.dir, "../../cli/src/ore.ts");

async function ore(root: string, args: string[], opts: { stdin?: string; env?: Record<string, string> } = {}) {
  const p = Bun.spawn(["bun", CLI, ...args], { env: { ...process.env, ORE_LIBRARY: root, ORE_NO_ENRICH: "1", ...opts.env }, stdin: opts.stdin === undefined ? "ignore" : new Blob([opts.stdin]), stdout: "pipe", stderr: "pipe" });
  const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
  return { out, err, code };
}

describe("the CLI as an agent drives it", () => {
  // F-new-sync-restore-help
  test("sync restore help distinguishes replacing one existing file from skipping existing files", async () => {
    const home = mkdtempSync(join(tmpdir(), "ore-restore-help-"));
    try {
      const env = { HOME: home, ORE_SYNC_HOME: join(home, "app"), ORE_CLOUD_URL: "http://127.0.0.1:9" };
      const help = await ore(join(home, "missing"), ["sync", "--help"], { env });
      expect(help.code).toBe(0);
      expect(help.out).toMatch(/restore lists [^.]*30 days[^.]*this Mac/i);
      expect(help.out).toMatch(/restore <version> can replace an existing (local )?file/i);
      expect(help.out).toMatch(/restore --deleted skips existing files/i);
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  });

  // F-new-sync-restore-both-modes
  test("sync restore refuses mixed modes and extra or empty versions before opening the library", async () => {
    const home = mkdtempSync(join(tmpdir(), "ore-restore-"));
    const env = { HOME: home, ORE_SYNC_HOME: join(home, "app"), ORE_CLOUD_URL: "http://127.0.0.1:9" };
    const version = "a".repeat(21) + "A";
    try {
      for (const args of [[version, "--deleted"], ["--deleted", version], [version, "b".repeat(21) + "A"], ["", "--deleted"], [""], [" "]]) {
        const r = await ore(join(home, "missing"), ["sync", "restore", ...args, "--json"], { env });
        expect(r.code).toBe(1);
        expect(JSON.parse(r.out).error).toContain("ore sync restore --deleted");
        expect(r.err).toContain("ore sync restore <version>");
        expect(r.err).not.toContain("all deleted files");
      }
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  });

  // F-new-sync-deleted-other-command
  test("sync refuses --deleted outside restore without running a transfer or turning sync off", async () => {
    const { root } = await tempLibrary();
    const env = { HOME: root, ORE_SYNC_HOME: join(root, ".ore", "app"), ORE_CLOUD_URL: "http://127.0.0.1:9" };
    const sync = (...args: string[]) => ore(root, ["sync", ...args, "--json"], { env });
    try {
      expect((await sync("on")).code).toBe(0);
      const off = await sync("off", "--deleted");
      expect(JSON.parse((await sync("status")).out).on).toBe(true);
      for (const r of [off, await sync("--deleted")]) {
        expect(r.code).toBe(1);
        expect(JSON.parse(r.out).error).toContain("ore sync restore --deleted");
        expect(r.err).not.toContain("all deleted files");
      }
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("a saved Sources list can be read while the library is arriving, with live commands still blocked", async () => {
    const lib = await tempLibrary();
    const item = await addText(lib, "# Spacing\n\nSpaced practice beats massed practice.");
    const live = ["ls", "--all", "--json"];
    const preview = [...live, "--cached"];
    expect(JSON.parse((await ore(lib.root, live)).out).items[0].id).toBe(item.meta.id);
    renameSync(join(lib.root, "skills.yaml"), join(lib.root, ".skills.yaml.icloud"));
    const last = await ore(lib.root, preview);
    expect(last.err).toBe("");
    expect(JSON.parse(last.out).items[0].id).toBe(item.meta.id);
    expect((await ore(lib.root, live)).code).not.toBe(0);
    expect(() => readFileSync(join(lib.root, "skills.yaml"))).toThrow();
  });

  // D69 and D165. The grader now checks some typed Facts too (D388).
  for (const typed of [19, 20]) test(`weekly confidence counts only typed Explain answers with ${typed} marked Sure`, async () => {
    const lib = await tempLibrary();
    const item = await addText(lib, "# Editing\n\nSound and picture can change at different times.");
    const common = { item: item.meta.id, skills: ["learning"], topics: [] };
    const explain = writeNewCard(lib, { ...common, kind: "prompt", content_type: "concept", question: "How is a J-cut made?",
      answer: "The incoming sound starts before the next picture.", rubric: ["Incoming sound starts first."] });
    const fact = writeNewCard(lib, { ...common, kind: "card", content_type: "fact", question: "Which cut?", answer: "J-cut", rubric: [] });
    const ai = { vendor: "mock", model: "test", prompt_version: "grade@1" };
    const start = Date.now() - 60_000;
    // The Fact has enough reviews to enter the typed vs in-head comparison if only age is checked.
    for (const days of [3, 2]) await recordReview(lib, fact.meta.id, { rating: 3, now: new Date(start - days * 864e5) });
    await startSession(lib, new Date(start));
    for (let i = 0; i < typed; i++) {
      await recordReview(lib, explain.meta.id, { confidence: 3, rating: 3, answer: "Sound first", ai_rating: 3, ai, now: new Date(start + 1 + i) });
    }
    await recordReview(lib, fact.meta.id, { confidence: 3, rating: 1, answer: "The outgoing one", ai_rating: 1, ai, now: new Date(start + 25) });
    const stats = await ore(lib.root, ["stats", "--json"]);
    const end = await ore(lib.root, ["session", "end", "--json"]);
    expect(stats.code).toBe(0);
    expect(end.code).toBe(0);
    const summary = JSON.parse(stats.out);
    const session = JSON.parse(end.out);
    expect(session.reviews).toBe(typed + 1);
    expect(summary.ai_agreement.n).toBe(typed + 1);
    expect(summary.explain.typed.reviews).toBe(typed - 2);
    expect({ stats: summary.calibration.sure_n, weekly: session.calibration?.sure_n ?? null })
      .toEqual({ stats: typed, weekly: typed === 20 ? typed : null });
    expect(summary.calibration.sure_right).toBe(typed === 20 ? 1 : null);
    expect(readSessions(lib).some((r) => "calibration" in r)).toBe(false);
    if (typed === 20) {
      expect(session.calibration).toEqual(summary.calibration);
      // Hold the clock in the same week, including when this test starts just before Monday.
      const at = new Date(session.ts);
      await startSession(lib, at);
      await recordReview(lib, explain.meta.id, { confidence: 3, rating: 3, answer: "Audio first", ai_rating: 3, ai, now: at });
      expect((await endSession(lib, at, "check")).calibration).toBeNull();
    }
  });

  // F1836
  test("starting Review keeps the ordered queue without sending every question to the screen", async () => {
    const lib = await tempLibrary();
    const item = await addText(lib, "# Spacing\n\nSpaced practice beats massed practice.");
    const exercise = (question: string) => writeNewCard(lib, { kind: "card", item: item.meta.id, skills: ["learning"], topics: [],
      content_type: "fact", question, answer: "A", rubric: [] });
    const live = exercise("Which practice?");
    exercise("When to practise?");
    await recordReview(lib, live.meta.id, { confidence: 2, rating: 3, now: new Date(Date.now() - 30.5 * 86400_000) });
    const args = ["due", "--start", "--source", item.meta.id, "--json"];
    const full = await ore(lib.root, args);
    expect(full.err).toBe("");
    const rows = JSON.parse(full.out) as import("../../cli/src/answers").DueEntry[];
    expect(rows.map((e) => e.question)).toEqual(["Which practice?", "When to practise?"]);
    const review = await ore(lib.root, [...args, "--review"]);
    expect(review.err).toBe("");
    const keep = rows.map(({ id, state, skills, due, retrievability, relearn }) => ({ id, state, skills, due, retrievability, relearn }));
    expect(JSON.parse(review.out)).toEqual(keep);
    const terminal = await ore(lib.root, ["due", "--start", "--source", item.meta.id, "--review"]);
    expect(terminal.out).toContain("Which practice?");
    // Review this source includes its unseen draft. The day’s total still follows the daily limit.
    const opening = await ore(lib.root, [...args, "--review", "--with-today"]);
    expect(opening.err).toBe("");
    const start = JSON.parse(opening.out) as import("../../cli/src/answers").ReviewOpening;
    expect(start.queue).toEqual(keep);
    expect(start.today?.due).toBe(1);
    // F2075
    expect(start).not.toHaveProperty("first");
    const openingFirst = await ore(lib.root, [...args, "--review", "--with-today", "--with-first"]);
    expect(openingFirst.err).toBe("");
    const shown = await ore(lib.root, ["card", "show", live.meta.id, "--review", "--json"]);
    expect(shown.err).toBe("");
    const { first, ...rest } = JSON.parse(openingFirst.out);
    const ordinary = JSON.parse(shown.out);
    expect(rest).toEqual(start);
    // Forecast dates use each command's wall clock.
    expect(first).toEqual({ ...ordinary, history: { ...ordinary.history, next: expect.any(Object) } });
    const empty = await ore(lib.root, [...args, "--limit", "0", "--review", "--with-today", "--with-first"]);
    expect(JSON.parse(empty.out)).toEqual({ today: start.today, queue: [] });
    const missing = await ore(lib.root, [...args, "--with-first"]);
    expect(missing.err).toContain("--with-first needs --with-today");
    const other = await ore(lib.root, ["due", "--skill", "other", "--review", "--with-today", "--json"]);
    expect(JSON.parse(other.out)).toEqual({ today: start.today, queue: [] });
    const limited = await ore(lib.root, ["due", "--review", "--with-today", "--limit", "0", "--json"]);
    expect(JSON.parse(limited.out)).toEqual({ today: start.today, queue: [] });
    const invalid = await ore(lib.root, ["due", "--with-today", "--json"]);
    expect(invalid.code).toBe(1);
    expect(invalid.err).toContain("--review --json");
  });

  test("excerpt returns only the opening words from a listed path, without refreshing or indexing the library", async () => {
    const lib = await tempLibrary();
    const item = await addText(lib, "# Spacing\n\n## How to learn\n\nSpace **practice** over [days](https://example.org/).\n\nAnother paragraph.");
    writeFileSync(paths.agents(lib), "My earlier copy");
    writeFileSync(join(lib.root, ".ore/agents-written"), "an older template");
    const r = await ore(lib.root, ["excerpt", relative(lib.root, item.docPath), "--json"]);
    expect(r.err).toBe("");
    expect(JSON.parse(r.out)).toEqual([{ id: item.meta.id, text: "Space practice over days." }]);
    expect(readFileSync(paths.agents(lib), "utf8")).toBe("My earlier copy");
    expect(readdirSync(join(lib.root, ".index"))).toEqual([]);
  });

  test("an edit with an unknown skill changes nothing, not even the title before it", async () => {
    const lib = await tempLibrary();
    const item = await addText(lib, "# Spacing\n\nSpaced practice beats massed practice.");
    const r = await ore(lib.root, ["edit", item.meta.id, "--title", "Changed", "--author", "Someone", "--skills", "missing", "--json"]);
    expect(r.code).not.toBe(0);
    const after = findItem(lib, item.meta.id).meta;
    expect(after.title).toBe(item.meta.title);
    expect(after.author).toBeUndefined();
  });

  test("add --for a question that isn't there adds nothing", async () => {
    const lib = await tempLibrary();
    const r = await ore(lib.root, ["add", "--stdin", "--for", "missing", "--no-enrich", "--json"], { stdin: "# Interleaving\n\nMixing problem types helps." });
    expect(r.code).not.toBe(0);
    expect(listItems(lib)).toHaveLength(0);
  });

  test("add and inbox --add refuse a skill that doesn't exist, as edit does", async () => {
    const lib = await tempLibrary();
    const add = await ore(lib.root, ["add", "--stdin", "--skill", "missing", "--no-enrich", "--json"], { stdin: "# Retrieval\n\nTesting yourself helps." });
    expect(add.code).not.toBe(0);
    expect(JSON.parse(add.out).error).toContain('unknown skill "missing"');
    expect(listItems(lib)).toHaveLength(0);
    const inbox = await ore(lib.root, ["inbox", "--add", "https://example.com/a", "--skill", "missing", "--json"]);
    expect(inbox.code).not.toBe(0);
    // A new library has Learning.
    expect((await ore(lib.root, ["add", "--stdin", "--skill", "learning", "--no-enrich", "--json"], { stdin: "# Retrieval\n\nTesting yourself helps." })).code).toBe(0);
  });

  test("an inbox import where every link fails exits non-zero and keeps them", async () => {
    const lib = await tempLibrary();
    const server = Bun.serve({ port: 0, fetch: () => new Response("gone", { status: 404 }) });
    try {
      // The link check wants a dot in the host, so the local server goes by 127.0.0.1.
      expect((await ore(lib.root, ["inbox", "--add", `http://127.0.0.1:${server.port}/missing`])).code).toBe(0);
      const r = await ore(lib.root, ["inbox", "--import", "--json"]);
      expect(r.code).not.toBe(0);
      expect(JSON.parse(r.out).failed).toHaveLength(1);
      expect(JSON.parse((await ore(lib.root, ["inbox", "--json"])).out)).toHaveLength(1);
    } finally {
      server.stop(true);
    }
  });

  test("card edit checks history before opening the editor (F1850)", async () => {
    const lib = await tempLibrary();
    const item = await addText(lib, "# Spacing\n\nSpaced practice beats massed practice.");
    const card = writeNewCard(lib, { kind: "card", item: item.meta.id, skills: [], topics: [], content_type: "fact", question: "Q?", answer: "A", rubric: [] });
    await recordReview(lib, card.meta.id, { rating: 3, confidence: 2 });
    const editor = join(lib.root, "test-editor");
    writeFileSync(editor, '#!/bin/sh\necho "Edited" >> "$1"\n', { mode: 0o700 });
    const edit = () => ore(lib.root, ["card", "edit", card.meta.id, "--json"], { env: { VISUAL: editor, EDITOR: editor } });
    const before = readFileSync(card.path);
    const away = join(lib.root, ".reviews.icloud");
    renameSync(paths.reviews(lib), away);
    expect((await edit()).code).toBe(1);
    expect(readFileSync(card.path)).toEqual(before);
    renameSync(away, paths.reviews(lib));
    const saved = await edit();
    expect(saved.code).toBe(0);
    expect(JSON.parse(saved.out)).toMatchObject({ answer: "A\nEdited", state: "live" });
    // Losing the history during the edit cannot turn an already saved edit into a failure.
    writeFileSync(editor, '#!/bin/sh\necho "Again" >> "$1"\nmv "$ORE_LIBRARY/reviews" "$ORE_LIBRARY/.reviews.icloud"\n');
    const again = await edit();
    expect(again.code).toBe(0);
    expect(JSON.parse(again.out)).toMatchObject({ answer: "A\nEdited\nAgain", state: "live" });
  });

  test("card edit reports a first rating saved while the editor was open (F1869)", async () => {
    const lib = await tempLibrary();
    const item = await addText(lib, "# Spacing\n\nSpaced practice beats massed practice.");
    const card = writeNewCard(lib, { kind: "card", item: item.meta.id, skills: [], topics: [], content_type: "fact", question: "Q?", answer: "A", rubric: [] });
    const editor = join(lib.root, "test-editor");
    writeFileSync(editor, `#!/bin/sh
set -e
bun "${CLI}" review ${card.meta.id} --rating 3 --confidence 2 >/dev/null
echo "Edited" >> "$1"
`, { mode: 0o700 });
    const result = await ore(lib.root, ["card", "edit", card.meta.id, "--json"], { env: { VISUAL: editor } });
    expect(result.code).toBe(0);
    expect(readReviews(lib)).toHaveLength(1);
    expect(JSON.parse(result.out)).toMatchObject({ answer: "A\nEdited", state: "live" });
  });

  test("card edit with an editor that fails exits non-zero, and --json stays JSON", async () => {
    const lib = await tempLibrary();
    const item = await addText(lib, "# Spacing\n\nSpaced practice beats massed practice.");
    const card = writeNewCard(lib, { kind: "card", item: item.meta.id, skills: [], topics: [], content_type: "fact", question: "Q?", answer: "A", rubric: [] });
    const editor = join(lib.root, "failed-editor");
    writeFileSync(editor, "#!/bin/sh\necho 'Editor failed to open'\nexit 7\n");
    chmodSync(editor, 0o755);
    const r = await ore(lib.root, ["card", "edit", card.meta.id, "--json"], { env: { VISUAL: editor, EDITOR: editor } });
    expect(r.code).not.toBe(0);
    expect(() => JSON.parse(r.out)).not.toThrow();
    expect(JSON.parse(r.out).error).toContain("editor");
  });

  async function exercise() {
    const lib = await tempLibrary();
    const item = await addText(lib, "# Spacing\n\nSpaced practice beats massed practice.");
    const { meta: { id } } = writeNewCard(lib, { kind: "prompt", item: item.meta.id, skills: [], topics: [], content_type: "concept", question: "Why space practice?", answer: "Recall over time", rubric: ["Recall", "Time"] });
    return { lib, id };
  }

  test("omitting confidence records no tap for typed, in-head and graded answers", async () => {
    const { lib, id } = await exercise();
    for (const flags of [["--answer=Recall"], ["--in-head"], ["--answer=Time", "--ai-rating=2", "--ai-by=mock grade@1"], []]) {
      const r = await ore(lib.root, ["review", id, "--rating=3", ...flags, "--json"]);
      expect(r.code).toBe(0);
    }
    expect((await ore(lib.root, ["review", id, "--rating=3", "--confidence=0", "--json"])).code).toBe(1);
    expect(readReviews(lib).map((r) => "confidence" in r)).toEqual([false, false, false, false]);
    expect((await ore(lib.root, ["review", "--help"])).out).toContain("[--confidence 1-3]");
  });

  const scene: import("../src/answer-drawing").AnswerDrawing = { v: 1, marks: [{ kind: "arrow", a: [0, 0], b: [560, 272] }, { kind: "label", at: [30, 40], text: "Private axis · 水" }] };
  test("drawing input reaches one review via stdin and the Mac go-ahead, never ordinary responses", async () => {
    const { lib, id } = await exercise();
    for (const app of [false, true]) {
      const saved = await ore(lib.root, [...(app ? ["--from-app"] : []), "review", id, "--rating=3", "--drawing", ...(app ? ["--answer=Rises"] : []), "--json"],
        { stdin: (app ? "G" : "") + JSON.stringify(scene) + "\n" });
      expect(saved.code).toBe(0);
      expect(saved.out + saved.err).not.toContain("Private axis");
      expect(JSON.parse(app ? saved.out.slice(1) : saved.out).card).toBe(id);
      const review = readReviews(lib).at(-1)!;
      expect(review.drawing).toEqual(scene);
      expect(review.answer).toBe(app ? "Rises" : undefined);
      expect(review.confidence).toBeUndefined();
    }
    expect(readReviews(lib)).toHaveLength(2);
    const show = await ore(lib.root, ["card", "show", id, "--review", "--json"]);
    expect(show.out).not.toContain("Private axis");
    expect(JSON.parse(show.out).history.reviews[0].drawing).toMatch(/^[a-f0-9]{16}$/);
  });

  test("bad drawing input neither saves nor undoes a review and never echoes scene data", async () => {
    const { lib, id } = await exercise();
    const kept = await recordReview(lib, id, { rating: 3 });
    const serialized = JSON.stringify(scene);
    const bad: [string[], string][] = [
      [["--undo=" + kept.ts], serialized], [["--in-head"], serialized], [["--ai-rating=3", "--ai-by=mock check@1"], serialized],
      [["--ai-by=mock check@1"], serialized], [[], "Private axis"], [[], ""], [[], JSON.stringify({ ...scene, "Private axis": true })],
      [[], JSON.stringify({ v: 1, marks: [] })], [[], JSON.stringify({ ...scene, v: 2 })],
    ];
    for (const [flags, stdin] of bad) {
      const r = await ore(lib.root, ["review", id, "--drawing", "--rating=2", ...flags, "--json"], { stdin });
      expect(r.code).toBe(1);
      expect(JSON.parse(r.out).error).toContain("--drawing");
      expect(r.out + r.err).not.toContain("Private axis");
      expect(readReviews(lib).map((x) => x.ts)).toEqual([kept.ts]);
    }
  });

  // F-new-review-ambiguous-dot
  for (const flag of ["--show-drawing", "--show-answer"]) test(`${flag} rejects ambiguous or write requests before reading a saved answer`, async () => {
    const { lib, id } = await exercise();
    const { ts } = await recordReview(lib, id, { rating: 3, drawing: scene });
    const line = lineId(readReviews(lib)[0]!);
    const read = [flag, ts, "--line", line];
    const bad = [
      ["--line=wrong", ...read], [flag, "wrong", ...read], ["--rating=2", ...read],
      [...read, "--undo", ts], [...read, "--answer=unrelated"], [...read, "--drawing"],
      [...read, flag === "--show-answer" ? "--show-drawing" : "--show-answer", ts], [...read, "extra"],
      [flag, ts, "--line="], [flag, ts, "--line=wrong"],
    ];
    if (flag === "--show-answer") bad.push([flag, ts]);
    for (const flags of bad) {
      const r = await ore(lib.root, ["review", id, ...flags, "--json"]);
      expect(r.code).toBe(1);
      expect(r.out + r.err).not.toContain("Private axis");
      expect(JSON.parse(r.out).error).toBeTruthy();
    }
    expect(readReviews(lib).map(lineId)).toEqual([line]);
    expect(readSessions(lib)).toEqual([]);
  });

  test("--show-answer reads exact attempts on demand without updating the library or session", async () => {
    const { lib, id } = await exercise();
    const answer = "First line\n  second line 雨";
    await recordReview(lib, id, { rating: 2, answer, elapsed_ms: 72, confidence: 3 });
    await recordReview(lib, id, { rating: 3, drawing: scene, answer: "Slope" });
    const show = await ore(lib.root, ["card", "show", id, "--review", "--json"]);
    const dots: import("../../cli/src/answers").CardHistory["reviews"] = JSON.parse(show.out).history.reviews;
    expect(show.out).not.toContain("First line");
    expect(show.out).not.toContain("Private axis");
    const text = dots[0]!, mixed = dots[1]!;
    expect(text.text).toMatch(/^[a-f0-9]{16}$/);
    expect(mixed.text).toBeUndefined();
    writeFileSync(paths.agents(lib), "previous rules");
    writeFileSync(join(lib.root, ".ore", "agents-written"), "old");
    for (const dot of dots) {
      const line = (dot.drawing ?? dot.text)!;
      const args = ["review", id, "--show-answer", dot.ts, "--line", line];
      expect(touches(args)).toEqual([]);
      const r = await ore(lib.root, [...args, "--json"]);
      expect(r.code).toBe(0);
      expect(r.err).toBe("");
      const got: import("../../cli/src/answers").ReviewAttempt = JSON.parse(r.out);
      expect(got).toEqual({ card: id, ts: dot.ts, line, rating: dot.rating, question: "Why space practice?",
        ...(dot.drawing ? { drawing: scene, answer: "Slope" } : { answer }) });
      expect(readFileSync(paths.agents(lib), "utf8")).toBe("previous rules");
    }
    expect(readReviews(lib)).toHaveLength(2);
    expect(readSessions(lib)).toEqual([]);
    expect((await ore(lib.root, ["review", id, "--undo", mixed.ts, "--json"])).code).toBe(0);
    const gone = await ore(lib.root, ["review", id, "--show-answer", mixed.ts, "--line", mixed.drawing!, "--json"]);
    expect(gone.code).toBe(1);
    expect(gone.out + gone.err).not.toContain("Private axis");
  });

  test("--show-drawing reads one exact live attempt and leaves the library and session alone", async () => {
    const { lib, id } = await exercise();
    const { ts } = await recordReview(lib, id, { rating: 3, answer: "Rises", drawing: scene });
    const line = lineId(readReviews(lib)[0]!);
    writeFileSync(paths.agents(lib), "previous rules");
    writeFileSync(join(lib.root, ".ore", "agents-written"), "old");
    for (const flags of [[], ["--line", line]]) {
      const args = ["review", id, "--show-drawing", ts, ...flags];
      expect(touches(args)).toEqual([]);
      const r = await ore(lib.root, [...args, "--json"]);
      expect(r.code).toBe(0);
      expect(r.err).toBe("");
      const attempt: import("../../cli/src/answers").DrawingAttempt = JSON.parse(r.out);
      expect(attempt).toEqual({ card: id, ts, line, rating: 3, answer: "Rises", drawing: scene });
      expect(readFileSync(paths.agents(lib), "utf8")).toBe("previous rules");
    }
    expect((await ore(lib.root, ["review", id, "--line", line, "--rating=2", "--json"])).code).toBe(1);
    expect(readReviews(lib)).toHaveLength(1);
    expect(readSessions(lib)).toEqual([]);
    expect((await ore(lib.root, ["review", id, "--undo", ts, "--json"])).code).toBe(0);
    expect((await ore(lib.root, ["review", id, "--show-drawing", ts, "--line", line, "--json"])).code).toBe(1);
  });

  test("an AI rating without its stamp is refused before anything is logged (D21)", async () => {
    const lib = await tempLibrary();
    const item = await addText(lib, "# Spacing\n\nSpaced practice beats massed practice.");
    const card = writeNewCard(lib, { kind: "card", item: item.meta.id, skills: [], topics: [], content_type: "fact", question: "Q?", answer: "A", rubric: [] });
    const r = await ore(lib.root, ["review", card.meta.id, "--rating", "3", "--confidence", "2", "--ai-rating", "2", "--json"]);
    expect(r.code).not.toBe(0);
    expect(JSON.parse(r.out).error).toContain("--ai-by");
    expect(readReviews(lib)).toHaveLength(0);
  });

  test("a feed that isn't there points at a command that works", async () => {
    const lib = await tempLibrary();
    const r = await ore(lib.root, ["feed", "set", "missing", "--name", "x", "--json"]);
    expect(r.code).not.toBe(0);
    const hint = JSON.parse(r.out).error.match(/`?ore (feed[^`;.]*)`?/)?.[1]?.trim().split(/\s+/) ?? [];
    expect(hint.length).toBeGreaterThan(0);
    expect((await ore(lib.root, [...hint, "--json"])).code).toBe(0);
  });

  // Real-use round 7: an exercise drafted from a prequestion before it kept its passages has none in its file.
  test("card show gives a prequestion's exercise the passages its prequestion's key points were found in", async () => {
    const lib = await tempLibrary();
    const item = await addText(lib, "# Agents\n\nWorkflows follow predefined code paths. Agents direct their own tool use.");
    const evidence = anchorEvidence(findItem(lib, item.meta.id).body, ["Agents direct their own tool use."]);
    await updateItemMeta(lib, item.meta.id, (m) => ({ ...m, prequestions: [{ q: "Why do agents differ?", points: [{ text: "Agents choose their steps", evidence }] }] }));
    const card = writeNewCard(lib, { kind: "prompt", item: item.meta.id, from: "prequestion", prequestion: 1, skills: [], topics: [], content_type: "concept", question: "Why do agents differ from workflows?", answer: "They choose their steps.", rubric: ["Agent chooses steps", "Workflow is fixed"] });
    expect(findCard(lib, card.meta.id).meta.evidence).toBeUndefined();
    for (const args of [["--review"], []]) expect(JSON.parse((await ore(lib.root, ["card", "show", card.meta.id, ...args, "--json"])).out).evidence).toEqual(evidence);
  });

  // F332: Review shows what `card set` answers, so it carries what `card show --review`
  // does, or an edit drops the history dots and "next in …" until the exercise is reopened.
  test("an exercise edited in review keeps its history: card set and card show answer as card show --review does", async () => {
    const lib = await tempLibrary();
    const item = await addText(lib, "# Spacing\n\nSpaced practice beats massed practice.");
    const card = writeNewCard(lib, { kind: "card", item: item.meta.id, skills: [], topics: [], content_type: "fact", question: "Q?", answer: "A", rubric: [] });
    expect((await ore(lib.root, ["review", card.meta.id, "--rating", "3", "--confidence", "3", "--json"])).code).toBe(0);
    const shown = JSON.parse((await ore(lib.root, ["card", "show", card.meta.id, "--review", "--json"])).out);
    expect(shown.history.reviews).toHaveLength(1);
    const saved = JSON.parse((await ore(lib.root, ["card", "set", card.meta.id, "--question", "New Q?", "--json"])).out);
    expect(saved.question).toBe("New Q?");
    // `next` is counted from now, so it moves a few milliseconds between the two runs.
    const past = (h: { reviews: unknown; gem: unknown; next: object }) => ({ reviews: h.reviews, gem: h.gem, next: Object.keys(h.next) });
    expect(past(saved.history)).toEqual(past(shown.history));
    expect(saved.in_head_ok).toBe(shown.in_head_ok);
    // F333: and the source's folder, where the images its text names are.
    expect(saved.source_dir).toBe(findItem(lib, item.meta.id).dir);
    expect(shown.source_dir).toBe(findItem(lib, item.meta.id).dir);
    // Bad version shows the original by a plain `card show`: the same shape.
    const original = JSON.parse((await ore(lib.root, ["card", "show", card.meta.id, "--json"])).out);
    expect(past(original.history)).toEqual(past(shown.history));
    expect(original.in_head_ok).toBe(shown.in_head_ok);
  });

  // F345 (review of #440): every card show and card set read the source's whole doc.md (a book
  // runs to megabytes) only to learn its folder.
  test("card show names the source's folder without reading its doc.md", async () => {
    const lib = await tempLibrary();
    const item = await addText(lib, "# Spacing\n\nSpaced practice beats massed practice.");
    const card = writeNewCard(lib, { kind: "card", item: item.meta.id, skills: [], topics: [], content_type: "fact", question: "Q?", answer: "A", rubric: [] });
    chmodSync(item.docPath, 0o000);
    try {
      const shown = JSON.parse((await ore(lib.root, ["card", "show", card.meta.id, "--json"])).out);
      expect(shown.source_dir).toBe(item.dir);
    } finally {
      chmodSync(item.docPath, 0o644);
    }
  });
});

describe("doctor", () => {
  test("a session or variant line that parses but isn't a record is reported", async () => {
    const lib = await tempLibrary();
    const item = await addText(lib, "# Spacing\n\nSpaced practice beats massed practice.");
    const card = writeNewCard(lib, { kind: "card", item: item.meta.id, skills: [], topics: [], content_type: "fact", question: "Q?", answer: "A", rubric: [] });
    mkdirSync(paths.sessions(lib), { recursive: true });
    writeFileSync(join(paths.sessions(lib), "2026-11.corruption.jsonl"), JSON.stringify({ id: "bad", event: "start", ts: "yesterday" }) + "\n");
    appendFileSync(paths.variants(lib, card.meta.id), JSON.stringify({ id: "bad", card: "no-card", question: "", answer: "" }) + "\n");
    const r = await doctor(lib);
    expect(r.issues.some((i) => i.path.includes("corruption.jsonl"))).toBe(true);
    expect(r.issues.some((i) => i.path.endsWith(".variants.jsonl"))).toBe(true);
  });

  test("retiring a card whose source is gone, as doctor suggests, clears the error", async () => {
    const lib = await tempLibrary();
    const item = await addText(lib, "# Spacing\n\nSpaced practice beats massed practice.");
    const card = writeNewCard(lib, { kind: "card", item: item.meta.id, skills: [], topics: [], content_type: "fact", question: "Q?", answer: "A", rubric: [] });
    const path = findCard(lib, card.meta.id).path;
    const rel = relative(lib.root, path);
    writeFileSync(path, readFileSync(path, "utf8").replace(`item: ${item.meta.id}`, "item: 01MISSINGSOURCE0000000000"));
    expect((await doctor(lib)).issues.some((i) => i.path === rel && i.level === "error")).toBe(true);
    expect((await ore(lib.root, ["card", "retire", card.meta.id, "--json"])).code).toBe(0);
    expect((await doctor(lib)).issues.filter((i) => i.path === rel)).toEqual([]);
  });
  test("ORE_CLOCK_OFFSET_MS runs ore that far ahead, as a tester's moved page clock asks (F739)", async () => {
    const lib = await tempLibrary();
    const item = await addText(lib, "# Spacing\n\nSpaced practice beats massed practice.");
    const card = writeNewCard(lib, { kind: "card", item: item.meta.id, skills: [], topics: [], content_type: "fact", question: "Q?", answer: "A", rubric: [] });
    const ahead = 3 * 86_400_000;
    const r = await ore(lib.root, ["review", card.meta.id, "--rating", "3", "--confidence", "2", "--json"], { env: { ORE_CLOCK_OFFSET_MS: String(ahead) } });
    expect(r.code).toBe(0);
    const at = Date.parse(readReviews(lib)[0]!.ts);
    expect(Math.abs(at - (Date.now() + ahead))).toBeLessThan(60_000);
  });
  test("with a moved clock, a file's age and the machine's boot still use the real time, so a lock or a prune never sees a fresh file as days old", async () => {
    const script = `import "${join(import.meta.dir, "../../cli/src/clock.ts")}"; import { realNow } from "${join(import.meta.dir, "../src/fsutil.ts")}"; console.log(JSON.stringify([Date.now(), realNow()]));`;
    const p = Bun.spawn(["bun", "-e", script], { env: { ...process.env, ORE_CLOCK_OFFSET_MS: String(3 * 86_400_000) }, stdout: "pipe" });
    const [shifted, real] = JSON.parse(await new Response(p.stdout).text()) as [number, number];
    expect(Math.abs(shifted - (Date.now() + 3 * 86_400_000))).toBeLessThan(60_000);
    expect(Math.abs(real - Date.now())).toBeLessThan(60_000);
  });
});

describe("what the app sends", () => {
  // The app starts a skill's Review with `due --skill=<id>`, and with nothing due asks for that skill's future
  // reviews to offer Practise anyway (F1140). The CLI refused --early without --source, the app took the failure
  // for "none", and the offer never showed (F1347).
  test("due --early lists one skill's future reviews, soonest first, as it does a source's", async () => {
    const lib = await tempLibrary();
    const item = await addText(lib, "# Spacing\n\nSpaced practice beats massed practice.");
    const card = (skills: string[], q: string) => writeNewCard(lib, { kind: "card", item: item.meta.id, skills, topics: [], content_type: "fact", question: q, answer: "A", rubric: [] });
    const [later, sooner, other] = [card(["learning"], "Later?"), card(["learning"], "Sooner?"), card([], "Filed nowhere?")];
    await recordReview(lib, later.meta.id, { confidence: 2, rating: 4 });
    await recordReview(lib, sooner.meta.id, { confidence: 2, rating: 3 });
    await recordReview(lib, other.meta.id, { confidence: 2, rating: 3 });
    const r = await ore(lib.root, ["due", "--skill=learning", "--early", "--json"]);
    expect(r.err).toBe("");
    expect((JSON.parse(r.out) as { id: string }[]).map((e) => e.id)).toEqual([sooner.meta.id, later.meta.id]);
    // Neither a source nor a skill named: there is no "everything, early".
    const bare = await ore(lib.root, ["due", "--early", "--json"]);
    expect(bare.code).not.toBe(0);
    expect(bare.err).toContain("--early needs --source or --skill");
  });

  // ⌘K sent what he typed as a bare argument: words that start with a dash ("-ing", "- /", "--force") were read
  // as flags and the search failed with "unknown option", and "--" alone turned --json into the query, which the
  // palette showed as a SyntaxError. A new skill's name went the same way. The app now sends both as --query=
  // and --name= (F1348; `opt` in apps/desktop/src/ore.ts says why free text goes in that form).
  test("search --query= and skills add --name= take words that start with a dash", async () => {
    const lib = await tempLibrary();
    await addText(lib, "# Suffixes\n\nThe ending -ing marks a gerund, and git push --force rewrites a branch.");
    for (const q of ["-ing", "- /", "--force", "--", "-ing marks"]) {
      const r = await ore(lib.root, ["search", `--query=${q}`, "--limit", "5", "--json"]);
      expect(r.err).toBe("");
      expect(JSON.parse(r.out)).toBeArray();
    }
    expect(JSON.parse((await ore(lib.root, ["search", "--query=--force", "--json"])).out) as unknown[]).toHaveLength(1);
    const named = await ore(lib.root, ["skills", "add", "--name=-1 habits", "--collection=", "--json"]);
    expect(named.err).toBe("");
    expect((JSON.parse(named.out) as { name: string }).name).toBe("-1 habits");
  });
});

test("show --annotations reports each active mark and its words once, leaving hidden plans out", async () => {
  const lib = await tempLibrary();
  const item = await addText(lib, "# Practice\n\nTry retrieval.");
  const a = addHighlight(item, { exact: "Try retrieval.", intent: "card", note: "Main idea" });
  const both = reviseAnnotation(item, a, { marks: ["card", "question", "apply"], questionText: "How often?", plan: "Sketch it" });
  const show = async () => (await ore(lib.root, ["show", item.meta.id, "--annotations"])).out;
  const shown = await show();
  expect(shown).toContain("Main idea");
  expect(shown).toContain("How often?");
  expect(shown).toContain("Sketch it");
  expect(shown.split(a.id)).toHaveLength(2);
  reviseAnnotation(item, both, { marks: ["card", "question"] });
  expect(await show()).not.toContain("Sketch it");
});
