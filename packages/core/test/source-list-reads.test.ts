import { expect, test } from "bun:test";
import { copyFileSync, cpSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";
import { Database } from "bun:sqlite";
import { rebuildIndex, syncIndex } from "../src/db";
import { cachedCatalog, documentDiskStamp, sourceCatalog } from "../src/catalog";
import { choice } from "../src/catalog-cache";
import { paths } from "../src/library";
import { answerQuestion } from "../src/questions";
import { dueQueue, libraryStats } from "../src/study";
import { addHighlight, reviseAnnotation } from "../src/annotations";
import { addSnippet } from "../src/ingest";
import { createItem, findItem, readItemDir, renameItem, setItemArchived, setItemPinned } from "../src/items";
import type { Library } from "../src/library";
import { tempLibrary } from "./helpers";
import { ulid } from "../src/ids";
import { readProbe } from "./helpers/read-probe";

// F1962
test("Feed checks the document again when a saved file stamp is damaged", () => {
  expect(documentDiskStamp('[["doc.md"],"21.5:32:12:14:27"]')).toBe("12:14:27");
  for (const stamp of ["", "not json", "null", '{"1":"21:32:foo"}', '[[],"bad:stamp:foo"]', '[[],"21:32:"]']) {
    expect(documentDiskStamp(stamp)).toBeUndefined();
  }
});

const listing = (lib: Library, options: object) => readProbe(lib, `
  const { itemCommands } = await import(core + "../../cli/src/cmd-items.ts");
  active = true;
  const result = (await itemCommands.ls.run([], ${JSON.stringify(options)})).data;
`);

const skillList = (lib: Library, cmd: "questions" | "tries" | "backlinks", options: object = { skill: "learning" }) => readProbe(lib, `
  const { itemCommands } = await import(core + "../../cli/src/cmd-items.ts");
  active = true;
  const result = (await itemCommands.${cmd}.run([], ${JSON.stringify(options)})).data;
`);

test("a skill reads indexed questions across commands and sees answers and later device edits", async () => {
  const lib = await tempLibrary();
  const { item, annotation } = await addSnippet(lib, { text: "Why space practice?", intent: "question", skills: ["learning"] });
  const a = await createItem(lib, { type: "markdown", title: "Unrelated", body: "Leave this alone." });
  expect(listing(lib, { all: true }).result.items).toMatchObject([{ id: a.meta.id }]);
  const questions = skillList(lib, "questions");
  expect(questions.result).toMatchObject([{ id: annotation.id, status: "open", typed: true }]);
  expect(questions.reads.filter((p) => p.startsWith(paths.items(lib)))).toEqual([]);
  reviseAnnotation(item, annotation, { status: "done", answers: [{ text: "Space it.", ts: new Date().toISOString(), item: a.meta.id }] });
  const now = skillList(lib, "questions");
  expect(now.result).toMatchObject([{ id: annotation.id, status: "done", answers: [{ item_title: "Unrelated" }] }]);
  expect(now.reads).not.toContain(a.docPath);
  await renameItem(lib, a.meta.id, "Source of answer");
  expect(skillList(lib, "questions").result[0].answers[0].item_title).toBe("Source of answer");
  writeFileSync(join(item.dir, "annotations.phone.jsonl"), JSON.stringify({ ...annotation, rev: 4, status: "deleted" }) + "\n");
  expect(skillList(lib, "questions").result).toEqual([]);
  expect(listing(lib, {}).result).toMatchObject([{ id: a.meta.id }]);
});

test("the skill and Trying now use the indexed try until its heading or plan changes", async () => {
  const lib = await tempLibrary();
  const a = await createItem(lib, { type: "markdown", title: "Work", body: "## Today\n\nWrite a lead.", skills: ["learning"] });
  const mark = addHighlight(a, { exact: "Write a lead.", intent: "apply", note: "Before lunch" });
  listing(lib, { all: true });
  for (const options of [{ skill: "learning" }, { now: true }]) {
    const tried = skillList(lib, "tries", options);
    expect(tried.result).toMatchObject([{ id: mark.id, section: "Today", active: true, note: "Before lunch" }]);
    expect(tried.reads.filter((p) => p.startsWith(paths.items(lib)))).toEqual([]);
  }
  writeFileSync(a.docPath, readFileSync(a.docPath, "utf8").replace("Today", "Later"));
  expect(skillList(lib, "tries").result[0].section).toBe("Later");
  reviseAnnotation(a, mark, { note: "Evening" });
  expect(skillList(lib, "tries", { now: true }).result[0].note).toBe("Evening");
  await setItemArchived(lib, a.meta.id, true);
  expect(skillList(lib, "tries", { now: true }).result).toEqual([]);
});

test("Linked from opens from the catalog and changes with the note or title", async () => {
  const lib = await tempLibrary();
  const a = await createItem(lib, { type: "markdown", title: "Context", body: "A thought." });
  const note = join(a.dir, "notes.md");
  writeFileSync(note, "## See also\n\n- [Learn](ore:skill/learning) and [Learn](ore:skill/learning).\n\n`[Code](ore:skill/learning)`");
  listing(lib, { all: true });
  const links = skillList(lib, "backlinks");
  expect(links.result).toMatchObject([{ from: { id: a.meta.id, title: "Context" }, heading: "See also", line: "Learn and Learn." }]);
  expect(links.reads.filter((p) => p.startsWith(paths.items(lib)))).toEqual([]);
  await renameItem(lib, a.meta.id, "Updated");
  expect(skillList(lib, "backlinks").result[0].from.title).toBe("Updated");
  writeFileSync(note, "No links here now.");
  expect(skillList(lib, "backlinks").result).toEqual([]);
});

test("the last list is scoped to its library, never scans the sources, and is disposable", async () => {
  const lib = await tempLibrary();
  const a = await createItem(lib, { type: "markdown", title: "Before", body: "A few words." });
  const cached = { all: true, cached: true };
  expect(listing(lib, cached).result).toBeNull();
  listing(lib, { all: true });
  await renameItem(lib, a.meta.id, "After");
  const last = listing(lib, cached);
  expect(last.result.items).toMatchObject([{ title: "Before" }]);
  expect([...last.reads, ...last.checks].filter((p) => p.startsWith(paths.items(lib)))).toEqual([]);
  expect(listing(await tempLibrary(), cached).result).toBeNull();
  expect(listing(lib, { all: true }).result.items).toMatchObject([{ title: "After" }]);
  rebuildIndex(lib);
  expect(listing(lib, cached).result).toBeNull();
  writeFileSync(paths.index(lib), "not a database");
  expect(listing(lib, cached).result).toBeNull();
  expect(listing(lib, { all: true }).result.items).toMatchObject([{ title: "After" }]);
  rmSync(paths.index(lib));
  expect(listing(lib, { all: true }).result.items).toMatchObject([{ title: "After" }]);
  expect(listing(lib, cached).result.items).toMatchObject([{ title: "After" }]);
});

test("one catalog lists active and archived sources across processes and rereads only changed text", async () => {
  const lib = await tempLibrary();
  const a = await createItem(lib, { type: "markdown", title: "Keep", body: "One two three" });
  const b = await createItem(lib, { type: "markdown", title: "Old", body: "Four five" });
  await setItemArchived(lib, b.meta.id, true);
  const first = listing(lib, { all: true });
  expect(first.result.items.map((i: { title: string }) => i.title).sort()).toEqual(["Keep", "Old"]);
  expect(first.result.items.find((i: { id: string }) => i.id === b.meta.id).archived_at).toBeTruthy();
  expect(first.reads.filter((p) => p.endsWith("/doc.md")).sort()).toEqual([a.docPath, b.docPath].sort());
  const active = listing(lib, {});
  expect(active.result).toMatchObject([{ title: "Keep", words: 3 }]);
  expect(active.reads.filter((p) => p.endsWith("/doc.md"))).toEqual([]);
  await renameItem(lib, b.meta.id, "New");
  const gone = listing(lib, { archived: true });
  expect(gone.result).toMatchObject([{ title: "New" }]);
  expect(gone.reads.filter((p) => p.endsWith("/doc.md"))).toEqual([b.docPath]);
});

// Begin with only the Finder copy listed. The original path wins when
// both folders are readable, even when it contains an earlier version.
async function listedCopy(archived = false) {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "article", title: "Original", body: "Recall improves memory." });
  const id = item.meta.id, copy = item.dir + " copy";
  if (archived) await setItemArchived(lib, id, true);
  renameSync(item.dir, copy);
  expect(sourceCatalog(lib)[0]?.dir).toBe(copy);
  cpSync(copy, item.dir, { recursive: true });
  return { lib, item, id, copy, earlier: join(lib.root, "Earlier"), offload: () => renameSync(copy, join(dirname(copy), "." + basename(copy) + ".icloud")) };
}

// F2111, F2117
for (const archived of [true, false]) test(`the list keeps the new title and archive status during a copy download (${archived ? "archive" : "restore"})`, async () => {
  const { lib, item, id, offload } = await listedCopy(!archived);
  await renameItem(lib, id, "Updated");
  await setItemArchived(lib, id, archived);
  if (!archived) mkdirSync(join(paths.items(lib), ".2001.icloud"));
  const changed = listing(lib, { ids: id }).result[0];
  expect(changed).toMatchObject({ dir: item.dir, title: "Updated" });
  expect(!!changed.archived_at).toBe(archived);
  offload();
  for (let run = 0; run < 2; run++) {
    const row = listing(lib, { all: true }).result.items[0];
    expect(row).toMatchObject({ dir: item.dir, title: "Updated", unavailable: expect.stringMatching(/copy.*Finder/) });
    expect(!!row.archived_at).toBe(archived);
    expect(() => findItem(lib, id)).toThrow(/copy.*Finder/);
  }
});

async function latestArchivedCopy() {
  const setup = await listedCopy();
  const { lib, item, id, earlier, copy } = setup;
  renameSync(item.dir, earlier);
  await renameItem(lib, id, "Latest");
  await setItemArchived(lib, id, true);
  expect(sourceCatalog(lib)[0]?.dir).toBe(copy);
  renameSync(earlier, item.dir);
  return setup;
}

// F2115, F2121
for (const batch of [false, true]) test(`an interrupted direct read cannot select an older copy for the next list (${batch ? "batch" : "single"})`, async () => {
  const { lib, item, id, copy, offload } = await latestArchivedCopy();
  const blocked = batch ? await createItem(lib, { type: "article", title: "Second", body: "Read later." }) : item;
  const marker = join(blocked.dir, ".notes.md.icloud");
  writeFileSync(marker, "");
  const { result } = readProbe(lib, `
    const { itemCommands } = await import(core + "../../cli/src/cmd-items.ts");
    const result = await itemCommands.ls.run([], { ids: "${id},${blocked.meta.id}" }).catch(e => e.message);
  `);
  expect(result).toMatch(/Finder/);
  rmSync(marker);
  offload();
  for (let run = 0; run < 2; run++)
    expect(sourceCatalog(lib)[0]).toMatchObject({ dir: copy, meta: { title: "Latest", archived_at: expect.any(String) }, unavailable: expect.stringMatching(/copy.*Finder/) });
});

// F2123
for (const next of ["renamed", "unchanged", "targeted"]) test(`a delayed targeted read cannot undo a newer selection (${next})`, async () => {
  const { lib, item, id, earlier, copy, offload } = await latestArchivedCopy();
  const note = join(item.dir, "notes.md"), doc = join(copy, "doc.md");
  writeFileSync(note, "The earlier note.");
  const { result } = readProbe(lib, `
    let newer;
    // Complete a second lookup while the first is still reading notes.
    mock.module("node:fs", () => ({ ...fs, readFileSync(p, ...args) {
      const text = read(p, ...args);
      if (p === ${JSON.stringify(note)}) {
        const original = ${JSON.stringify(item.dir)}, earlier = ${JSON.stringify(earlier)}, doc = ${JSON.stringify(doc)};
        fs.renameSync(original, earlier);
        if (${next === "renamed"}) fs.writeFileSync(doc, read(doc, "utf8").replace("Latest", "Newer"));
        if (${next === "targeted"}) newer = listedSourceRows(lib, ["${id}"])[0];
        else {
          sourceCatalog(lib);
          newer = cachedCatalog(lib)[0];
        }
        fs.renameSync(earlier, original);
      }
      return text;
    }}));
    const { sourceCatalog, cachedCatalog, listedSourceRows } = await import(core + "catalog.ts");
    const { itemCommands } = await import(core + "../../cli/src/cmd-items.ts");
    const older = (await itemCommands.ls.run([], { ids: "${id}" })).data[0];
    const result = { older, newer };
  `);
  const title = next === "renamed" ? "Newer" : "Latest";
  expect(result.older).toMatchObject({ dir: item.dir, title: "Original" });
  expect(result.newer).toMatchObject({ dir: copy, meta: { title, archived_at: expect.any(String) } });
  offload();
  for (let run = 0; run < 2; run++)
    expect(sourceCatalog(lib)[0]).toMatchObject({ dir: copy, meta: { title, archived_at: expect.any(String) }, unavailable: expect.stringMatching(/copy.*Finder/) });
});

// F2130
for (const overlap of [false, true]) test(`only overlapping targeted reads supersede an entire selection (${overlap ? "shared source" : "independent"})`, async () => {
  const { lib, item, id, copy, offload } = await listedCopy();
  const neighbor = await createItem(lib, { type: "article", title: "Neighbor", body: "Read next." });
  await renameItem(lib, id, "Updated");
  await setItemArchived(lib, id, true);
  const note = join(item.dir, "notes.md");
  writeFileSync(note, "A note.");
  const refs = overlap ? [id, neighbor.meta.id] : [id];
  const { result } = readProbe(lib, `
    let newer;
    mock.module("node:fs", () => ({ ...fs, readFileSync(p, ...args) {
      const text = read(p, ...args);
      if (p === ${JSON.stringify(note)}) newer = listedSourceRows(lib, ["${neighbor.meta.id}"])[0];
      return text;
    }}));
    const { listedSourceRows } = await import(core + "catalog.ts");
    const older = listedSourceRows(lib, ${JSON.stringify(refs)});
    const result = { older, newer };
  `);
  expect(result.older.map((row: { meta: { id: string } }) => row.meta.id)).toEqual(refs);
  expect(result.older[0]).toMatchObject({ dir: item.dir, meta: { title: "Updated", archived_at: expect.any(String) } });
  expect(result.newer.dir).toBe(neighbor.dir);
  offload();
  for (let run = 0; run < 2; run++) {
    const row = sourceCatalog(lib).find(row => row.meta.id === id);
    expect(row).toMatchObject({ dir: overlap ? copy : item.dir, meta: { title: overlap ? "Original" : "Updated" }, unavailable: expect.stringMatching(/copy.*Finder/) });
    expect(!!row?.meta.archived_at).toBe(!overlap);
    expect(() => findItem(lib, id)).toThrow(/copy.*Finder/);
  }
});

// F2122
for (const removed of [false, true]) test(`a targeted refresh retires an old selection when the second copy is gone (${removed ? "removed" : "restored"})`, async () => {
  const { lib, item, id, earlier, copy, offload } = await listedCopy();
  await renameItem(lib, id, "Earlier selection");
  await setItemArchived(lib, id, true);
  expect(listing(lib, { ids: id }).result[0].archived_at).toBeTruthy();
  renameSync(item.dir, earlier);
  if (removed) {
    const away = join(lib.root, "Removed");
    renameSync(copy, away);
    expect(listing(lib, { ids: id.toLowerCase() }).result).toEqual([]);
    renameSync(away, copy);
  } else {
    await setItemArchived(lib, id, true);
    await setItemArchived(lib, id, false);
    const row = listing(lib, { ids: id }).result[0];
    expect(row.dir).toBe(copy);
    expect(row.archived_at).toBeUndefined();
  }
  offload();
  renameSync(earlier, item.dir);
  for (let run = 0; run < 2; run++) {
    const row = sourceCatalog(lib)[0];
    expect(row).toMatchObject({ dir: copy, meta: { title: "Original" }, unavailable: expect.stringMatching(/copy.*Finder/) });
    expect(row?.meta.archived_at).toBeUndefined();
  }
});

// F2114
for (const updated of [false, true]) test(`a complete list supersedes a direct read when an old path returns (${updated ? "renamed" : "unchanged"})`, async () => {
  const { lib, item, id, copy, earlier, offload } = await listedCopy();
  await renameItem(lib, id, "Earlier selection");
  expect(listing(lib, { ids: id }).result[0].title).toBe("Earlier selection");
  renameSync(item.dir, earlier);
  if (updated) {
    await renameItem(lib, id, "Later selection");
    await setItemArchived(lib, id, true);
  }
  const title = updated ? "Later selection" : "Original";
  expect(listing(lib, { all: true }).result.items).toMatchObject([{ dir: copy, title }]);
  offload();
  renameSync(earlier, item.dir);
  for (let run = 0; run < 2; run++) {
    const row = sourceCatalog(lib)[0];
    expect(row).toMatchObject({ dir: copy, meta: { title }, unavailable: expect.stringMatching(/copy.*Finder/) });
    expect(!!row?.meta.archived_at).toBe(updated);
  }
});

// F2119
for (const [intent, edit] of [["question", { ts: "not-a-date" }], ["apply", { id: "truncated" }]] as const)
  test(`a readable device record allows the saved list and Feed to reopen (${intent})`, async () => {
    const lib = await tempLibrary();
    const item = await createItem(lib, { type: "article", title: "Learn", body: "Try recall." });
    const other = await createItem(lib, { type: "article", title: "Neighbor", body: "Next article." });
    const mark = addHighlight(item, { exact: item.body, intent });
    const log = readdirSync(item.dir).find(name => name.endsWith(".jsonl"))!;
    writeFileSync(join(item.dir, log), JSON.stringify({ ...mark, ...edit }) + "\n");
    for (let run = 0; run < 2; run++) {
      expect(sourceCatalog(lib).find(row => row.dir === item.dir)?.[intent === "question" ? "questions" : "tries"]).toMatchObject([edit]);
      const { result, reads } = readProbe(lib, `
        const { itemCommands } = await import(core + "../../cli/src/cmd-items.ts");
        const { feedCommands } = await import(core + "../../cli/src/cmd-feed.ts");
        active = true;
        const result = [(await itemCommands.ls.run([], { all: true, cached: true })).data,
          (await feedCommands.feed.run([], { cached: true })).data];
      `);
      expect(result).toMatchObject([{ items: [{ dir: item.dir }, { dir: other.dir }] }, { posts: [] }]);
      expect(reads.filter(p => p.startsWith(paths.items(lib)))).toEqual([]);
    }
  });

// F2106
test("a waiting book leaves unchanged questions and plans on disk", async () => {
  const lib = await tempLibrary();
  for (const intent of ["question", "apply"] as const) {
    const item = await createItem(lib, { type: "article", title: intent, body: "Recall improves memory." });
    addHighlight(item, { exact: item.body, intent });
    if (intent === "apply") await renameItem(lib, item.meta.id, "New plan");
  }
  const book = await createItem(lib, { type: "article", title: "Book", body: "My book." });
  const dir = join(book.dir, "..", "My book");
  renameSync(book.dir, dir);
  sourceCatalog(lib);
  renameSync(join(dir, "doc.md"), join(dir, ".doc.md.icloud"));
  const probe = listing(lib, { all: true });
  expect(probe.result.items).toHaveLength(3);
  expect(probe.reads.filter(p => p.startsWith(paths.items(lib)) && p.endsWith(".jsonl"))).toEqual([]);
});

// F2112
test("study excludes cached questions and plans while their source is unavailable", async () => {
  const lib = await tempLibrary();
  const source = async (title: string) => {
    const item = await createItem(lib, { type: "article", title, body: "A question. A plan.", skills: ["learning"] });
    addHighlight(item, { exact: "A question.", intent: "question" });
    addHighlight(item, { exact: "A plan.", intent: "apply" });
    return item;
  };
  const book = await source("Book"), other = await source("Other");
  sourceCatalog(lib);
  writeFileSync(join(book.dir, ".annotations.phone.jsonl.icloud"), "");
  const row = sourceCatalog(lib).find(row => row.dir === book.dir)!;
  for (const command of ["questions", "tries"] as const) {
    expect(row[command]).toHaveLength(1);
    const { result } = skillList(lib, command, { skill: "learning", "with-status": true });
    expect(result[command]).toMatchObject([{ item: other.meta.id }]);
    expect(result.warning).toContain("Finder");
  }
});

// F2107
test("a busy question log during a copy check leaves the rest of the list usable", async () => {
  const lib = await tempLibrary();
  const book = await createItem(lib, { type: "article", title: "Book", body: "Recall improves memory." });
  const other = await createItem(lib, { type: "article", title: "Available", body: "Another article." });
  const mark = addHighlight(book, { exact: book.body, intent: "question" });
  const copy = book.dir + " copy";
  cpSync(book.dir, copy, { recursive: true });
  sourceCatalog(lib);
  renameSync(join(copy, "doc.md"), join(copy, ".doc.md.icloud"));
  const { result } = readProbe(lib, `
    mock.module("node:fs", () => ({ ...fs, readFileSync(p, ...args) {
      if (p.startsWith(${JSON.stringify(book.dir + "/annotations.")})) throw Object.assign(new Error("Question busy"), { code: "EBUSY" });
      return read(p, ...args);
    }}));
    const { sourceCatalog } = await import(core + "catalog.ts");
    const result = sourceCatalog(lib);
  `);
  expect(result.filter((row: { unavailable?: string }) => !row.unavailable)).toMatchObject([{ dir: other.dir }]);
  expect(result.find((row: { dir: string }) => row.dir === book.dir)?.unavailable).toContain("Question busy");
  expect(sourceCatalog(lib).find(row => row.dir === book.dir)).toMatchObject({ questions: [{ id: mark.id }] });
});

// F1619
test("one unavailable source retains its last title and retry information without hiding its neighbors", async () => {
  const lib = await tempLibrary();
  const a = await createItem(lib, { type: "markdown", title: "Available", body: "My text." });
  const b = await createItem(lib, { type: "markdown", title: "Waiting", body: "Its text." });
  const waiting = join(b.dir, ".doc.md.icloud");
  listing(lib, { all: true });
  renameSync(b.docPath, waiting);
  const result = listing(lib, { all: true }).result;
  expect(result.items).toMatchObject([{ id: a.meta.id }, { id: b.meta.id, title: "Waiting", unavailable: expect.stringMatching(/iCloud.*Finder/) }]);
  expect(listing(lib, {}).result).toMatchObject([{ id: a.meta.id }]);
  expect(listing(lib, { all: true, cached: true }).result.items).toHaveLength(2);
  rmSync(paths.index(lib));
  expect(listing(lib, { all: true }).result.unavailable).toEqual([expect.stringMatching(/iCloud.*Finder/)]);
  renameSync(waiting, b.docPath);
  const back = listing(lib, { all: true }).result;
  expect(back.items[1].title).toBe("Waiting");
  expect(back.items[1].unavailable).toBeUndefined();
  expect(back.unavailable).toEqual([]);
  const text = readFileSync(b.docPath, "utf8");
  writeFileSync(b.docPath, "---\ntitle: [oops\n---\n");
  expect(listing(lib, { all: true }).result.items[1].unavailable).toContain("doc.md");
  writeFileSync(b.docPath, text);
  expect(listing(lib, { all: true }).result.items[1].unavailable).toBeUndefined();
});

for (const warm of [true, false]) test(`a waiting note retains its source and known backlinks on a ${warm ? "warm" : "cold"} read (F1726)`, async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "markdown", title: "Context", body: "Some context.", skills: ["learning"] });
  const path = join(item.dir, "notes.md"), waiting = join(item.dir, ".notes.md.icloud");
  writeFileSync(path, "[Learn](ore:skill/learning)");
  if (warm) expect(skillList(lib, "backlinks").result).toHaveLength(1);
  renameSync(path, waiting);
  const result = listing(lib, { all: true }).result;
  expect(result.items).toMatchObject([{ id: item.meta.id, has_notes: true, unavailable: expect.stringMatching(/iCloud/) }]);
  expect(skillList(lib, "backlinks").result).toHaveLength(warm ? 1 : 0);
  expect(listing(lib, { all: true, cached: true }).result).toEqual(result);
  renameSync(waiting, path);
  expect(listing(lib, { all: true }).result.items[0].unavailable).toBeUndefined();
  expect(skillList(lib, "backlinks").result).toHaveLength(1);
  writeFileSync(path, "");
  expect(skillList(lib, "backlinks").result).toEqual([]);
  expect(listing(lib, { all: true }).result.items[0].has_notes).toBe(false);
});

// F2079
for (const warm of [false, true]) test(`a copy’s pending note leaves the original question and unrelated title current (${warm ? "listed" : "cold"})`, async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "markdown", title: "Map", body: "Read the key.", skills: ["learning"] });
  const roads = await createItem(lib, { type: "markdown", title: "Roads", body: "A journey." });
  const question = addHighlight(item, { exact: item.body, intent: "question" });
  writeFileSync(join(item.dir, "notes.md"), "Original");
  const copy = item.dir + " copy";
  cpSync(item.dir, copy, { recursive: true });
  if (warm) expect(skillList(lib, "questions").result).toHaveLength(1);
  renameSync(join(copy, "notes.md"), join(copy, ".notes.md.icloud"));
  await renameItem(lib, roads.meta.id, "Lanes");
  const current = listing(lib, { all: true }).result;
  expect(current.items[0].unavailable).toBeUndefined();
  expect(current.items).toMatchObject([{ dir: item.dir, has_notes: true }, { title: "Lanes" }]);
  expect(listing(lib, { all: true, cached: true }).result).toEqual(current);
  expect(skillList(lib, "questions").result).toMatchObject([{ id: question.id }]);
  writeFileSync(join(copy, ".annotations.mac.jsonl.icloud"), "");
  expect(listing(lib, { all: true }).result.items[0].unavailable).toMatch(/iCloud/);
});

test("a copied index cannot show another library's sources, and direct edits and moves are picked up", async () => {
  const lib = await tempLibrary();
  const other = await tempLibrary();
  const a = await createItem(lib, { type: "markdown", title: "First", body: "My text." });
  listing(lib, { all: true });
  mkdirSync(join(other.root, ".index"), { recursive: true });
  copyFileSync(paths.index(lib), paths.index(other));
  expect(listing(other, { all: true, cached: true }).result).toBeNull();
  expect(listing(other, { all: true }).result.items).toEqual([]);
  writeFileSync(a.docPath, readFileSync(a.docPath, "utf8").replace("First", "Third"));
  expect(listing(lib, {}).result).toMatchObject([{ title: "Third" }]);
  const moved = join(a.dir, "..", "Renamed in Finder");
  renameSync(a.dir, moved);
  writeFileSync(join(moved, "notes.md"), "Making connections.");
  expect(listing(lib, {}).result).toMatchObject([{ title: "Third", dir: moved, has_notes: true }]);
  rmSync(moved, { recursive: true });
  expect(listing(lib, {}).result).toEqual([]);
  expect(listing(lib, { all: true, cached: true }).result.items).toEqual([]);
});

test("F294: targeted listing reads a changed archived row without reading unrelated sources", async () => {
  const lib = await tempLibrary();
  const a = await createItem(lib, { type: "snippet", title: "Archived source", body: "Its text." });
  const b = await createItem(lib, { type: "snippet", title: "Untouched source", body: "Other text." });
  await setItemArchived(lib, a.meta.id, true);
  const probe = readProbe(lib, `
    const { itemCommands } = await import(core + "../../cli/src/cmd-items.ts");
    active = true;
    const result = (await itemCommands.ls.run([], { ids: ${JSON.stringify(a.meta.id)} })).data;
  `);
  expect(probe.result.map((i: { id: string }) => i.id)).toEqual([a.meta.id]);
  expect(probe.result[0].archived_at).toBeTruthy();
  expect(probe.reads.filter((p) => p === b.docPath)).toHaveLength(0);
  expect(probe.reads.filter((p) => p === a.docPath)).toHaveLength(1);
});

// F1677
test("a same-size direct edit with the old timestamp updates the list and search in a long-running app", async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "markdown", title: "Before", body: "alpha" });
  const text = readFileSync(item.docPath, "utf8");
  const old = new Date("2024-01-02T03:04:05Z");
  const snapshot = () => {
    const { index } = syncIndex(lib);
    try {
      return [sourceCatalog(lib)[0]!.meta.title, index.items()[0]!.title];
    } finally { index.close(); }
  };
  utimesSync(item.docPath, old, old);
  expect(snapshot()).toEqual(["Before", "Before"]);
  await Bun.sleep(20);
  writeFileSync(item.docPath, text.replace("Before","Edited"));
  utimesSync(item.docPath, old, old);
  expect(snapshot()).toEqual(["Edited", "Edited"]);
});

// F1676
test("a transiently offloaded source returns to search after recovery without another file edit", async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "markdown", title: "Survivor", body: "text" });
  const result = readProbe(lib, `
    let missing = true;
    mock.module("node:fs", () => ({ ...fs,
      readFileSync(p, ...args) {
        if (missing && p === ${JSON.stringify(item.docPath)}) throw Object.assign(new Error("File is offline"), {code:"EDEADLK"});
        return read(p,...args);
      }
    }));
    const { syncIndex } = await import(core + "db.ts");
    const { findItem } = await import(core + "items.ts");
    let message = "";
    try { findItem(lib,${JSON.stringify(item.meta.id)}); } catch (e) { message = e.message; }
    const a = syncIndex(lib);
    const errors = a.report.errors;
    a.index.close();
    missing = false;
    const b = syncIndex(lib);
    const result = { message, errors, titles: b.index.items().map((d) => d.title) };
    b.index.close();
  `).result;
  expect(result.errors).toHaveLength(1);
  expect(result.titles).toEqual(["Survivor"]);
  expect(result.message).toMatch(/iCloud.*download.*Finder/i);
});

for (const file of ["doc.md", "annotations.phone.jsonl"]) {
  // F1707, F1928
  for (const warm of [false, true]) test(`skill questions report an unavailable ${file} on a ${warm ? "warm" : "cold"} read and recover`, async () => {
    const lib = await tempLibrary();
    const item = await createItem(lib, { type: "markdown", title: "Study", body: "How long?", skills: ["learning"] });
    const question = addHighlight(item, { exact: "How long?", intent: "question" });
    const phone = join(item.dir, "annotations.phone.jsonl");
    writeFileSync(phone, JSON.stringify({ ...question, rev: 2, status: "done" }) + "\n");
    if (warm) expect(skillList(lib, "questions").result).toMatchObject([{ id: question.id, status: "done" }]);
    const placeholder = join(item.dir, `.${file}.icloud`);
    renameSync(join(item.dir, file), placeholder);
    const { result } = readProbe(lib, `
      const { itemCommands } = await import(core + "../../cli/src/cmd-items.ts");
      const readSkill = name => itemCommands[name].run([], {skill: "learning"}).then(r => r.data, e => e.message);
      const result = { questions: await readSkill("questions"), techniques: await readSkill("tries") };
    `);
    expect(result.questions).toMatch(/iCloud.*Finder/);
    expect(result.techniques).toMatch(/iCloud.*Finder/);
    if (warm) expect(listing(lib, { all: true }).result.items[0].unavailable).toMatch(/iCloud.*Finder/);
    renameSync(placeholder, join(item.dir, file));
    expect(skillList(lib, "questions").result).toMatchObject([{ id: question.id, status: "done" }]);
    expect(skillList(lib, "tries").result).toEqual([]);
  });
}

// F1708
test("answering a question waits for an offloaded device revision instead of editing stale highlights", async () => {
  const lib = await tempLibrary();
  const { item, annotation } = await addSnippet(lib, { text: "Why practice?", intent: "question", skills: ["learning"] });
  const placeholder = join(item.dir, ".annotations.phone.jsonl.icloud");
  writeFileSync(placeholder, JSON.stringify({ ...annotation, rev: 2, answers: [{ text: "First", ts: annotation.ts }] }) + "\n");
  expect(libraryStats(lib).skills.length).toBeGreaterThan(0);
  await expect(answerQuestion(lib, annotation.id, { text: "Second" })).rejects.toThrow(/iCloud.*Finder/);
  renameSync(placeholder, join(item.dir, "annotations.phone.jsonl"));
  const { question } = await answerQuestion(lib, annotation.id, { text: "Second" });
  expect(question.answers?.map((a) => a.text)).toEqual(["First", "Second"]);
});

// F1824
test("an older scan cannot remove a source a second command just indexed", async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "markdown", title: "Earlier", body: "Remember this text." });
  syncIndex(lib).index.close();
  const current = readFileSync(item.docPath, "utf8").replace("Earlier", "Returned");
  rmSync(item.docPath);
  // A briefly missing file comes back after one command checks it. A second
  // connection already has the new title by the time the first wants to write.
  const { result } = readProbe(lib, `
    const doc = ${JSON.stringify(item.docPath)};
    let restored = false;
    mock.module("node:fs", () => ({ ...fs,
      statSync(p, ...args) {
        const s = stat(p, ...args);
        if (!restored && p === doc && !s) {
          restored = true;
          fs.writeFileSync(p, ${JSON.stringify(current)});
          syncIndex(lib).index.close();
        }
        return s;
      }
    }));
    const { syncIndex } = await import(core + "db.ts");
    const { index } = syncIndex(lib);
    const result = { restored, titles: index.items().map(i => i.title), hits: index.search("Returned").map(h => h.ref) };
    index.close();
  `);
  expect(result).toEqual({ restored: true, titles: ["Returned"], hits: [item.meta.id] });
});

// F2222. Read the first folder, then change it while visiting the second.
// Review can also finish its own scan without anything having gone away.
for (const during of ["first launch", "pin", "Finder deletion", "deletion before Review"]) test(`a delayed list saves the surviving sources and pins (${during})`, async () => {
  const lib = await tempLibrary();
  const a = await createItem(lib, { type: "markdown", title: "Antelope", body: "Grasslands." });
  const b = await createItem(lib, { type: "markdown", title: "Zebra", body: "Stripes." });
  if (during !== "first launch") {
    sourceCatalog(lib);
    syncIndex(lib).index.close();
  }
  const pinned = await setItemPinned(lib, b.meta.id, true);
  const deleted = during.includes("deletion");
  const { result } = readProbe(lib, `
    const list = fs.readdirSync;
    let started = false, interrupted = false;
    mock.module("node:fs", () => ({ ...fs, readdirSync(p, ...args) {
      if (p === ${JSON.stringify(a.dir)}) started = true;
      if (started && !interrupted && p === ${JSON.stringify(b.dir)}) {
        interrupted = true;
        if (${deleted}) fs.rmSync(${JSON.stringify(a.dir)}, { recursive: true });
        if (${during !== "Finder deletion"}) dueQueue(lib, new Date());
      }
      return list(p, ...args);
    }}));
    const { sourceCatalog, cachedCatalog } = await import(core + "catalog.ts");
    const { dueQueue } = await import(core + "study.ts");
    const pins = rows => rows?.map(row => [row.meta.title, row.meta.pinned_at]);
    const current = pins(sourceCatalog(lib));
    const result = { interrupted, current, saved: pins(cachedCatalog(lib)) };
  `);
  const expected = [...(deleted ? [] : [["Antelope", null]]), ["Zebra", pinned.pinned_at]];
  expect(result).toEqual({ interrupted: true, current: expected, saved: expected });
});

for (const whole of [false, true]) test(`a directory removed while the list opens it is handled as a missing ${whole ? "items folder" : "year"}`, async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "markdown", title: "Forest", body: "Leaves." });
  sourceCatalog(lib);
  const { result } = readProbe(lib, `
    const target = ${JSON.stringify(whole ? paths.items(lib) : dirname(item.dir))};
    const list = fs.readdirSync;
    mock.module("node:fs", () => ({ ...fs, readdirSync(p, ...args) {
      if (p === target) fs.renameSync(p, lib.root + "/elsewhere");
      return list(p, ...args);
    }}));
    const { sourceCatalog, cachedCatalog } = await import(core + "catalog.ts");
    const warnings = [];
    const current = sourceCatalog(lib, warnings).map(row => [row.meta.title, !!row.unavailable]);
    const result = { current, warnings, saved: cachedCatalog(lib)?.map(row => row.meta.title) };
  `);
  expect(result).toEqual(whole
    ? { current: [["Forest", true]], warnings: [expect.stringContaining("items folder is missing")], saved: ["Forest"] }
    : { current: [], warnings: [], saved: [] });
});

// F2167
test("a library whose items folder has gone missing lists its sources as not available, never as an empty library", async () => {
  const lib = await tempLibrary();
  const a = await createItem(lib, { type: "markdown", title: "Kept", body: "Still his." });
  expect(sourceCatalog(lib).map((r) => r.meta.id)).toEqual([a.meta.id]);
  renameSync(paths.items(lib), paths.items(lib) + "-elsewhere");
  const why: string[] = [];
  const rows = sourceCatalog(lib, why);
  expect(rows.map((r) => [r.meta.id, !!r.unavailable])).toEqual([[a.meta.id, true]]);
  expect(why.join(" ")).toContain("items folder is missing");
  // Back in place, the saved list was not overwritten with nothing: the source reads as before.
  renameSync(paths.items(lib) + "-elsewhere", paths.items(lib));
  expect(sourceCatalog(lib).map((r) => [r.meta.id, !!r.unavailable])).toEqual([[a.meta.id, false]]);
  // A new library has no sources and nothing to warn about.
  const fresh = await tempLibrary();
  rmSync(paths.items(fresh), { recursive: true, force: true });
  const none: string[] = [];
  expect(sourceCatalog(fresh, none)).toEqual([]);
  expect(none).toEqual([]);
});

// F2168
test("the saved list serves the library reached through a link (~/Ore) and by its real path alike, rereading no source", async () => {
  const lib = await tempLibrary();
  const a = await createItem(lib, { type: "markdown", title: "First", body: "My text.", skills: ["learning"] });
  addHighlight(a, { exact: "My text.", intent: "question", note: "Why?" });
  await createItem(lib, { type: "markdown", title: "Second", body: "Other text." });
  const link = { root: lib.root + "-link" };
  symlinkSync(lib.root, link.root);
  try {
    listing(lib, { all: true });
    for (const way of [link, lib, link]) {
      const cached = listing(way, { all: true, cached: true });
      expect(cached.result.items.map((i: { title: string }) => i.title).sort()).toEqual(["First", "Second"]);
      const read = listing(way, { all: true });
      expect(read.result.items.map((i: { dir: string }) => dirname(dirname(i.dir)))).toEqual([paths.items(way), paths.items(way)]);
      expect(read.reads.filter((p) => p.endsWith("doc.md"))).toEqual([]);
      expect(skillList(way, "questions").result).toMatchObject([{ status: "open" }]);
    }
  } finally { rmSync(link.root); }
});

// Spec #835, move 4: one index. The list and the queue read one row per source folder, and the saved list is
// that table read as it is, with one generation that moves with any write to it.
test("one sources table holds each source's list row and its queue columns, under one generation", async () => {
  const lib = await tempLibrary();
  const a = await createItem(lib, { type: "markdown", title: "First", body: "My text.", skills: ["learning"] });
  sourceCatalog(lib);
  syncIndex(lib).index.close();
  const read = () => {
    const db = new Database(paths.index(lib), { readonly: true });
    try {
      const tables = db.query<{ name: string }, []>("select name from sqlite_master where type = 'table' and name in ('items', 'catalog', 'sources')").all().map((t) => t.name);
      const rows = db.query<{ path: string; indexed: number; title: string; listed: number }, []>("select path, indexed, title, row is not null as listed from sources").all();
      const meta = Object.fromEntries(db.query<{ key: string; value: string }, []>("select key, value from meta where key in ('generation', 'folders')").all().map((m) => [m.key, Number(m.value)]));
      return { tables, rows, meta };
    } finally { db.close(); }
  };
  const first = read();
  expect(first.tables).toEqual(["sources"]);
  expect(first.rows).toEqual([{ path: relative(lib.root, a.dir), indexed: 1, title: "First", listed: 1 }]);
  expect(first.meta.folders).toBe(1);
  // A Finder copy is listed (as a copy) but never counts twice in the queue.
  cpSync(a.dir, a.dir + " copy", { recursive: true });
  sourceCatalog(lib);
  syncIndex(lib).index.close();
  const second = read();
  expect(second.rows.map((r) => [r.path, r.indexed, r.listed])).toEqual([[relative(lib.root, a.dir), 1, 1], [relative(lib.root, a.dir) + " copy", 0, 1]]);
  expect(second.meta.folders).toBe(2);
  expect(second.meta.generation).toBeGreaterThan(first.meta.generation!);
  // Gone from disk, the copy's row goes with the next walk: the table never keeps a folder for nothing.
  rmSync(a.dir + " copy", { recursive: true });
  sourceCatalog(lib);
  expect(read().rows.map((r) => r.path)).toEqual([relative(lib.root, a.dir)]);
});

// Spec #835, move 4. Ore Sync removes a year folder once its last source is gone on the other device: those sources
// were deleted, not lost, so they drop out of the list and the queue. Only a missing items folder means "not available" (F2167).
test("a year folder emptied and removed by sync takes its sources out of the list and the queue", async () => {
  const lib = await tempLibrary();
  const a = await createItem(lib, { type: "markdown", title: "Stays", body: "Kept." });
  const id = "01J00000000000000000ABCDEF";
  const old = join(paths.items(lib), "2019", "gone-" + id);
  cpSync(a.dir, old, { recursive: true });
  writeFileSync(join(old, "doc.md"), readFileSync(a.docPath, "utf8").replace(a.meta.id, id).replace("Stays", "Gone"));
  expect(sourceCatalog(lib).map((r) => r.meta.title).sort()).toEqual(["Gone", "Stays"]);
  rmSync(dirname(old), { recursive: true });
  const why: string[] = [];
  expect(sourceCatalog(lib, why).map((r) => [r.meta.title, !!r.unavailable])).toEqual([["Stays", false]]);
  expect(why).toEqual([]);
  const { index } = syncIndex(lib);
  try { expect(index.items().map((i) => i.title)).toEqual(["Stays"]); } finally { index.close(); }
});

// The list reads a folder's doc.md on its own walk; the queue's id on that row is the index's until the index reads it.
test("a list walk between an id edit and the next index read leaves no stale search hit when the folder goes", async () => {
  const lib = await tempLibrary();
  const a = await createItem(lib, { type: "markdown", title: "Zebrafish notes", body: "Stripes." });
  syncIndex(lib).index.close();
  writeFileSync(a.docPath, readFileSync(a.docPath, "utf8").replace(a.meta.id, ulid()));
  sourceCatalog(lib);
  rmSync(a.dir, { recursive: true });
  const { index } = syncIndex(lib);
  try { expect(index.search("Zebrafish")).toEqual([]); } finally { index.close(); }
});

// Second review of #860 (S1): an index copied in from another library is rebuilt for this one, so a folder here that
// can't be read yet never keeps the other library's text in search or its importance in the queue.
test("an index copied from another library never serves its search or queue rows", async () => {
  const lib = await tempLibrary();
  const other = await tempLibrary();
  const a = await createItem(lib, { type: "markdown", title: "Okapi field notes", body: "Striped legs." });
  syncIndex(lib).index.close();
  const here = join(other.root, relative(lib.root, a.dir));
  mkdirSync(here, { recursive: true });
  writeFileSync(join(here, ".doc.md.icloud"), "");
  mkdirSync(join(other.root, ".index"), { recursive: true });
  copyFileSync(paths.index(lib), paths.index(other));
  const { index } = syncIndex(other);
  try {
    expect(index.search("Okapi")).toEqual([]);
    expect(index.items()).toEqual([]);
  } finally { index.close(); }
});

// Second review of #860 (S5): which copy a targeted read chose holds through either spelling of the library's path.
test("a copy chosen by a targeted read is the same choice through the library's link and its real path", async () => {
  const lib = await tempLibrary();
  const a = await createItem(lib, { type: "markdown", title: "Chosen", body: "Text." });
  const link = { root: lib.root + "-link" };
  symlinkSync(lib.root, link.root);
  try {
    expect(choice(link, { dir: join(link.root, relative(lib.root, a.dir)), meta: a.meta })).toBe(choice(lib, a));
  } finally { rmSync(link.root); }
});

// Second review of #860 (S4, S6): a folder renamed in Finder whose doc.md is replaced by another source's takes the old
// source's search hits with it (its text, notes and highlights), archived or not, so they never come back once nothing
// hides them: whether Review reads the folder first, and whether an empty folder still carries the old id.
for (const way of ["search first", "review first", "empty folder with the old id"] as const) test(`a renamed folder whose document is replaced by another source leaves none of the old one's search hits (${way})`, async () => {
  const lib = await tempLibrary();
  const old = await createItem(lib, { type: "markdown", title: "Quokka habits", body: "Small marsupials." });
  addHighlight(old, { exact: "Small marsupials.", intent: "question", note: "Quokka teeth?" });
  writeFileSync(join(old.dir, "notes.md"), "Quokka notes.");
  await setItemArchived(lib, old.meta.id, true);
  const renamed = join(dirname(old.dir), "Renamed in Finder");
  renameSync(old.dir, renamed);
  syncIndex(lib).index.close();
  if (way === "empty folder with the old id") mkdirSync(old.dir);
  const elsewhere = await tempLibrary();
  const other = await createItem(elsewhere, { type: "markdown", title: "Tapir tracks", body: "Long noses." });
  copyFileSync(other.docPath, join(renamed, "doc.md"));
  if (way === "review first") dueQueue(lib);
  const search = (q: string) => { const { index } = syncIndex(lib); try { return index.search(q); } finally { index.close(); } };
  expect(search("Tapir").filter((h) => h.kind === "item").map((h) => h.ref)).toEqual([other.meta.id]);
  // The folder's notes and highlights are the new source's now; nothing is left under the old one.
  expect(search("Quokka").filter((h) => h.item === old.meta.id)).toEqual([]);
  rmSync(renamed, { recursive: true });
  rmSync(old.dir, { recursive: true, force: true });
  expect(search("Quokka")).toEqual([]);
});

// Second review of #860 (S7): in a folder whose name ends in another source's id, editing the notes leaves the
// highlights in search, and editing a highlight leaves the notes.
test("a folder named for another id keeps its highlight hits through a note edit and its note hits through a highlight edit", async () => {
  const lib = await tempLibrary();
  const a = await createItem(lib, { type: "markdown", title: "Walrus guide", body: "Tusks are teeth." });
  const elsewhere = await tempLibrary();
  const other = await createItem(elsewhere, { type: "markdown", title: "Narwhal guide", body: "Tusks are teeth." });
  copyFileSync(other.docPath, a.docPath);
  const mark = addHighlight(readItemDir(a.dir), { exact: "Tusks are teeth.", intent: "question", note: "Ivory origin?" });
  writeFileSync(join(a.dir, "notes.md"), "Seaborne mammals.");
  const search = (q: string) => { const { index } = syncIndex(lib); try { return index.search(q).map((h) => h.kind); } finally { index.close(); } };
  expect(search("Ivory")).toEqual(["annotation"]);
  writeFileSync(join(a.dir, "notes.md"), "Seaborne mammals, edited.");
  expect(search("Ivory")).toEqual(["annotation"]);
  reviseAnnotation(readItemDir(a.dir), mark, { note: "Ivory origin, edited?" });
  expect(search("Seaborne")).toEqual(["notes"]);
});

// F2237: every `ore` process that closes the index last checkpoints it under a lock of a few
// milliseconds. The saved list never waited, so a `feed --cached` or `ls --cached` sent as Home's reads ended
// came back as "no saved list" and the Feed showed nothing until its full read (1 in 130 reads beside two
// processes in a loop).
test("the saved list waits out another process's brief lock on the index instead of saying it has none", async () => {
  const lib = await tempLibrary();
  await createItem(lib, { type: "markdown", title: "Kept", body: "Words." });
  sourceCatalog(lib);
  const child = Bun.spawn(["bun", "-e", `
    const { Database } = require("bun:sqlite");
    const db = new Database(${JSON.stringify(paths.index(lib))});
    db.exec("pragma locking_mode = exclusive");
    db.exec("begin exclusive"); db.exec("commit");
    console.log("locked");
    await Bun.sleep(150);
    db.close();
  `], { stdout: "pipe" });
  await child.stdout.getReader().read();
  expect(cachedCatalog(lib)?.map((row) => row.meta.title)).toEqual(["Kept"]);
  await child.exited;
});
