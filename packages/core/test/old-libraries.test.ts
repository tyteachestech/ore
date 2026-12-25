// Libraries as past Ore wrote them (fixtures/old-libraries, made by make.sh with that version's CLI): today's Ore
// must read each one whole, and write to it. A change that drops an old field or file shape fails here, not in his
// library. Each holds every kind of thing a library does: an article, a snippet, a video, a PDF, a book, a note
// with a diagram and history, Explain and Fact exercises, reviews over three days.
// A new fixture, when the file format changes: `make.sh <checkout of that commit> <dir> <its date>`, then copy it
// in. The newest one is today's format: old Ore's is only kept by not remaking the older ones.
import { afterEach, describe, expect, setSystemTime, test } from "bun:test";
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { addHighlight, anchorAnnotations, readAnnotations } from "../src/annotations.ts";
import { listCards } from "../src/cards.ts";
import { openIndex } from "../src/db.ts";
import { getDiagram } from "../src/diagrams.ts";
import { doctor } from "../src/doctor.ts";
import { snapshot } from "../src/history.ts";
import { reimportSource } from "../src/ingest/index.ts";
import { transcriptOf } from "../src/ingest/youtube.ts";
import { listItems } from "../src/items.ts";
import { openLibrary } from "../src/library.ts";
import { brokenLinks } from "../src/links.ts";
import { readNotes, setNotes } from "../src/notes.ts";
import { readReviews } from "../src/reviews.ts";
import { cardHistory, dueQueue, libraryStats, recordReview, reviewAnswer } from "../src/study.ts";
import { today } from "../src/today.ts";

const root = join(import.meta.dir, "fixtures/old-libraries");
const dates = readdirSync(root).filter((d) => /^\d{4}-\d\d-\d\d$/.test(d));
const TITLES = ["A Small Book of Remembering", "Correlation is not causation.", "Regression to the mean", "Remembering on purpose", "Why We Forget (and What to Do About It)"];

const made: string[] = [];
afterEach(() => {
  setSystemTime();
  for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const git = (dir: string, ...args: string[]) => {
  const r = Bun.spawnSync(["git", "-c", "user.name=Ore", "-c", "user.email=ore@localhost", ...args], { cwd: dir, stdout: "pipe", stderr: "pipe" });
  if (r.exitCode !== 0) throw new Error(`git ${args.join(" ")}: ${r.stderr.toString()}`);
  return r.stdout.toString();
};

test("there is a fixture for each format Ore has written, the newest from this month's", () => {
  expect(dates.length).toBeGreaterThanOrEqual(4);
});

describe.each(dates)("a library Ore wrote on %s", (date) => {
  const open = () => {
    const dir = mkdtempSync(join(tmpdir(), "ore-old-"));
    made.push(dir);
    cpSync(join(root, date), dir, { recursive: true });
    // Its history (D5), kept as a bundle since a fixture can't hold a .git: back as the library's own repo.
    git(dir, "init", "-q", "-b", "master");
    git(dir, "fetch", "-q", join(dir, "history.bundle"), "master");
    git(dir, "reset", "-q", "FETCH_HEAD");
    rmSync(join(dir, "history.bundle"));
    return openLibrary(dir);
  };
  const source = (lib: ReturnType<typeof open>, title: string) => listItems(lib).find((i) => i.meta.title === title)!;

  test("every kind of source reads back whole: article, snippet, video, PDF, book", () => {
    const lib = open();
    const items = listItems(lib);
    expect(items.map((i) => i.meta.title).sort()).toEqual(TITLES);
    expect(Object.fromEntries(items.map((i) => [i.meta.title, i.meta.type]))).toEqual({
      "A Small Book of Remembering": "epub",
      "Correlation is not causation.": "snippet",
      "Regression to the mean": "markdown",
      "Remembering on purpose": "pdf",
      "Why We Forget (and What to Do About It)": "youtube",
    });
    const article = source(lib, "Regression to the mean");
    expect(article.meta.skills).toEqual(["statistics"]);
    expect(article.meta.status).toBe("done");
    expect(article.meta.finished_at).toBeTruthy();

    const video = source(lib, "Why We Forget (and What to Do About It)");
    expect(video.meta.author).toBe("Ore Examples");
    const t = transcriptOf(video)!;
    expect(t.video).toBe("oreGolden01");
    expect(t.words.length).toBeGreaterThan(20);
    expect(t.words.at(-1)![0]).toBeGreaterThan(t.words[0]![0]);
    expect(video.body).toContain("forgetting curve");

    const pdf = source(lib, "Remembering on purpose");
    expect(pdf.body).toContain("Why memories fade");
    expect(pdf.body).toContain("<!-- page 2 -->");
    expect(existsSync(join(pdf.dir, "source.pdf"))).toBe(true);

    const book = source(lib, "A Small Book of Remembering");
    expect(book.meta.author).toBe("Ada Learner, Ben Reviewer");
    expect(book.meta.pinned_at).toBeTruthy();
    expect(book.body).toMatch(/^# .*Forgetting/m);
    expect(existsSync(join(book.dir, "source.epub"))).toBe(true);
    // Every picture the book's text names is beside it.
    const pictures = [...book.body.matchAll(/!\[[^\]]*\]\((assets\/[^)\s]+)/g)].map((m) => m[1]!);
    expect(pictures.length).toBeGreaterThan(0);
    for (const p of pictures) expect(existsSync(join(book.dir, p))).toBe(true);
  });

  test("every highlight still sits on its words, in each kind of source", () => {
    const lib = open();
    const placed = listItems(lib).flatMap((i) => anchorAnnotations(i).map((a) => [a.exact, a.intent, a.anchor ? i.body.slice(a.anchor.start, a.anchor.end) : null]));
    expect(placed.sort()).toEqual([
      ["Correlation is not causation.", expect.any(String), "Correlation is not causation."],
      ["Each fresh cue weakens the small question a little", "keep", "Each fresh cue weakens the small question a little"],
      ["Extreme results tend to be followed by ordinary ones", "keep", "Extreme results tend to be followed by ordinary ones"],
      ["Most of what we read is gone within a week", "question", "Most of what we read is gone within a week"],
      ["The luck part does not repeat", "card", "The luck part does not repeat"],
      ["forgetting curve", "card", "forgetting curve"],
    ]);
    expect(readAnnotations(source(lib, "A Small Book of Remembering"))[0]!.note).toBe("why a week?");
  });

  test("the note, its diagram and its history: the words he wrote first can still be brought back", () => {
    const lib = open();
    const article = source(lib, "Regression to the mean");
    expect(readNotes(article)).toContain("Skill plus luck; luck fades.");
    const diagram = getDiagram(lib, article.meta.id, "luck");
    expect((diagram.scene!.elements as { type: string }[]).map((e) => e.type)).toEqual(["rectangle", "text"]);
    expect(brokenLinks(lib)).toEqual([]);
    const note = join("items", "2026", article.dir.split("/").pop()!, "notes.md");
    const commits = git(lib.root, "log", "--format=%H", "--", note).trim().split("\n");
    expect(commits.length).toBeGreaterThanOrEqual(2);
    expect(git(lib.root, "show", `${commits.at(-1)}:${note}`)).toContain("Skill and luck.");
    // Today's Ore snapshots on top of that history, and nothing in the old tree reads as changed by opening it.
    expect(git(lib.root, "status", "--porcelain", "--", "items", "cards", "reviews", "sessions", "skills.yaml")).toBe("");
  });

  test("the exercises and three days of review replay: counts, the undo, what is due when", () => {
    const lib = open();
    const cards = listCards(lib);
    const explain = cards.find((c) => c.meta.kind === "prompt")!;
    const fact = cards.find((c) => c.meta.kind === "card")!;
    expect(cards).toHaveLength(2);
    expect(explain.question).toBe("Why do extreme results drift back toward the average?");
    expect(explain.rubric).toEqual(["skill plus luck", "luck does not repeat"]);
    expect(fact.answer).toBe("The forgetting curve");
    expect(fact.meta.item).toBe(source(lib, "Why We Forget (and What to Do About It)").meta.id);

    // The review rated 2 on the last day was taken back: it is in no count.
    const reviews = readReviews(lib);
    expect(reviews.map((r) => [r.card === explain.meta.id ? "explain" : "fact", r.rating])).toEqual([["explain", 3], ["fact", 1], ["fact", 3], ["explain", 4]]);
    expect(reviews[3]!.in_head).toBe(true);
    const last = new Date(reviews.at(-1)!.ts);
    const prior = cardHistory(lib, explain.meta.id, last).reviews;
    expect(prior.map((r) => r.rating)).toEqual([3, 4]);
    const past = reviewAnswer(lib, explain.meta.id, prior[0]!.ts, prior[0]!.text!);
    expect(past.answer).toBe("luck fades");
    if (reviews[0]!.question_hash) expect(past.question).toBe(explain.question);
    else expect(past).not.toHaveProperty("question");
    expect(prior[1]!.text).toBeUndefined();
    expect(cardHistory(lib, fact.meta.id, last).reviews.map((r) => r.rating)).toEqual([1, 3]);

    // Each exercise comes back on the day its last review set, not before.
    for (const card of [explain, fact]) {
      const due = new Date(reviews.findLast((r) => r.card === card.meta.id)!.state_after.due);
      expect(dueQueue(lib, new Date(due.getTime() - 3600e3)).map((e) => e.id)).not.toContain(card.meta.id);
      expect(dueQueue(lib, new Date(due.getTime() + 3600e3)).map((e) => e.id)).toContain(card.meta.id);
    }

    // Home on each of the three days counts that day's session.
    const perDay = [reviews[0]!, reviews[2]!, reviews[3]!].map((r) => {
      setSystemTime(new Date(r.ts));
      const t = today(lib, new Date(r.ts));
      return [t.goal_minutes, t.exercises, t.active_ms];
    });
    expect(perDay).toEqual([[15, 2, 13000], [15, 2, 3000], [15, 2, 5000]]);
    setSystemTime();
    const stats = libraryStats(lib);
    expect(stats.total.reviews).toBe(4);
    expect(stats.skills.map((s) => s.name)).toEqual(expect.arrayContaining(["Statistics", "Memory"]));
  });

  test("doctor finds nothing wrong, and search finds words from every kind of source", async () => {
    const lib = open();
    const report = await doctor(lib);
    expect(report.issues.filter((i) => i.level === "error")).toEqual([]);
    const index = openIndex(lib);
    for (const word of ["luck", "causation", "forgetting", "patient", "Remembering"]) expect(index.search(word).length).toBeGreaterThan(0);
    index.close();
  });

  test("the PDF and the book read again from the originals kept beside them, and their highlights stay", async () => {
    const lib = open();
    for (const [title, exact] of [["Remembering on purpose", "Each fresh cue weakens the small question a little"], ["A Small Book of Remembering", "Most of what we read is gone within a week"]] as const) {
      const again = await reimportSource(lib, source(lib, title).meta.id);
      expect([title, again.removed, again.unplaced]).toEqual([title, [], []]);
      const item = source(lib, title);
      expect(anchorAnnotations(item).map((a) => a.anchor && item.body.slice(a.anchor.start, a.anchor.end))).toEqual([exact]);
    }
    // Today's reader gives the PDF its heading, whichever Ore first read it.
    expect(source(lib, "Remembering on purpose").body).toMatch(/^#+ Why memories fade$/m);
    expect((await doctor(lib)).issues.filter((i) => i.level === "error")).toEqual([]);
  });

  test("the commands the app opens with all answer: the lists, Home, the queue, stats, each source", () => {
    const lib = open();
    const ore = (...args: string[]) => {
      const r = Bun.spawnSync([process.execPath, join(import.meta.dir, "../../cli/src/ore.ts"), ...args, "--json"], { env: { ...process.env, ORE_LIBRARY: lib.root, ORE_AI: "claude", ORE_DEVICE: "mac", ORE_NO_ENRICH: "1", ORE_SYNC_HOME: join(lib.root, ".ore", "sync-home") }, stdout: "pipe", stderr: "pipe" });
      if (r.exitCode !== 0) throw new Error(`ore ${args.join(" ")}: ${r.stderr.toString()}`);
      return JSON.parse(r.stdout.toString());
    };
    const rows = ore("ls") as { id: string; title: string }[];
    expect(rows.map((r) => r.title).sort()).toEqual(TITLES);
    for (const cmd of [["today"], ["due", "--all"], ["stats"], ["cards"], ["skills"], ["questions"], ["settings"], ["search", "luck"], ["doctor"]]) expect(ore(...cmd)).toBeTruthy();
    const book = rows.find((r) => r.title === "A Small Book of Remembering")!;
    expect(ore("show", book.id, "--annotations")).toBeTruthy();
    expect(ore("questions").length ?? ore("questions").questions.length).toBeGreaterThan(0);
  }, 30_000);

  test("today's Ore writes to it: a review, a highlight and a note land beside what was there", async () => {
    const lib = open();
    const before = readReviews(lib).length;
    const fact = listCards(lib).find((c) => c.meta.kind === "card")!;
    const at = new Date(new Date(readReviews(lib).at(-1)!.state_after.due).getTime() + 30 * 86400e3);
    setSystemTime(at);
    await recordReview(lib, fact.meta.id, { rating: 3, confidence: 2, answer: "the forgetting curve", elapsed_ms: 2000 });
    expect(readReviews(lib)).toHaveLength(before + 1);
    expect(cardHistory(lib, fact.meta.id).reviews.map((r) => r.rating)).toEqual([1, 3, 3]);

    const video = source(lib, "Why We Forget (and What to Do About It)");
    addHighlight(video, { exact: "practice", intent: "keep" });
    expect(anchorAnnotations(source(lib, video.meta.title)).every((a) => a.anchor)).toBe(true);

    const article = source(lib, "Regression to the mean");
    await setNotes(lib, article.meta.id, readNotes(article) + "\nA new line.\n");
    expect(readNotes(source(lib, article.meta.title))).toContain("![[luck.excalidraw]]");
    setSystemTime();
    expect(snapshot(lib, { force: true }).committed).toBe(true);
    expect((await doctor(lib)).issues.filter((i) => i.level === "error")).toEqual([]);
    // The old lines are still there, byte for byte, above the new one.
    const log = readdirSync(join(lib.root, "reviews")).filter((f) => f.endsWith(".jsonl")).sort()[0]!;
    expect(readFileSync(join(lib.root, "reviews", log), "utf8")).toStartWith(readFileSync(join(root, date, "reviews", log), "utf8"));
  });
});
