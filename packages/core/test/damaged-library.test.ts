import { Database } from "bun:sqlite";
import { describe, expect, test } from "bun:test";
import { appendFileSync, cpSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, truncateSync, utimesSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { listCards, writeNewCard } from "../src/cards.ts";
import { openIndex, rebuildIndex } from "../src/db.ts";
import { doctor } from "../src/doctor.ts";
import { appendJsonl, readJsonl } from "../src/fsutil.ts";
import { addSnippet } from "../src/ingest/index.ts";
import { findItem, listItems, setItemPriority } from "../src/items.ts";
import { getNotes, setNotes } from "../src/notes.ts";
import { markSkillFolders } from "../src/skill-path.ts";
import { noteFiles } from "../src/links.ts";
import { recordReview } from "../src/study.ts";
import { openLibrary, paths } from "../src/library.ts";
import { readReviews } from "../src/reviews.ts";
import { loadParams } from "../src/scheduler.ts";
import { setAiModel } from "../src/ai/models.ts";
import { addSkill, arrangeSkills, loadSkills, matchSkill, setSkillLook } from "../src/skills.ts";
import { tempLibrary } from "./helpers.ts";

// The library as a real Mac, iCloud and a text editor leave it (stress test 2026-11-08).
describe("a damaged library", () => {
  test("an append after a last line that lost its newline keeps both records", async () => {
    const lib = await tempLibrary();
    const f = join(lib.root, "reviews", "x.jsonl");
    appendJsonl(f, { a: 1 });
    truncateSync(f, readFileSync(f).length - 1);
    appendJsonl(f, { b: 2 });
    expect(readJsonl(f)).toEqual([{ a: 1 }, { b: 2 }]);
  });

  test("a review line out of range is skipped, not fatal", async () => {
    const lib = await tempLibrary();
    const state = { due: "2026-11-01T00:00:00.000Z", stability: 1, difficulty: 5, elapsed_days: 0, scheduled_days: 1, reps: 1, lapses: 0, state: 2 };
    const good = { ts: "2026-11-01T10:00:00.000Z", card: "C1", confidence: 2, rating: 3, state_before: state, state_after: state };
    const log = join(paths.reviews(lib), "2026-11.jsonl");
    mkdirSync(dirname(log), { recursive: true });
    // Each way a line can't be replayed (the read checks these by hand, for speed): a rating out of range, not whole
    // or not a number, a state missing, null or a list, a time or an exercise that isn't text.
    const bad = [{ rating: 5 }, { rating: 2.5 }, { state_after: undefined }, { rating: 0 }, { rating: "3" }, { rating: null }, { state_before: null }, { state_before: [] }, { state_after: "x" }, { ts: 5 }, { card: 7 }, { card: undefined }];
    const lines = [good, ...bad.map((b, i) => ({ ...good, ts: `2026-11-${String(i + 2).padStart(2, "0")}T10:00:00.000Z`, ...b }))];
    writeFileSync(log, lines.map((l) => JSON.stringify(l)).join("\n") + "\n");
    expect(readReviews(lib).map((r) => r.ts)).toEqual([good.ts]);
    const report = await doctor(lib);
    expect(report.issues.filter((i) => i.message.includes("not a valid review")).length).toBe(bad.length);
    // Text that is no date stopped Home and Review for every exercise.
    writeFileSync(log, [good, { ...good, ts: "2026-14-05T17:00:00.000Z" }].map((l) => JSON.stringify(l)).join("\n") + "\n");
    expect(readReviews(lib).map((r) => r.ts)).toEqual([good.ts]);
    expect((await doctor(lib)).issues.find((i) => i.message.includes("is not a date"))?.message).toContain("line 2");
  });

  test("a damaged fsrs-params.json falls back to the default weights", async () => {
    const lib = await tempLibrary();
    // Cut off, or whole but with fewer weights than this FSRS has (an older version saved 19).
    writeFileSync(paths.fsrsParams(lib), JSON.stringify({ w: Array(19).fill(1) }));
    expect(loadParams(lib)).toBeUndefined();
    writeFileSync(paths.fsrsParams(lib), '{"w":[0.2,1.2,');
    expect(loadParams(lib)).toBeUndefined();
    const report = await doctor(lib);
    expect(report.issues.some((i) => i.path === "fsrs-params.json")).toBe(true);
  });

  test("skills.yaml with one bad look value still loads, and doctor names it", async () => {
    const lib = await tempLibrary();
    const text = readFileSync(paths.skills(lib), "utf8").replace("priority: P1", "priority: high\n    color: violet");
    writeFileSync(paths.skills(lib), text);
    const ai = loadSkills(lib).skills[0]!;
    expect(ai.color).toBeUndefined();
    expect(ai.priority).toBe("P2");
    const report = await doctor(lib);
    expect(report.issues.filter((i) => i.path === "skills.yaml").map((i) => i.message).join("\n")).toContain('color "violet"');
  });

  test("a skill saved with an empty name shows its id, and doctor names it (Codex sweep 4)", async () => {
    const lib = await tempLibrary();
    const first = loadSkills(lib).skills[0]!;
    writeFileSync(paths.skills(lib), readFileSync(paths.skills(lib), "utf8").replace(`name: ${first.name}`, 'name: ""'));
    expect(loadSkills(lib).skills[0]!.name).toBe(first.id);
    const report = await doctor(lib);
    expect(report.issues.filter((i) => i.path === "skills.yaml").map((i) => i.message).join("\n")).toContain("no name");
  });

  // Every screen read it, but a drag in the sidebar saved and then failed, and Settings › AI › Model and
  // renaming that skill failed outright: the writes still read the file strictly.
  test("skills.yaml with one bad look value can still be written", async () => {
    const lib = await tempLibrary();
    writeFileSync(paths.skills(lib), readFileSync(paths.skills(lib), "utf8").replace("priority: P1", "priority: P1\n    color: violet"));
    const ids = loadSkills(lib).skills.map((s) => s.id);
    const moved = await arrangeSkills(lib, [{ collection: "", skills: [...ids.slice(1), ids[0]!] }]);
    expect(moved.map((s) => s.id)).toEqual([...ids.slice(1), ids[0]!]);
    expect((await setSkillLook(lib, "ai", { name: "Machine learning" })).name).toBe("Machine learning");
    expect(await setAiModel(lib, "claude", "claude-sonnet-5-5")).toBe("claude-sonnet-5-5");
    expect(readFileSync(paths.skills(lib), "utf8")).toContain("color: violet"); // his line, left for him to fix
  });

  test("skills.yaml that can't be read says which skill and what to do", async () => {
    const lib = await tempLibrary();
    writeFileSync(paths.skills(lib), readFileSync(paths.skills(lib), "utf8").replace("name: AI", "nam: AI"));
    expect(() => loadSkills(lib)).toThrow(/skill 1 \(id ai\) has no usable name\. Fix it in a text editor/);
    writeFileSync(paths.skills(lib), "");
    expect(() => loadSkills(lib)).toThrow(/skills\.yaml in your library is empty/);
  });

  test("a library missing only skills.yaml is not a missing library", async () => {
    const lib = await tempLibrary();
    await addSnippet(lib, { text: "Retrieval practice beats rereading." });
    renameSync(paths.skills(lib), join(lib.root, ".skills.yaml.icloud"));
    expect(() => openLibrary(lib.root)).toThrow(/skills\.yaml is missing from your library.*iCloud/);
    expect(() => openLibrary(join(lib.root, "nowhere"))).toThrow(/^no library at/);
  });

  test("an add killed before its doc.md was written leaves a folder doctor names (Codex sweep 4)", async () => {
    const lib = await tempLibrary();
    const dir = join(paths.items(lib), "2026", "big-notes-01KX0000000000000000000000");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, ".source.md.123.456.tmp"), "half a source");
    const report = await doctor(lib);
    expect(report.issues.find((i) => i.message.includes("an add that stopped before it finished"))?.path).toBe("items/2026/big-notes-01KX0000000000000000000000");
  });

  // F1906
  test("a missing document leaves its notes in place and asks for recovery instead of deletion", async () => {
    const lib = await tempLibrary();
    const dir = join(paths.items(lib), "2026", "my reading");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "notes.md"), "My annotations");
    const report = await doctor(lib, { fix: true });
    expect(report.issues[0]?.message).not.toContain("delete this folder");
    expect(report.issues[0]?.message).toContain("restore");
    expect(readFileSync(join(dir, "notes.md"), "utf8")).toBe("My annotations");
  });

  test("doctor does not advise deleting an empty Finder folder as an interrupted import", async () => {
    const lib = await tempLibrary();
    const year = join(paths.items(lib), "2026");
    mkdirSync(join(year, "untitled folder"), { recursive: true });
    const renamed = join(year, "Previously imported");
    mkdirSync(renamed);
    writeFileSync(join(renamed, ".DS_Store"), "Finder");
    expect((await doctor(lib)).issues).toEqual([]);
    writeFileSync(join(renamed, ".source.md.123.456.tmp"), "half a source");
    expect((await doctor(lib)).issues).toMatchObject([{ code: "incomplete", path: "items/2026/Previously imported" }]);
  });

  test("a source folder renamed in Finder still opens", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Retrieval practice beats rereading." });
    renameSync(item.dir, join(dirname(item.dir), "My agents notes"));
    expect(findItem(lib, item.meta.id).meta.title).toBe(item.meta.title);
    expect((await doctor(lib)).issues.some((i) => i.message.includes(`rename it back to end in -${item.meta.id}`))).toBe(true);
  });

  test("a skill's folder renamed in Finder keeps its note, and what he writes next goes into it (F1080)", async () => {
    const lib = await tempLibrary();
    await setNotes(lib, { skill: "learning" }, "Spacing beats cramming.\n");
    const dir = join(paths.skillNotes(lib), "learning");
    renameSync(dir, join(paths.skillNotes(lib), "Learning (old name)"));
    expect(getNotes(lib, { skill: "learning" }).text).toBe("Spacing beats cramming.\n");
    await setNotes(lib, { skill: "learning" }, "Spacing beats cramming.\n\nAnd sleep.\n");
    expect(existsSync(dir)).toBe(false);
    expect(readFileSync(join(paths.skillNotes(lib), "Learning (old name)", "notes.md"), "utf8")).toContain("And sleep.");
    await rebuildIndex(lib);
    expect(noteFiles(lib).some((n) => n.from.kind === "skill" && n.from.id === "learning")).toBe(true);
  });

  test("a skill's folder renamed onto another skill's id is not taken for that skill's, and a copy of a folder is not a second note (F1080)", async () => {
    const lib = await tempLibrary();
    await addSkill(lib, "Chess");
    await setNotes(lib, { skill: "learning" }, "Spacing beats cramming.\n");
    renameSync(join(paths.skillNotes(lib), "learning"), join(paths.skillNotes(lib), "chess"));
    expect(getNotes(lib, { skill: "chess" }).text).toBe("");
    await setNotes(lib, { skill: "chess" }, "Openings.\n");
    expect(getNotes(lib, { skill: "learning" }).text).toBe("Spacing beats cramming.\n");
    expect(getNotes(lib, { skill: "chess" }).text).toBe("Openings.\n");
    cpSync(join(paths.skillNotes(lib), "chess"), join(paths.skillNotes(lib), "chess copy"), { recursive: true });
    expect(noteFiles(lib).filter((n) => n.from.kind === "skill" && n.from.id === "learning").length).toBe(1);
  });

  test("a skill folder from before Ore marked them is marked when the skills are next listed, so a rename after that is followed (F1080)", async () => {
    const lib = await tempLibrary();
    const dir = join(paths.skillNotes(lib), "learning");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "notes.md"), "An old note.\n");
    markSkillFolders(lib);
    renameSync(dir, join(paths.skillNotes(lib), "renamed"));
    expect(getNotes(lib, { skill: "learning" }).text).toBe("An old note.\n");
  });

  test("a skill's folder moved into a folder of his own under skills/ keeps its note, and search still finds it (real-use round 16)", async () => {
    const lib = await tempLibrary();
    await setNotes(lib, { skill: "learning" }, "Spacing beats nestedneedle cramming.\n");
    mkdirSync(join(paths.skillNotes(lib), "Work"));
    renameSync(join(paths.skillNotes(lib), "learning"), join(paths.skillNotes(lib), "Work", "workshop-learning"));
    expect(getNotes(lib, { skill: "learning" }).text).toBe("Spacing beats nestedneedle cramming.\n");
    rebuildIndex(lib);
    const index = openIndex(lib);
    try {
      expect(index.search("nestedneedle").map((h) => [h.kind, h.ref])).toEqual([["skill-notes", "learning"]]);
    } finally {
      index.close();
    }
  });

  test("search opens a renamed skill folder's note by the skill's id and shows the skill's name, not the folder's (real-use round 16)", async () => {
    const lib = await tempLibrary();
    await setNotes(lib, { skill: "learning" }, "Tinkerneedle workshop plan.\n");
    renameSync(join(paths.skillNotes(lib), "learning"), join(paths.skillNotes(lib), "workshop-learning"));
    rebuildIndex(lib);
    const index = openIndex(lib);
    try {
      expect(index.search("tinkerneedle").map((h) => [h.kind, h.ref, h.title])).toEqual([["skill-notes", "learning", "Notes: Learning"]]);
    } finally {
      index.close();
    }
  });

  test("a renamed skill folder's note edited again, then its folder deleted, leaves one search row and then none (real-use round 16)", async () => {
    const lib = await tempLibrary();
    await setNotes(lib, { skill: "learning" }, "Staleneedle one.\n");
    const hits = () => {
      const index = openIndex(lib);
      try { return index.search("staleneedle").map((h) => h.ref); } finally { index.close(); }
    };
    expect(hits()).toEqual(["learning"]);
    const dir = join(paths.skillNotes(lib), "workshop-learning");
    renameSync(join(paths.skillNotes(lib), "learning"), dir);
    expect(hits()).toEqual(["learning"]);
    await setNotes(lib, { skill: "learning" }, "Staleneedle two, longer.\n");
    expect(hits()).toEqual(["learning"]);
    rmSync(dir, { recursive: true });
    expect(hits()).toEqual([]);
  });

  test("a copy of a skill's folder kept in a folder of his own is not taken for the skill's (real-use round 16)", async () => {
    const lib = await tempLibrary();
    await setNotes(lib, { skill: "learning" }, "The live note.\n");
    const live = join(paths.skillNotes(lib), "workshop-learning");
    renameSync(join(paths.skillNotes(lib), "learning"), live);
    mkdirSync(join(paths.skillNotes(lib), "Archive"));
    cpSync(live, join(paths.skillNotes(lib), "Archive", "learning-old"), { recursive: true });
    writeFileSync(join(paths.skillNotes(lib), "Archive", "learning-old", "notes.md"), "An old copy.\n");
    expect(getNotes(lib, { skill: "learning" }).text).toBe("The live note.\n");
  });

  test("a source whose folder he renamed and then copied still opens, as the one the lists show (real-use round 16)", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Retrieval practice beats rereading.", skills: ["learning"] });
    const renamed = join(dirname(item.dir), "retrieval-workshop");
    renameSync(item.dir, renamed);
    cpSync(renamed, join(dirname(item.dir), "Backup-retrieval"), { recursive: true });
    expect(listItems(lib).filter((i) => i.meta.id === item.meta.id).length).toBe(1);
    expect(findItem(lib, item.meta.id).dir).toBe(listItems(lib).find((i) => i.meta.id === item.meta.id)!.dir);
  });

  test("a source folder renamed in Finder stays in the index, with its notes and the importance its exercises are scheduled by (F561)", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Retrieval practice beats rereading.", skills: ["learning"] });
    await setItemPriority(lib, item.meta.id, "P3");
    const card = writeNewCard(lib, { kind: "card", item: item.meta.id, skills: ["learning"], topics: [], content_type: "fact", question: "What beats rereading?", answer: "Retrieval practice.", rubric: [] });
    await recordReview(lib, card.meta.id, { rating: 3, confidence: 2, now: new Date("2026-06-01T12:00:00Z") });
    await setNotes(lib, item.meta.id, "uniqueneedle in my note");
    const look = () => {
      const index = openIndex(lib);
      try {
        return { items: index.items().map((i) => i.id), hits: index.search("uniqueneedle").length, card: index.cards().find((c) => c.id === card.meta.id)?.fsrs?.due };
      } finally {
        index.close();
      }
    };
    const before = look();
    renameSync(item.dir, join(dirname(item.dir), "My renamed source"));
    expect(look()).toEqual(before);
    rebuildIndex(lib);
    expect(look()).toEqual(before);
    // Named back as Ore names it: still the one source.
    renameSync(join(dirname(item.dir), "My renamed source"), item.dir);
    expect(look()).toEqual(before);
  });

  test("a copied source folder or card file lists once, and search finds it once", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Retrieval practice beats rereading." });
    cpSync(item.dir, `${item.dir} 2`, { recursive: true });
    const card = writeNewCard(lib, { kind: "card", item: item.meta.id, skills: [], topics: [], content_type: "fact", question: "What beats rereading?", answer: "Retrieval practice.", rubric: [] });
    cpSync(card.path, card.path.replace(/\.md$/, " 2.md"));
    expect(listItems(lib).map((i) => i.meta.id)).toEqual([item.meta.id]);
    expect(listCards(lib).map((c) => c.meta.id)).toEqual([card.meta.id]);
    const index = openIndex(lib);
    try {
      expect(index.search("retrieval").filter((h) => h.kind === "item").length).toBe(1);
    } finally {
      index.close();
    }
    expect((await doctor(lib)).issues.some((i) => i.message.startsWith("a copy of"))).toBe(true);
  });

  test("two folders ending in the same id open as the one listed (F176)", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Retrieval practice beats rereading." });
    const copy = join(dirname(item.dir), `duplicate-${item.meta.id}`);
    cpSync(item.dir, copy, { recursive: true });
    const listed = listItems(lib).find((i) => i.meta.id === item.meta.id)!;
    expect(findItem(lib, item.meta.id).dir).toBe(listed.dir);
    expect(findItem(lib, item.meta.id.slice(-8)).dir).toBe(listed.dir);
  });

  test("a renamed folder deleted after a search leaves no hits behind", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Interleaving mixes problem types." });
    const moved = join(dirname(item.dir), "agents (old)");
    renameSync(item.dir, moved);
    openIndex(lib).close();
    rmSync(moved, { recursive: true });
    const index = openIndex(lib);
    try {
      expect(index.search("interleaving")).toEqual([]);
    } finally {
      index.close();
    }
  });

  test("reindex builds a damaged index from scratch", async () => {
    const lib = await tempLibrary();
    await addSnippet(lib, { text: "Interleaving mixes problem types." });
    openIndex(lib).close();
    writeFileSync(paths.index(lib), "not a database ".repeat(400));
    for (const f of [`${paths.index(lib)}-wal`, `${paths.index(lib)}-shm`]) rmSync(f, { force: true });
    expect(rebuildIndex(lib).errors).toEqual([]);
    const index = openIndex(lib);
    try {
      expect(index.search("interleaving")).not.toEqual([]);
    } finally {
      index.close();
    }
  });

  // Deleting the file from under another \`ore\` that holds it fails that one with "disk I/O error".
  test("reindex while another process holds the index's write lock waits, then fails without deleting it", async () => {
    const lib = await tempLibrary();
    openIndex(lib).close();
    const other = new Database(paths.index(lib));
    other.exec("pragma busy_timeout = 0");
    other.exec("begin immediate");
    try {
      expect(() => rebuildIndex(lib)).toThrow(/locked|busy/i);
      expect(existsSync(paths.index(lib))).toBe(true);
      expect(other.query("select count(*) as n from files").get()).toBeDefined();
    } finally {
      other.exec("rollback");
      other.close();
    }
  }, 20_000);

  test("reindexes run at once all succeed", async () => {
    const lib = await tempLibrary();
    await addSnippet(lib, { text: "Spacing beats massing." });
    openIndex(lib).close();
    const cli = join(import.meta.dir, "../../cli/src/ore.ts");
    const runs = Array.from({ length: 10 }, () => Bun.spawn(["bun", cli, "reindex", "--json"], { env: { ...process.env, ORE_LIBRARY: lib.root }, stdout: "ignore", stderr: "pipe" }));
    const codes = await Promise.all(runs.map((p) => p.exited));
    expect(codes.filter((c) => c !== 0)).toEqual([]);
    expect(rebuildIndex(lib).errors).toEqual([]);
  }, 30_000);

  test("a skill typed with an accent and pasted from a Mac file name is one skill", async () => {
    const lib = await tempLibrary();
    await addSkill(lib, "Café");
    await expect(addSkill(lib, "Café")).rejects.toThrow(/already exists/);
    expect(matchSkill(loadSkills(lib).skills, "CAFÉ")?.name).toBe("Café");
  });

  test("two skills with one id are a doctor error", async () => {
    const lib = await tempLibrary();
    appendFileSync(paths.skills(lib), "  - id: AI\n    name: AI again\n    priority: P2\n");
    expect((await doctor(lib)).issues.some((i) => i.message.includes('two skills have the id "ai"'))).toBe(true);
  });

  test("a stale .git/index.lock is reported, and --fix clears it", async () => {
    const lib = await tempLibrary();
    if (!existsSync(join(lib.root, ".git"))) return;
    const lock = join(lib.root, ".git", "index.lock");
    writeFileSync(lock, "");
    const old = (Date.now() - 5 * 60_000) / 1000;
    utimesSync(lock, old, old);
    expect((await doctor(lib)).issues.some((i) => i.message.includes("library history has stopped saving"))).toBe(true);
    await doctor(lib, { fix: true });
    expect(existsSync(lock)).toBe(false);
  });

  test("a cut-off session or variants log line is reported", async () => {
    const lib = await tempLibrary();
    mkdirSync(paths.sessions(lib), { recursive: true });
    writeFileSync(join(paths.sessions(lib), "2026-11.jsonl"), '{"id":"S1","ts":"2026-11-0');
    expect((await doctor(lib)).issues.some((i) => i.path.startsWith("sessions/") && i.message.includes("cut off"))).toBe(true);
  });

  test("doctor calls the renamed folder the copy, never the one Ore shows", async () => {
    const lib = await tempLibrary();
    const { item } = await addSnippet(lib, { text: "Retrieval practice beats rereading." });
    cpSync(item.dir, join(dirname(item.dir), "aaa renamed"), { recursive: true });
    const copy = (await doctor(lib)).issues.find((i) => i.message.startsWith("a copy of"));
    expect(copy?.path).toContain("aaa renamed");
  });

  test("a folder whose ore init was cut off before skills.yaml can be set up again", async () => {
    const lib = await tempLibrary();
    rmSync(paths.skills(lib));
    expect(() => openLibrary(lib.root)).toThrow(/^no library at/);
  });

  test("a damaged index is rebuilt by reindex", async () => {
    const lib = await tempLibrary();
    await addSnippet(lib, { text: "Spacing beats massing." });
    openIndex(lib).close();
    writeFileSync(paths.index(lib), "not a database at all, just junk bytes ".repeat(200));
    for (const f of [`${paths.index(lib)}-wal`, `${paths.index(lib)}-shm`]) rmSync(f, { force: true });
    expect(rebuildIndex(lib).errors).toEqual([]);
  });

  test("a review line from an older build without confidence still counts", async () => {
    const lib = await tempLibrary();
    const state = { due: "2026-11-01T00:00:00.000Z", stability: 1, difficulty: 5, elapsed_days: 0, scheduled_days: 1, reps: 1, lapses: 0, state: 2 };
    mkdirSync(paths.reviews(lib), { recursive: true });
    writeFileSync(join(paths.reviews(lib), "2026-11.jsonl"), JSON.stringify({ ts: "2026-11-01T10:00:00.000Z", card: "C1", rating: 3, state_before: state, state_after: state }) + "\n");
    expect(readReviews(lib).length).toBe(1);
  });
});
