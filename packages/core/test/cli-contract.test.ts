// What an agent relies on when it drives `ore` (Codex sweep 3, cli): a command that fails changes nothing
// and exits non-zero, `--json` stays JSON, and what doctor suggests clears what it found.
import { describe, expect, test } from "bun:test";
import { addHighlight, reviseAnnotation } from "../src/annotations.ts";
import { appendFileSync, chmodSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { findCard, writeNewCard } from "../src/cards.ts";
import { doctor } from "../src/doctor.ts";
import { addText } from "../src/ingest/index.ts";
import { findItem, listItems, updateItemMeta } from "../src/items.ts";
import { anchorEvidence } from "../src/ai/check.ts";
import { paths } from "../src/library.ts";
import { readReviews } from "../src/reviews.ts";
import { recordReview } from "../src/study.ts";
import { tempLibrary } from "./helpers.ts";

const CLI = join(import.meta.dir, "../../cli/src/ore.ts");

async function ore(root: string, args: string[], opts: { stdin?: string; env?: Record<string, string> } = {}) {
  const p = Bun.spawn(["bun", CLI, ...args], { env: { ...process.env, ORE_LIBRARY: root, ORE_NO_ENRICH: "1", ...opts.env }, stdin: opts.stdin === undefined ? "ignore" : new Blob([opts.stdin]), stdout: "pipe", stderr: "pipe" });
  const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
  return { out, err, code };
}

describe("the CLI as an agent drives it", () => {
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
    // Home stays on the question it asks while it is due, its words read again.
    const last = start.queue.at(-1)!;
    const on = JSON.parse((await ore(lib.root, [...args, "--review", "--with-today", "--with-first", "--open-on", last.id])).out);
    expect(start.queue.length).toBeGreaterThan(1);
    expect(on.queue).toEqual([last, ...start.queue.slice(0, -1)]);
    expect(on.first.id).toBe(last.id);
    const gone = JSON.parse((await ore(lib.root, [...args, "--review", "--with-today", "--with-first", "--open-on", "c_gone"])).out);
    expect(gone.queue).toEqual(start.queue);
    const missing = await ore(lib.root, [...args, "--with-first"]);
    expect(missing.err).toContain("--with-first needs --with-today");
    const other = await ore(lib.root, ["due", "--skill", "other", "--review", "--with-today", "--json"]);
    expect(JSON.parse(other.out)).toEqual({ today: start.today, queue: [] });
    const limited = await ore(lib.root, ["due", "--review", "--with-today", "--limit", "0", "--json"]);
    expect(JSON.parse(limited.out)).toEqual({ today: start.today, queue: [] });
    // One missed a moment ago waits its turn, whoever asks for it.
    const missed = await ore(lib.root, ["review", last.id, "--rating", "1", "--json"]);
    expect(missed.err).toBe("");
    const after = async (...more: string[]) => JSON.parse((await ore(lib.root, [...args, "--review", "--with-today", "--with-first", ...more])).out).queue as { id: string; relearn: boolean }[];
    const order = await after();
    expect(order.find((e) => e.id === last.id)?.relearn).toBe(true);
    expect((await after("--open-on", last.id)).map((e) => e.id)).toEqual(order.map((e) => e.id));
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

  // F2571: it opened on the first of its question's passages, whatever the exercise asks.
  test("an exercise from a source's question opens on the passage it asks about, kept in its file or not", async () => {
    const lib = await tempLibrary();
    const quotes = ["Greedy methods are fast to run.", "A greedy search can stop at a local maximum.", "Knapsack problems have a weight limit."];
    const item = await addText(lib, `# Greedy\n\n${quotes.join(" ")}`);
    const evidence = anchorEvidence(findItem(lib, item.meta.id).body, quotes);
    await updateItemMeta(lib, item.meta.id, (m) => ({ ...m, prequestions: [{ q: "When is greedy a poor choice?", points: [{ text: "It can stop early", evidence }] }] }));
    for (const own of [{ evidence }, {}]) {
      const card = writeNewCard(lib, { kind: "prompt", item: item.meta.id, from: "prequestion", prequestion: 1, ...own, skills: [], topics: [], content_type: "concept", question: "Why can a greedy search end far from the best setting?", answer: "It stops at a local maximum.", rubric: ["Stops at a local maximum", "Never looks past it"] });
      const shown = JSON.parse((await ore(lib.root, ["card", "show", card.meta.id, "--review", "--json"])).out);
      expect(shown.evidence.map((e: { exact: string }) => e.exact)).toEqual([quotes[1], quotes[0], quotes[2]]);
    }
  });

  test("a review with no confidence records none, as a valid line", async () => {
    const lib = await tempLibrary();
    const item = await addText(lib, "# Spacing\n\nSpaced practice beats massed practice.");
    const card = writeNewCard(lib, { kind: "card", item: item.meta.id, skills: [], topics: [], content_type: "fact", question: "Q?", answer: "A", rubric: [] });
    expect((await ore(lib.root, ["review", card.meta.id, "--rating", "3", "--json"])).code).toBe(0);
    const [r] = readReviews(lib);
    expect(r!.rating).toBe(3);
    expect("confidence" in r!).toBe(false);
    expect((await doctor(lib)).issues.filter((i) => i.message.includes("valid review"))).toEqual([]);
    expect((await ore(lib.root, ["review", card.meta.id, "--rating", "3", "--confidence", "4", "--json"])).code).not.toBe(0);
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

  // An exercise drafted from a prequestion found in ⌘K opened its source where he last read, with nothing marked.
  test("search says where an exercise no highlight made comes from: its passage, or the source's note", async () => {
    const lib = await tempLibrary();
    const item = await addText(lib, "# Odds\n\nWe judge odds by what comes to mind.");
    const base = { kind: "card" as const, item: item.meta.id, skills: [], topics: [], content_type: "fact" as const, answer: "Vividness", rubric: [] };
    const quote = "what comes to mind";
    const passage = anchorEvidence(item.body, [quote])[0]!;
    writeNewCard(lib, { ...base, question: "Why might a fire feel zebra likely?", from: "prequestion", prequestion: 1, evidence: [passage] });
    writeNewCard(lib, { ...base, question: "What did you call giraffe odds?", from: "notes" });
    // Its file under another exercise's id: found as before, only without a place.
    const copy = writeNewCard(lib, { ...base, question: "What is an okapi?", from: "notes" });
    renameSync(copy.path, copy.path.replace(copy.meta.id, "01MBZZZZZZZZZZZZZZZZZZZZZZ"));
    const origin = async (word: string) => (JSON.parse((await ore(lib.root, ["search", word, "--json"])).out) as { origin?: unknown }[])[0]!.origin;
    expect(await origin("zebra")).toEqual({ exact: quote, start: passage.start, end: passage.end });
    expect(await origin("giraffe")).toBe("note");
    expect(await origin("okapi")).toBeUndefined();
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
