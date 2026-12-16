import { Database } from "bun:sqlite";
import { expect, test } from "bun:test";
import { cpSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { addHighlight, findAnnotation, reviseAnnotation } from "../src/annotations.ts";
import { cachedCatalog, listedItem, sourceCatalog } from "../src/catalog.ts";
import { ulid } from "../src/ids.ts";
import { queueFile } from "../src/inbox.ts";
import { importOnPhone } from "../src/ingest/index.ts";
import { createItem, findItem, findItemDir, itemsForChange, listItems, readItemDir, renameItem, type Item } from "../src/items.ts";
import { paths, type Library } from "../src/library.ts";
import { setNotes } from "../src/notes.ts";
import { answerQuestion } from "../src/questions.ts";
import { fileItemSkills, removeSkill, restoreSkill } from "../src/skills.ts";
import { tempLibrary } from "./helpers.ts";
import { copiedQuestion, offloadQuestion } from "./helpers/copied-question.ts";
import { readProbe } from "./helpers/read-probe.ts";

for (const operation of ["notes", "directory"]) test(`${operation} lookup checks only matching source documents`, async () => {
  const lib = await tempLibrary();
  const target = await createItem(lib, { type: "snippet", title: "Target", body: "A thought." });
  const other = await createItem(lib, { type: "snippet", title: "Other", body: "Another thought." });
  const probe = readProbe(lib, operation === "notes" ? `
    const { itemCommands } = await import(core + "../../cli/src/cmd-items.ts");
    active = true;
    const result = (await itemCommands.notes.run([${JSON.stringify(target.meta.id)}], { set: "My note" })).data;
  ` : `
    const { findItemDir } = await import(core + "items.ts");
    active = true;
    const result = findItemDir(lib, ${JSON.stringify(target.meta.id.toLowerCase())});
  `);
  expect(probe.checks.filter((p) => p === other.docPath)).toEqual([]);
  expect(probe.checks.filter((p) => p.endsWith("/doc.md")).every((p) => p === target.docPath)).toBe(true);
  if (operation === "directory") {
    expect(probe.result).toBe(target.dir);
    expect(probe.reads.filter((p) => p.endsWith("/doc.md"))).toEqual([]);
  }
});

test("filtered lookup keeps copy selection, prefix ambiguity, empty folders and renamed fallbacks", async () => {
  const lib = await tempLibrary();
  const a = await createItem(lib, { type: "snippet", title: "First", body: "A thought." });
  const b = await createItem(lib, { type: "snippet", title: "Second", body: "Another thought." });
  mkdirSync(join(dirname(a.dir), `empty-${a.meta.id}`));
  expect(findItem(lib, a.meta.id).dir).toBe(a.dir);
  cpSync(a.dir, join(dirname(a.dir), `copy-${a.meta.id}`), { recursive: true });
  const listed = listItems(lib).find((i) => i.meta.id === a.meta.id)!;
  expect(findItem(lib, a.meta.id).dir).toBe(listed.dir);
  expect(findItemDir(lib, a.meta.id)).toBe(listed.dir);
  expect(findItem(lib, a.meta.id.slice(-8)).dir).toBe(listed.dir);
  expect(() => findItem(lib, a.meta.id.slice(0, 2))).toThrow(/matches.*items/);
  const renamed = join(dirname(b.dir), "My renamed source");
  renameSync(b.dir, renamed);
  expect(findItem(lib, b.meta.id).dir).toBe(renamed);
  expect(findItemDir(lib, b.meta.id)).toBe(renamed);
});

// F-new-partial-source-unavailable
for (const scope of ["folder", "document", "damage"]) test(`a partial ID stays ambiguous when one matching source is unavailable (${scope})`, async () => {
  const lib = await tempLibrary();
  const a = await createItem(lib, { type: "article", title: "First", body: "First article." });
  const b = await createItem(lib, { type: "article", title: "Second", body: "Second article." });
  const prefix = a.meta.id.slice(0, 2);
  expect(() => listedItem(lib, prefix)).toThrow(/matches 2 items/);
  expect(sourceCatalog(lib)).toHaveLength(2);
  const path = scope === "folder" ? a.dir : a.docPath;
  if (scope === "damage") writeFileSync(path, "---\ntitle: [\n---\n");
  else renameSync(path, join(dirname(path), "." + basename(path) + ".icloud"));
  expect(() => listedItem(lib, prefix)).toThrow(scope === "damage" ? /doc.md/ : /iCloud.*Finder/);
  expect(listedItem(lib, b.meta.id).body).toBe(b.body);
});

// F-new-cold-year-copy
test("a cold list, review folder and filing receipt cannot use a copy in place of a blocked year", async () => {
  const lib = await tempLibrary();
  const a = await createItem(lib, { type: "article", title: "First", body: "A thought." });
  const year = dirname(a.dir);
  const copy = join(dirname(year), String(Number(basename(year)) + 1), basename(a.dir));
  cpSync(a.dir, copy, { recursive: true });
  renameSync(year, join(dirname(year), "." + basename(year) + ".icloud"));
  const rows = sourceCatalog(lib);
  const id = a.meta.id;
  expect(rows.filter(row => !row.unavailable)).toEqual([]);
  expect(() => findItemDir(lib, id)).toThrow(/iCloud.*Finder/);
  expect(() => itemsForChange(lib, new Set([id]))).toThrow(/iCloud.*Finder/);
});

// F-new-renamed-neighbor
test("a renamed article stays usable beside unrelated damage and an unavailable year", async () => {
  const lib = await tempLibrary();
  const a = await createItem(lib, { type: "article", title: "First", body: "A thought." });
  const year = dirname(a.dir);
  const renamed = join(year, "Chapter 2");
  renameSync(a.dir, renamed);
  mkdirSync(join(dirname(year), ".2001.icloud"));
  const other = join(year, "Other");
  mkdirSync(other);
  writeFileSync(join(other, "doc.md"), "---\ntitle: [\n---\n");
  expect(findItem(lib, a.meta.id).dir).toBe(renamed);
  expect(itemsForChange(lib, new Set([a.meta.id]))[0]!.dir).toBe(renamed);
  expect(sourceCatalog(lib).filter(row => !row.unavailable).map(row => row.dir)).toEqual([renamed]);
});

// F-new-numbered-source-neighbor, F-new-source-ownership-siblings
for (const state of ["listed", "cold", "folder"]) test(`the name Chapter 2 does not make it a copy of another source (${state})`, async () => {
  const lib = await tempLibrary();
  const a = await createItem(lib, { type: "article", title: "One", body: "One thought." });
  const b = await createItem(lib, { type: "article", title: "Two", body: "Another thought." });
  const first = join(dirname(a.dir), "Chapter"), second = first + " 2";
  if (state === "cold") addHighlight(a, { exact: a.body, intent: "keep" });
  const mark = addHighlight(b, { exact: b.body, intent: "question" });
  renameSync(a.dir, first);
  renameSync(b.dir, second);
  if (state !== "cold") expect(sourceCatalog(lib)).toHaveLength(2);
  if (state === "folder") renameSync(first, join(dirname(first), ".Chapter.icloud"));
  else renameSync(join(first, "doc.md"), join(first, ".doc.md.icloud"));
  expect(findItem(lib, b.meta.id).dir).toBe(second);
  expect(itemsForChange(lib, new Set([b.meta.id]))[0]?.dir).toBe(second);
  expect(sourceCatalog(lib).filter(row => !row.unavailable)).toMatchObject([{ dir: second, questions: [{ id: mark.id }] }]);
});

// F-new-cold-year-document-damage
test("a damaged original cannot be replaced by the same folder name in another year on a cold start", async () => {
  const lib = await tempLibrary();
  const a = await createItem(lib, { type: "article", title: "One", body: "One thought." });
  const year = dirname(a.dir);
  cpSync(a.dir, join(dirname(year), String(Number(basename(year)) + 1), basename(a.dir)), { recursive: true });
  writeFileSync(a.docPath, "---\ntitle: [\n---\n");
  expect(() => findItem(lib, a.meta.id, { readOnly: true })).toThrow(/doc.md/);
  expect(sourceCatalog(lib).filter(row => !row.unavailable)).toEqual([]);
});

// F-new-source-log-folders, F-new-source-diverged-log, F-new-source-question-recovered
for (const state of ["listed", "both listed", "cold"] as const) for (const problem of ["damage", "document"]) {
  test(`a copied question cannot take an edit while its newer log sits under a different ID (${state}, ${problem})`, async () => {
    const { lib, id, mark, original, copy } = await copiedQuestion(state);
    const doc = join(original, "doc.md"), saved = readFileSync(doc);
    if (problem === "damage") writeFileSync(doc, "---\ntitle: [\n---\n");
    else renameSync(doc, join(original, ".doc.md.icloud"));
    const reason = problem === "damage" ? /zzz-.*\/doc.md/ : /iCloud.*zzz-.*Finder/;
    for (let run = 0; run < 2; run++) {
      expect(() => findAnnotation(lib, mark.id)).toThrow(reason);
      expect(() => listedItem(lib, id)).toThrow(reason);
      expect(() => findItemDir(lib, id)).toThrow(reason);
      expect(() => findItem(lib, id)).toThrow(reason);
      expect(() => itemsForChange(lib, new Set([id]))).toThrow(reason);
      expect(sourceCatalog(lib).filter(row => !row.unavailable)).toEqual([]);
    }
    // Downloading the document still leaves two copies and only one
    // complete question history. Never let the earlier path take the edit.
    if (problem === "damage") writeFileSync(doc, saved);
    else renameSync(join(original, ".doc.md.icloud"), doc);
    expect(() => findAnnotation(lib, mark.id)).toThrow(/copy.*Finder/);
    // F-new-source-recovered-filing
    expect(() => findItem(lib, id)).toThrow(/copy.*Finder/);
    expect(() => itemsForChange(lib, new Set([id]))).toThrow(/copy.*Finder/);
    await expect(setNotes(lib, id, "Wrong copy")).rejects.toThrow(/copy.*Finder/);
    reviseAnnotation(readItemDir(copy), mark, { note: "Separate revision" });
    expect(() => findAnnotation(lib, mark.id)).toThrow(/copy.*Finder/);
    await expect(fileItemSkills(lib, id, { filed: ["teaching"] })).rejects.toThrow(/copy.*Finder/);
    rmSync(copy, { recursive: true });
    expect(findAnnotation(lib, mark.id)).toMatchObject({ item: { dir: original }, annotation: { rev: 2 } });
  });
}

function expectSourceWaiting(lib: Library, id: string, warning: string | RegExp) {
  expect(() => listedItem(lib, id)).toThrow(warning);
  expect(() => findItemDir(lib, id)).toThrow(warning);
  expect(() => findItem(lib, id)).toThrow(warning);
  expect(() => itemsForChange(lib, new Set([id]))).toThrow(warning);
}

// F-new-warning-copy-ownership, F-new-warning-copy-neighbor, F-new-warning-copy-refresh
// F-new-warning-copy-neighbor-edit
for (const scope of ["folder", "document", "refresh"]) test(`a cached warning cannot make an older copy the original (${scope})`, async () => {
  const { lib, id, mark, original, copy } = await copiedQuestion("listed", "capture", "My book");
  const other = await createItem(lib, { type: "article", title: "Independent", body: "Another thought." });
  const question = addHighlight(other, { exact: other.body, intent: "question" });
  const marker = join(copy, ".doc.md.icloud");
  writeFileSync(marker, "");
  expect(sourceCatalog(lib).find(row => row.meta.id === id)?.unavailable).toContain(basename(copy));
  expect(cachedCatalog(lib)?.find(row => row.meta.id === id)?.unavailable).toContain(basename(copy));
  rmSync(marker);
  if (scope === "refresh") {
    sourceCatalog(lib);
    expect(() => findItem(lib, id)).toThrow(/copy.*Finder/);
  }
  const path = scope === "document" ? join(original, "doc.md") : original;
  renameSync(path, join(dirname(path), "." + basename(path) + ".icloud"));
  const warning = /Download .*My book.*Finder/;
  for (let run = 0; run < 2; run++) {
    expectSourceWaiting(lib, id, warning);
    expect(() => findAnnotation(lib, mark.id)).toThrow(warning);
    expect(listedItem(lib, other.meta.id).dir).toBe(other.dir);
    expect(findItem(lib, other.meta.id).dir).toBe(other.dir);
    expect(itemsForChange(lib, new Set([other.meta.id]))[0]?.dir).toBe(other.dir);
    expect(findAnnotation(lib, question.id).item.dir).toBe(other.dir);
    const rows = sourceCatalog(lib);
    expect(rows.find(row => row.meta.id === id)?.unavailable).toMatch(warning);
    expect(rows.filter(row => !row.unavailable)).toMatchObject([{ dir: other.dir, questions: [{ id: question.id }] }]);
    if (!run) await renameItem(lib, other.meta.id, "Edited");
    else expect(listedItem(lib, other.meta.id).meta.title).toBe("Edited");
  }
});

// F-new-warning-copy-ownership
for (const pending of ["copy", "original"]) test(`a warning confirms neither folder when there is no highlight log (${pending})`, async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "article", title: "Learn", body: "The earlier text." });
  // When both names end in the ID, the earlier name wins the list.
  const original = join(dirname(item.dir), pending === "copy" ? "My book" : "aaa-" + item.meta.id);
  cpSync(item.dir, original, { recursive: true });
  const doc = join(original, "doc.md");
  writeFileSync(doc, readFileSync(doc, "utf8").replace("earlier", "current"));
  const marker = join(pending === "copy" ? item.dir : original, ".doc.md.icloud");
  writeFileSync(marker, "");
  expect(sourceCatalog(lib)[0]?.unavailable).toContain(basename(dirname(marker)));
  rmSync(marker);
  renameSync(original, join(dirname(original), "." + basename(original) + ".icloud"));
  expect(() => findItem(lib, item.meta.id)).toThrow(`Download “${basename(original)}”`);
});

// F-new-lastknown-revision, F-new-lastknown-copy
for (const [intent, damage, folder] of [
  ["question", "missing", "reused"], ["question", "damaged", "reused"],
  ["apply", "missing", "reused"], ["apply", "damaged", "reused"],
  ["question", "missing", "known copy"], ["apply", "damaged", "Finder copy"],
] as const) {
  test(`a matching document cannot replace a listed revision (${intent}, ${damage}, ${folder})`, async () => {
    const lib = await tempLibrary();
    const other = await createItem(lib, { type: "article", title: "Independent", body: "Another thought." });
    const item = await createItem(lib, { type: "article", title: "Learn", body: "Try recall." });
    const id = item.meta.id, mark = addHighlight(item, { exact: item.body, intent });
    const book = folder === "Finder copy" ? item.dir + " copy" : join(dirname(item.dir), "My book");
    if (folder === "reused") {
      const first = await createItem(lib, { type: "article", title: "First", body: "A thought." });
      renameSync(first.dir, book);
    } else if (folder === "known copy") cpSync(item.dir, book, { recursive: true });
    const phone = join(item.dir, "annotations.second-device.jsonl");
    const latest = { ...mark, rev: 2, note: "A later edit." };
    writeFileSync(phone, JSON.stringify(latest) + "\n");
    const field = intent === "question" ? "questions" : "tries";
    expect(sourceCatalog(lib).find(row => row.meta.id === id)?.[field]).toMatchObject([{ rev: 2 }]);
    // The unavailable folder now holds the only complete copy of Learn.
    if (folder === "reused") renameSync(book, join(lib.root, "First"));
    cpSync(item.dir, book, { recursive: true });
    renameSync(book, join(dirname(book), "." + basename(book) + ".icloud"));
    if (damage === "missing") rmSync(phone);
    else writeFileSync(phone, JSON.stringify({ id: mark.id, item: id, rev: 2, ts: latest.ts }) + "\n");
    const warning = `Download “${basename(book)}” in Finder`;
    for (let run = 0; run < 2; run++) {
      expectSourceWaiting(lib, id, warning);
      expect(() => findAnnotation(lib, mark.id)).toThrow(warning);
      expect(findItem(lib, other.meta.id).dir).toBe(other.dir);
      const rows = sourceCatalog(lib);
      expect(rows.find(row => row.meta.id === id)?.unavailable).toContain(warning);
      expect(rows.filter(row => !row.unavailable).map(row => row.dir)).toEqual([other.dir]);
      expect(cachedCatalog(lib)?.find(row => row.meta.id === id)?.[field]).toMatchObject([{ rev: 2 }]);
    }
    writeFileSync(phone, JSON.stringify(latest) + "\n");
    expect(findAnnotation(lib, mark.id).annotation.rev).toBe(2);
    expect(sourceCatalog(lib).find(row => row.meta.id === id)?.unavailable).toBeUndefined();
  });
}

function damageCachedMark(lib: Library, dir: string, field: string, replace?: string | number) {
  const db = new Database(paths.index(lib));
  try {
    if (replace === undefined) db.run("update catalog set data = json_remove(data, ?) where dir = ?", [field, dir]);
    else db.run("update catalog set data = json_replace(data, ?, ?) where dir = ?", [field, replace, dir]);
  }
  finally { db.close(); }
}

// F-new-catalog-earlier-list
test("an earlier saved list stays available while the device logs are offline", async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "article", title: "Learn", body: "Try recall." });
  const mark = addHighlight(item, { exact: item.body, intent: "question" });
  sourceCatalog(lib);
  // Original version 6 rows had the complete questions but no separate identities.
  damageCachedMark(lib, item.dir, "$.revisions");
  damageCachedMark(lib, item.dir, "$.history");
  offloadQuestion(item.dir);
  expect(cachedCatalog(lib)).toMatchObject([{ dir: item.dir, questions: [{ id: mark.id }] }]);
  expect(sourceCatalog(lib)[0]?.unavailable).toContain("Finder");
});

function finishNoteDownload(lib: Library, item: Item, damage?: "missing rev" | "missing item" | "wrong item") {
  const note = join(item.dir, ".notes.md.icloud");
  writeFileSync(note, "My note");
  expect(sourceCatalog(lib).find(row => row.dir === item.dir)?.unavailable).toContain("Finder");
  if (damage) {
    damageCachedMark(lib, item.dir, "$.history");
    damageCachedMark(lib, item.dir, "$.revisions");
    const field = damage === "missing rev" ? "$.questions[0].rev" : "$.questions[0].item";
    damageCachedMark(lib, item.dir, field, damage === "wrong item" ? ulid() : undefined);
  } else damageCachedMark(lib, item.dir, "$.questions");
  renameSync(note, join(item.dir, "notes.md"));
}

// F-new-catalog-note-recovery
for (const state of ["empty", "new question", "earlier question"]) test(`a finished note download leaves the article usable beside a waiting book (${state})`, async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "article", title: "Learn", body: "Try recall." });
  const other = await createItem(lib, { type: "article", title: "Book", body: "A different source." });
  const book = join(dirname(item.dir), "My book");
  renameSync(other.dir, book);
  const ask = () => addHighlight(item, { exact: item.body, intent: "question" });
  const earlier = state === "earlier question" ? ask() : undefined;
  finishNoteDownload(lib, item, earlier ? "missing rev" : undefined);
  const mark = state === "new question" ? ask() : earlier;
  renameSync(join(book, "doc.md"), join(book, ".doc.md.icloud"));
  for (let run = 0; run < 2; run++) {
    expect(listedItem(lib, item.meta.id).body).toBe(item.body);
    expect(findItem(lib, item.meta.id).dir).toBe(item.dir);
    if (mark) expect(findAnnotation(lib, mark.id).item.dir).toBe(item.dir);
    const rows = sourceCatalog(lib);
    expect(rows.filter(row => !row.unavailable)).toMatchObject([{ dir: item.dir, questions: mark ? [{ id: mark.id }] : [] }]);
    expect(rows.find(row => row.dir === book)?.unavailable).toContain("My book");
  }
});

// F-new-catalog-note-recovery, F-new-catalog-question-owner
for (const [waiting, damage] of [
  ["copy", "missing rev"], ["book", "missing rev"], ["book", "missing item"], ["book", "wrong item"],
] as const) test(`a finished note download cannot clear a missing phone answer (${waiting}, ${damage})`, async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "article", title: "Learn", body: "Try recall." });
  const mark = addHighlight(item, { exact: item.body, intent: "question" });
  const phone = join(item.dir, "annotations.phone.jsonl");
  const latest = JSON.stringify({ ...mark, rev: 2, answers: [{ text: "From phone", ts: mark.ts }] }) + "\n";
  // Either the partial list saw the answer or only the missing copy has it.
  if (waiting === "book") writeFileSync(phone, latest);
  finishNoteDownload(lib, item, damage);
  const dir = join(dirname(item.dir), waiting === "copy" ? "." + basename(item.dir) + " copy.icloud" : "My book");
  if (waiting === "copy") {
    cpSync(item.dir, dir, { recursive: true });
    writeFileSync(join(dir, "annotations.phone.jsonl"), latest);
  } else {
    mkdirSync(dir);
    writeFileSync(join(dir, ".doc.md.icloud"), "");
    rmSync(phone);
  }
  for (let run = 0; run < 2; run++) {
    await expect(answerQuestion(lib, mark.id, { text: "From Mac" })).rejects.toThrow(/Finder/);
    expect(sourceCatalog(lib)[0]?.unavailable).toContain("Finder");
  }
  writeFileSync(phone, latest);
  rmSync(dir, { recursive: true });
  const { question } = await answerQuestion(lib, mark.id, { text: "From Mac" });
  expect(question.answers?.map(a => a.text)).toEqual(["From phone", "From Mac"]);
});

// F-new-catalog-missing-answer, F-new-catalog-missing-details, F-new-catalog-legacy-answer
for (const [earlier, fields] of [
  [false, ["ts", "rev", "id", "item", "answers", "$.questions", "$.revisions[0]", "$.details.path", "$.meta.title", "$.meta.id"]],
  [true, ["exact", "answers[0].text", "intent", "prefix", "suffix", "ts", "rev", "id", "item"]],
] as const) for (const field of fields) {
  test(`a damaged saved list cannot let an answer replace a missing phone revision (${earlier ? "earlier list, " : ""}${field})`, async () => {
    const lib = await tempLibrary();
    const item = await createItem(lib, { type: "article", title: "Learn", body: "Try recall." });
    const mark = addHighlight(item, { exact: item.body, intent: "question" });
    const phone = join(item.dir, "annotations.phone.jsonl");
    const latest = JSON.stringify({ ...mark, rev: 2, answers: [{ text: "From phone", ts: mark.ts }] }) + "\n";
    writeFileSync(phone, latest);
    expect(sourceCatalog(lib)[0]?.questions[0]?.rev).toBe(2);
    if (earlier) {
      damageCachedMark(lib, item.dir, "$.revisions");
      damageCachedMark(lib, item.dir, "$.history");
    }
    damageCachedMark(lib, item.dir, field.startsWith("$") ? field : `$.questions[0].${field}`, field === "$.meta.id" ? "truncated" : undefined);
    cpSync(item.dir, join(dirname(item.dir), "." + basename(item.dir) + " copy.icloud"), { recursive: true });
    expect(findAnnotation(lib, mark.id).annotation.rev).toBe(2);
    rmSync(phone);
    await expect(answerQuestion(lib, mark.id, { text: "From Mac" })).rejects.toThrow(/copy.*Finder/);
    expect(sourceCatalog(lib)[0]?.unavailable).toMatch(/copy.*Finder/);
    await expect(answerQuestion(lib, mark.id, { text: "From Mac" })).rejects.toThrow(/copy.*Finder/);
    writeFileSync(phone, latest);
    const { question } = await answerQuestion(lib, mark.id, { text: "From Mac" });
    expect(question.answers?.map(a => a.text)).toEqual(["From phone", "From Mac"]);
  });
}

// F-new-catalog-legacy-answer
test("an earlier list can retain the only evidence of a missing phone answer on the Finder copy", async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "article", title: "Learn", body: "Try recall." });
  const mark = addHighlight(item, { exact: item.body, intent: "question" });
  const copy = item.dir + " copy";
  cpSync(item.dir, copy, { recursive: true });
  const latest = JSON.stringify({ ...mark, rev: 2, answers: [{ text: "From phone", ts: mark.ts }] }) + "\n";
  writeFileSync(join(copy, "annotations.phone.jsonl"), latest);
  expect(sourceCatalog(lib)[0]?.dir).toBe(item.dir);
  for (const path of ["$.revisions", "$.history", "$.questions[0].rev"]) damageCachedMark(lib, copy, path);
  renameSync(copy, join(dirname(copy), "." + basename(copy) + ".icloud"));
  await expect(answerQuestion(lib, mark.id, { text: "From Mac" })).rejects.toThrow(/copy.*Finder/);
  expect(sourceCatalog(lib)[0]?.unavailable).toMatch(/copy.*Finder/);
  writeFileSync(join(item.dir, "annotations.phone.jsonl"), latest);
  const { question } = await answerQuestion(lib, mark.id, { text: "From Mac" });
  expect(question.answers?.map(a => a.text)).toEqual(["From phone", "From Mac"]);
});

// F-new-catalog-copy-highlight
for (const part of ["document", "folder"]) test(`a damaged first highlight hint on a downloading copy leaves the original available (${part})`, async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "article", title: "Learn", body: "Try recall." });
  const mark = addHighlight(item, { exact: item.body, intent: "question" });
  const copy = item.dir + " copy", id = item.meta.id;
  cpSync(item.dir, copy, { recursive: true });
  expect(sourceCatalog(lib)[0]?.dir).toBe(item.dir);
  damageCachedMark(lib, copy, "$.firstHighlight", "truncated");
  const path = part === "folder" ? copy : join(copy, "doc.md");
  renameSync(path, join(dirname(path), "." + basename(path) + ".icloud"));
  for (let run = 0; run < 2; run++) {
    expect(listedItem(lib, id).dir).toBe(item.dir);
    expect(findAnnotation(lib, mark.id).item.dir).toBe(item.dir);
    expect(sourceCatalog(lib).filter(row => !row.unavailable)).toMatchObject([{ dir: item.dir, questions: [{ id: mark.id }] }]);
  }
});

// F-new-catalog-retitled-mark
for (const [intent, command] of [["question", "questions"], ["apply", "tries"]] as const)
  test(`a retitled article keeps its marks when another book is downloading (${intent})`, async () => {
    const lib = await tempLibrary();
    const item = await createItem(lib, { type: "article", title: "Learn", body: "Try recall." });
    const mark = addHighlight(item, { exact: item.body, intent });
    await renameItem(lib, item.meta.id, "New title");
    expect(sourceCatalog(lib)[0]?.[command]).toMatchObject([{ id: mark.id }]);
    damageCachedMark(lib, item.dir, "$.firstHighlight");
    const book = join(dirname(item.dir), "My book");
    mkdirSync(book);
    writeFileSync(join(book, ".doc.md.icloud"), "");
    const { result, reads } = readProbe(lib, `
      const { itemCommands } = await import(core + "../../cli/src/cmd-items.ts");
      active = true;
      const result = (await itemCommands.${command}.run([], { "with-status": true })).data;
    `);
    expect(result).toMatchObject({ [command]: [{ id: mark.id, item_title: "New title" }], warning: expect.stringMatching(/My book.*Finder/) });
    expect(reads.filter(p => p.startsWith(item.dir))).toEqual([]);
    expect(findAnnotation(lib, mark.id).item.dir).toBe(item.dir);
  });

// F-new-catalog-revision-fields, F-new-catalog-missing-mark, F-new-catalog-mismatched-revision
for (const [intent, field, value] of [
  ["question", "rev"], ["apply", "ts"], ["question", "whole mark"], ["apply", "whole mark"],
  ["question", "rev", 99], ["apply", "ts", "not-a-date"], ["question", "$.revisions[0].id", "truncated"],
] as const)
  test(`a broken cached revision cannot block an available source (${intent}, ${field}, ${value ?? "absent"})`, async () => {
    const lib = await tempLibrary();
    const item = await createItem(lib, { type: "article", title: "Learn", body: "Recall improves memory." });
    const id = item.meta.id, mark = addHighlight(item, { exact: item.body, intent });
    const book = join(dirname(item.dir), "My book");
    mkdirSync(book);
    writeFileSync(join(book, ".doc.md.icloud"), "");
    sourceCatalog(lib);
    const marks = intent === "question" ? "questions" : "tries";
    const key = field.startsWith("$") ? field : `$.${marks}[0]` + (field === "whole mark" ? "" : "." + field);
    damageCachedMark(lib, item.dir, key, value);
    expect(listedItem(lib, id).dir).toBe(item.dir);
    expect(findItem(lib, id).dir).toBe(item.dir);
    expect(itemsForChange(lib, new Set([id]))[0]?.dir).toBe(item.dir);
    expect(findAnnotation(lib, mark.id).annotation.rev).toBe(1);
    expect(sourceCatalog(lib).filter(row => !row.unavailable)).toMatchObject([{ dir: item.dir, [marks]: [{ id: mark.id, rev: 1, ts: mark.ts }] }]);
    expect(cachedCatalog(lib)?.[0]?.[marks][0]).toMatchObject({ id: mark.id, rev: 1, ts: mark.ts });
  });

function checkMissingRevision(lib: Library, item: Item, markId: string) {
  const id = item.meta.id, copy = item.dir + " copy";
  const phone = join(item.dir, "annotations.phone.jsonl"), latest = readFileSync(phone);
  cpSync(item.dir, join(dirname(copy), "." + basename(copy) + ".icloud"), { recursive: true });
  rmSync(phone);
  const warning = `Download “${basename(copy)}” in Finder`;
  expectSourceWaiting(lib, id, warning);
  expect(() => findAnnotation(lib, markId)).toThrow(warning);
  expect(sourceCatalog(lib).find(row => row.meta.id === id)?.unavailable).toContain(warning);
  // A later edit on another device does not replace the missing line.
  const later = { ...JSON.parse(latest.toString()), rev: 3, note: "Edited again" };
  writeFileSync(join(item.dir, "annotations.tablet.jsonl"), JSON.stringify(later) + "\n");
  expect(() => findAnnotation(lib, markId)).toThrow(warning);
  writeFileSync(phone, latest);
  expect(findAnnotation(lib, markId).annotation).toMatchObject({ rev: 3, note: "Edited again" });
}

// F-new-catalog-current-history
test("a waiting source note keeps the complete plan just read from the device logs", async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "article", title: "Learn", body: "Recall improves memory." });
  const mark = addHighlight(item, { exact: item.body, intent: "apply" });
  expect(sourceCatalog(lib)[0]?.tries[0]?.rev).toBe(1);
  const phone = join(item.dir, "annotations.phone.jsonl");
  writeFileSync(phone, JSON.stringify({ ...mark, rev: 2, note: "A later edit." }) + "\n");
  const marker = join(item.dir, ".notes.md.icloud");
  writeFileSync(marker, "");
  expect(sourceCatalog(lib)[0]?.unavailable).toContain("Finder");
  rmSync(marker);
  checkMissingRevision(lib, item, mark.id);
});

// F-new-catalog-interrupted-history
for (const pending of ["notes.md", "annotations.phone.jsonl"]) test(`a download warning keeps the last complete question history (${pending})`, async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "article", title: "Learn", body: "Recall improves memory." });
  const mark = addHighlight(item, { exact: item.body, intent: "question" });
  const phone = join(item.dir, "annotations.phone.jsonl");
  const latest = JSON.stringify({ ...mark, rev: 2, note: "The later edit." }) + "\n";
  writeFileSync(phone, latest);
  expect(sourceCatalog(lib)[0]?.questions[0]?.rev).toBe(2);
  const marker = join(item.dir, "." + pending + ".icloud");
  writeFileSync(marker, "");
  expect(sourceCatalog(lib)[0]?.unavailable).toContain("Finder");
  rmSync(marker);
  checkMissingRevision(lib, item, mark.id);
});

// F-new-catalog-sibling-history, F-new-catalog-interrupted-sibling
for (const scope of ["another source", "same source", "interrupted"]) test(`one damaged plan in the index cannot hide a missing question revision (${scope})`, async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "article", title: "Learn", body: "Recall first. Then compare." });
  const mark = addHighlight(item, { exact: "Recall first.", intent: "question" });
  const other = scope === "another source" ? await createItem(lib, { type: "article", title: "Practice", body: "Then compare." }) : item;
  addHighlight(other, { exact: "Then compare.", intent: "apply" });
  const phone = join(item.dir, "annotations.phone.jsonl");
  const latest = JSON.stringify({ ...mark, rev: 2, note: "A later edit." }) + "\n";
  writeFileSync(phone, latest);
  expect(sourceCatalog(lib).find(row => row.dir === item.dir)?.questions[0]?.rev).toBe(2);
  damageCachedMark(lib, other.dir, "$.tries[0].rev");
  if (scope === "interrupted") {
    const marker = join(item.dir, ".annotations.phone.jsonl.icloud");
    writeFileSync(marker, "");
    expect(sourceCatalog(lib)[0]?.unavailable).toContain("Finder");
    rmSync(marker);
  }
  checkMissingRevision(lib, item, mark.id);
});

// F-new-copy-invalid-revision
for (const waiting of [false, true]) test(`an extra damaged line in identical question histories leaves the source usable (${waiting ? "waiting" : "local"})`, async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "article", title: "Learn", body: "Recall improves memory." });
  const id = item.meta.id, mark = addHighlight(item, { exact: item.body, intent: "question" });
  writeFileSync(join(item.dir, "annotations.phone.jsonl"), JSON.stringify({ item: id, id: mark.id, rev: 2 }) + "\n");
  const copy = item.dir + " copy";
  cpSync(item.dir, copy, { recursive: true });
  if (waiting) renameSync(join(copy, "doc.md"), join(copy, ".doc.md.icloud"));
  expect(listedItem(lib, id).dir).toBe(item.dir);
  expect(findItem(lib, id).dir).toBe(item.dir);
  expect(itemsForChange(lib, new Set([id]))[0]?.dir).toBe(item.dir);
  expect(findAnnotation(lib, mark.id).annotation.rev).toBe(1);
  expect(sourceCatalog(lib).filter(row => !row.unavailable)).toMatchObject([{ dir: item.dir, questions: [{ rev: 1 }] }]);
});

// F-new-lastknown-damaged-owner
test("a damaged device record can flag a missing original without proving a revision", async () => {
  const { lib, id, mark, original } = await copiedQuestion("cold", "capture", "My book");
  const log = readdirSync(original).find(name => name.endsWith(".jsonl"))!;
  writeFileSync(join(original, log), JSON.stringify({ id: mark.id, item: id, rev: 2, ts: mark.ts }) + "\n");
  renameSync(join(original, "doc.md"), join(original, ".doc.md.icloud"));
  const warning = /Download .*My book.*Finder/;
  expect(() => listedItem(lib, id)).toThrow(warning);
  expect(() => findAnnotation(lib, mark.id)).toThrow(warning);
  expect(sourceCatalog(lib)[0]?.unavailable).toMatch(warning);
});

// F-new-lastknown-partial
for (const scope of ["document", "year"]) test(`a duplicate must account for the unavailable folder’s listed question (${scope})`, async () => {
  const { lib, id, mark, original, copy } = await copiedQuestion("cold", "capture", "My book");
  const year = join(dirname(dirname(original)), String(Number(basename(dirname(original))) + 1));
  if (scope === "year") {
    mkdirSync(year);
    renameSync(original, join(year, "My book"));
  }
  expect(sourceCatalog(lib)[0]?.dir).toBe(copy);
  if (scope === "year") renameSync(year, join(dirname(year), "." + basename(year) + ".icloud"));
  else {
    // The document and latest revision disappear while an older line remains.
    const log = readdirSync(original).find(name => name.endsWith(".jsonl"))!;
    writeFileSync(join(original, log), readFileSync(join(copy, log)));
    renameSync(join(original, "doc.md"), join(original, ".doc.md.icloud"));
  }
  const warning = `Download “${basename(scope === "year" ? year : original)}” in Finder`;
  for (let run = 0; run < 2; run++) {
    expect(() => listedItem(lib, id)).toThrow(warning);
    expect(() => findAnnotation(lib, mark.id)).toThrow(warning);
    expect(sourceCatalog(lib)[0]?.unavailable).toContain(warning);
  }
});

// F-new-lastknown-finder, F-new-lastknown-title
for (const scope of ["folder", "document"]) test(`a waiting note cannot turn the selected Finder folder into a duplicate (${scope})`, async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "article", title: "Learn", body: "The older text." });
  const id = item.meta.id, selected = item.dir + " copy", earlier = join(lib.root, "earlier");
  renameSync(item.dir, earlier);
  cpSync(earlier, selected, { recursive: true });
  const doc = join(selected, "doc.md");
  writeFileSync(doc, readFileSync(doc, "utf8").replace("older", "latest").replace("Learn", "Current lesson"));
  expect(sourceCatalog(lib)[0]?.dir).toBe(selected);
  const note = join(selected, ".notes.md.icloud");
  writeFileSync(note, "My source note");
  const warning = `Download “${basename(selected)}” in Finder`;
  expect(sourceCatalog(lib)[0]?.unavailable).toContain(warning);
  expect(cachedCatalog(lib)?.[0]?.unavailable).toContain(warning);
  renameSync(note, join(selected, "notes.md"));
  const path = scope === "folder" ? selected : doc;
  renameSync(path, join(dirname(path), "." + basename(path) + ".icloud"));
  renameSync(earlier, item.dir);
  for (let run = 0; run < 2; run++) {
    expectSourceWaiting(lib, id, warning);
    const row = sourceCatalog(lib)[0];
    expect(row?.unavailable).toContain(warning);
    expect(row).toMatchObject({ dir: selected, meta: { title: "Current lesson" } });
    expect(cachedCatalog(lib)?.[0]?.dir).toBe(selected);
  }
});

// F-new-warning-folder-reused
test("a reused folder cannot clear a replacement copy for editing", async () => {
  const lib = await tempLibrary();
  const first = await createItem(lib, { type: "article", title: "First", body: "A thought." });
  const original = join(dirname(first.dir), "My book");
  renameSync(first.dir, original);
  const article = await createItem(lib, { type: "article", title: "Learn", body: "A question." });
  const mark = addHighlight(article, { exact: article.body, intent: "question" });
  expect(sourceCatalog(lib)).toHaveLength(2);
  renameSync(original, join(lib.root, "First"));
  renameSync(article.dir, original);
  cpSync(original, article.dir, { recursive: true });
  reviseAnnotation(readItemDir(original), mark, { note: "A newer question." });
  renameSync(original, join(dirname(original), ".My book.icloud"));
  const warning = /Download .*My book.*Finder/;
  expect(() => findAnnotation(lib, mark.id)).toThrow(warning);
  expect(() => findItem(lib, article.meta.id)).toThrow(warning);
  expect(sourceCatalog(lib).filter(row => !row.unavailable)).toEqual([]);
});

// F-new-source-pending-original
for (const listing of ["cold", "both listed"] as const) for (const name of ["capture", "same ID"] as const) {
  test(`an older question waits for the renamed original’s document and log (${listing}, ${name})`, async () => {
    const { lib, id, mark, original, copy } = await copiedQuestion(listing, name, "My book");
    const log = offloadQuestion(original);
    const warning = /Download .*My book.*Finder/;
    for (let run = 0; run < 2; run++) {
      expectSourceWaiting(lib, id, warning);
      expect(() => findAnnotation(lib, mark.id)).toThrow(warning);
      expect(sourceCatalog(lib).filter(row => !row.unavailable)).toEqual([]);
    }
    renameSync(join(original, "." + log + ".icloud"), join(original, log));
    expect(() => findAnnotation(lib, mark.id)).toThrow(warning);
    renameSync(join(original, ".doc.md.icloud"), join(original, "doc.md"));
    expect(() => findAnnotation(lib, mark.id)).toThrow(/copy.*Finder/);
    rmSync(copy, { recursive: true });
    expect(findAnnotation(lib, mark.id).annotation.rev).toBe(2);
  });
}

type CopyCase = {
  original?: "My book" | "Chapter 7" | "capture";
  copy: string;
  problem: "document" | "folder" | "damage";
  listed?: "original" | "copy";
  question?: "before" | "after" | "both";
  notes?: boolean;
};

const copies: CopyCase[] = [
  // F-new-source-numbered-log
  { original: "Chapter 7", copy: "Chapter", problem: "document", question: "both" },
  { original: "Chapter 7", copy: "Chapter", problem: "damage", question: "both" },
  { original: "Chapter 7", copy: "Chapter", problem: "document", question: "after" },
  { original: "Chapter 7", copy: "Chapter", problem: "document", question: "both", listed: "original" },
  // F-new-source-cold-capture-year, F-new-source-unconfirmed-capture
  { copy: "next year", problem: "document" },
  { copy: "zzz-id", problem: "document", listed: "copy" },
  { copy: "next year", problem: "document", listed: "copy" },
  // F-new-source-cold-capture-notes, F-new-source-damaged-notes
  { copy: "zzz-id", problem: "damage", notes: true },
  { copy: "next year", problem: "damage", notes: true },
  { copy: "zzz-id", problem: "document", notes: true },
  { copy: "aaa-id", problem: "document", notes: true },
  { copy: "My book copy", problem: "damage" },
  { copy: "My book copy 2", problem: "damage" },
  { copy: "My book 2", problem: "damage" },
  { copy: "My book copy", problem: "document", question: "before", listed: "copy" },
  { copy: "Earlier", problem: "damage", question: "before", listed: "copy" },
  { copy: "Yesterday", problem: "folder", question: "before" },
  { copy: "Earlier", problem: "folder", question: "before" },
  { copy: "zzz-id", problem: "damage", question: "before" },
  { copy: "aaa-id", problem: "document", question: "before" },
  { copy: "zzz-id", problem: "folder", question: "before" },
  { copy: "capture", problem: "folder", question: "before" },
  { original: "capture", copy: "aaa-id", problem: "document", question: "before" },
  { original: "capture", copy: "aaa-id", problem: "damage", question: "before" },
  { copy: "next year", problem: "document", question: "before", listed: "original" },
  { copy: "next year", problem: "folder", question: "before", listed: "original" },
];
// F-new-source-ownership-stale-list, F-new-source-ownership-cold-folder, F-new-source-ownership-log
// F-new-source-ownership-renamed, F-new-source-copy-first, F-new-source-offline-capture
// F-new-source-unmarked-copy
for (const scenario of copies) test(`a copy cannot replace an unresolved original ${JSON.stringify(scenario)}`, async () => {
  const { original: name = "My book", copy: copyName, problem, question, listed, notes } = scenario;
  const lib = await tempLibrary();
  const a = await createItem(lib, { type: "article", title: "Learn", body: "A thought." });
  if (question === "before" || question === "both") addHighlight(a, { exact: a.body, intent: "question" });
  const id = a.meta.id, year = dirname(a.dir);
  const receipt = notes ? await fileItemSkills(lib, id, { filed: ["teaching"] }) : undefined;
  const original = name === "capture" ? a.dir : join(year, name);
  const copy = copyName === "next year"
    ? join(dirname(year), String(Number(basename(year)) + 1), basename(a.dir))
    : copyName === "capture" ? a.dir : join(year, copyName.replace("-id", "-" + id));
  const first = listed === "copy" ? copy : original;
  mkdirSync(dirname(first), { recursive: true });
  if (first !== a.dir) renameSync(a.dir, first);
  if (listed) expect(sourceCatalog(lib).map(row => row.dir)).toEqual([first]);
  cpSync(first, first === copy ? original : copy, { recursive: true });
  if (question === "after" || question === "both") addHighlight(readItemDir(original), { exact: "thought", intent: "question" });
  const mark = addHighlight(readItemDir(copy), { exact: "thought", intent: "keep" });
  if (receipt) writeFileSync(join(original, "notes.md"), "The current notes.");
  const doc = join(original, "doc.md");
  if (problem === "damage") writeFileSync(doc, "---\ntitle: [\n---\n");
  else if (problem === "folder") renameSync(original, join(year, "." + basename(original) + ".icloud"));
  else renameSync(doc, join(original, ".doc.md.icloud"));

  const reason = problem === "damage" ? /doc.md/ : /iCloud.*Finder/;
  const lookups = [
    () => listedItem(lib, id),
    () => findItemDir(lib, id),
    () => findItem(lib, id),
    () => itemsForChange(lib, new Set([id])),
    () => findAnnotation(lib, mark.id),
  ];
  for (let run = 0; run < 2; run++) {
    const errors = lookups.map(lookup => {
      try { lookup(); return "accepted the copy"; }
      catch (e) { return (e as Error).message; }
    });
    const available = sourceCatalog(lib).filter(row => !row.unavailable);
    expect({ errors, available: available.map(row => row.dir) }).toEqual({
      errors: lookups.map(() => expect.stringMatching(reason)), available: [],
    });
  }
  if (receipt) {
    await expect(fileItemSkills(lib, id, { filed: receipt.filed, undo: true })).rejects.toThrow(reason);
    await expect(setNotes(lib, id, "A misplaced edit")).rejects.toThrow(reason);
    expect(readItemDir(copy).meta.skills).toEqual(["teaching"]);
  }
});

// F-new-source-capture-shares, F-new-source-independent-notes, F-new-source-share-neighbor
const neighbors = [
  { offline: "document", listed: true },
  { offline: "folder", listed: true },
  { offline: "folder" },
  { offline: "placeholder", listed: true },
  { offline: "placeholder", notes: true },
  { offline: "placeholder" },
  { offline: "placeholder", listed: true, retitled: true },
  { offline: "placeholder", url: "https://example.test/lesson" },
  { offline: "placeholder", file: "Reading material.md" },
  { offline: "placeholder", file: "Reading material.md", notes: true },
  { offline: "placeholder", file: "Reading material.md", notes: true, listed: true },
  { offline: "placeholder", file: "Long reading assignment ".repeat(4) + "notes.md", notes: true },
];
// F-new-source-unrelated-copy, F-new-source-unrelated-file, F-new-source-cold-neighbor
for (const scenario of neighbors) test(`an unrelated download leaves the article, its question and filing receipt usable ${JSON.stringify(scenario)}`, async () => {
  const { file, url, offline, listed, retitled, notes } = scenario;
  const lib = await tempLibrary();
  const capture = file || url ? { id: ulid(), added: new Date().toISOString(), file, url: file ?? url! } : undefined;
  const a = await createItem(lib, { type: "article", title: "Learning", body: "A thought.", url, capture,
    source: file ? { ext: "md", data: "A thought." } : undefined });
  const mark = addHighlight(a, { exact: a.body, intent: "question" });
  const id = a.meta.id;
  const { filed } = await fileItemSkills(lib, id, { filed: ["teaching"] });
  if (offline === "placeholder") {
    if (listed) sourceCatalog(lib);
    if (retitled) await renameItem(lib, id, "The new title");
    const dir = join(dirname(a.dir), "Hidden");
    mkdirSync(dir);
    writeFileSync(join(dir, ".doc.md.icloud"), "");
    if (notes) writeFileSync(join(dir, "notes.md"), "A different book’s notes.");
  } else {
    const b = await createItem(lib, { type: "article", title: "Other", body: "Another thought." });
    const copy = b.dir + " copy";
    cpSync(b.dir, copy, { recursive: true });
    if (listed) expect(sourceCatalog(lib)).toHaveLength(2);
    const path = offline === "folder" ? copy : join(copy, "doc.md");
    renameSync(path, join(dirname(path), "." + basename(path) + ".icloud"));
  }
  for (let run = 0; run < 2; run++) {
    expect(listedItem(lib, id).dir).toBe(a.dir);
    expect(findItemDir(lib, id)).toBe(a.dir);
    expect(findItem(lib, id).dir).toBe(a.dir);
    expect(itemsForChange(lib, new Set([id]))[0]?.dir).toBe(a.dir);
    expect(findAnnotation(lib, mark.id).item.dir).toBe(a.dir);
    const rows = sourceCatalog(lib).filter(row => !row.unavailable && row.meta.id === id);
    expect(rows).toMatchObject([{ dir: a.dir, questions: [{ id: mark.id }] }]);
  }
  const undo = await fileItemSkills(lib, id, { filed, undo: true });
  expect(undo.meta.skills).toEqual([]);
});

// F-new-source-own-download, F-new-source-copy-download
const downloads = [
  { capture: true },
  { listed: true },
  { marked: true },
  { listed: true, folder: true },
  { listed: true, copy: true },
  { marked: true, copy: true },
];
for (const scenario of downloads) test(`Reader names the requested download when two sources are unavailable ${JSON.stringify(scenario)}`, async () => {
  const { capture, listed, marked, folder, copy } = scenario;
  const lib = await tempLibrary();
  const a = await createItem(lib, { type: "article", title: "Learn", body: "A thought." });
  const year = dirname(a.dir);
  const original = capture ? a.dir : join(year, "My book");
  if (marked) addHighlight(a, { exact: a.body, intent: "question" });
  if (original !== a.dir) renameSync(a.dir, original);
  if (listed) sourceCatalog(lib);
  if (copy) cpSync(original, join(year, "Earlier"), { recursive: true });
  mkdirSync(join(year, ".Another article.icloud"));
  const path = folder ? original : join(original, "doc.md");
  renameSync(path, join(dirname(path), "." + basename(path) + ".icloud"));
  const id = a.meta.id;
  for (let run = 0; run < 2; run++) {
    for (const lookup of [() => listedItem(lib, id), () => findItemDir(lib, id), () => findItem(lib, id), () => itemsForChange(lib, new Set([id]))])
      expect(lookup).toThrow(`Download “${basename(original)}” in Finder`);
    sourceCatalog(lib);
  }
});

// F-new-source-renamed-read
test("a targeted lookup never opens the body of an unrelated renamed book", async () => {
  const lib = await tempLibrary();
  const a = await createItem(lib, { type: "article", title: "One", body: "One thought." });
  const b = await createItem(lib, { type: "article", title: "Other", body: "A long read." });
  const renamed = join(dirname(b.dir), "The book");
  renameSync(b.dir, renamed);
  const probe = readProbe(lib, `
    const { findItem } = await import(core + "items.ts");
    active = true;
    const result = findItem(lib, ${JSON.stringify(a.meta.id)}).body;
  `);
  expect(probe.result).toBe(a.body);
  expect(probe.reads.filter(p => p.endsWith("/doc.md"))).toEqual([a.docPath]);
});

// F-new-source-noted-reads
for (const shared of [false, true]) test(`ls --ids skips a renamed book with notes before the first listing (${shared ? "shared file" : "article"})`, async () => {
  const lib = await tempLibrary();
  const target = await createItem(lib, {
    type: "markdown", title: "Learning", body: "Practice helps.",
    capture: shared ? { id: ulid(), added: new Date().toISOString(), file: "Study notes.md", url: "Study notes.md" } : undefined,
    source: shared ? { ext: "md", data: "Practice helps." } : undefined,
  });
  const other = await createItem(lib, { type: "article", title: "Other", body: "A different book." });
  writeFileSync(join(other.dir, "notes.md"), "My reading notes.");
  renameSync(other.dir, join(dirname(other.dir), "My book"));
  const probe = readProbe(lib, `
    const { itemCommands } = await import(core + "../../cli/src/cmd-items.ts");
    active = true;
    const result = (await itemCommands.ls.run([], { ids: "${target.meta.id}" })).data;
  `);
  expect(probe.result).toMatchObject([{ id: target.meta.id }]);
  expect(probe.reads.filter(path => path.includes("/items/"))).toEqual([target.docPath]);
});

// F-new-source-unrelated-logs, F-new-source-renamed-reads
for (const renamed of [false, true]) test(`ls --ids skips unchanged highlight logs on unrelated renamed books (${renamed ? "renamed" : "normal"})`, async () => {
  const lib = await tempLibrary();
  const target = await createItem(lib, { type: "article", title: "One", body: "One thought." });
  const dir = renamed ? join(dirname(target.dir), "My book") : target.dir;
  if (renamed) renameSync(target.dir, dir);
  for (const title of ["Biology", "Chemistry"]) {
    const item = await createItem(lib, { type: "article", title, body: "Another thought." });
    addHighlight(item, { exact: item.body, intent: "question" });
    renameSync(item.dir, join(dirname(item.dir), title));
  }
  expect(sourceCatalog(lib)).toHaveLength(3);
  const probe = readProbe(lib, `
    const { itemCommands } = await import(core + "../../cli/src/cmd-items.ts");
    active = true;
    const result = (await itemCommands.ls.run([], { ids: ${JSON.stringify(target.meta.id)} })).data;
  `);
  expect(probe.result).toMatchObject([{ id: target.meta.id }]);
  expect(probe.reads.filter(p => p.includes("/items/"))).toEqual([join(dir, "doc.md")]);
});

for (const [scope, variant, name] of [
  ["document", "question after", "later"],
  ["folder", "question after", "later"],
  ["document", "question before", "later"],
  ["document", "question before", "Finder"],
  ["damage", "question before", "Finder"],
  ["folder", "question before", "Finder"],
  ["damage", "retitled", "later"],
  ["document", "shared", "later"],
  ["document", "question before", "earlier"],
  ["document", "question before", "cold Finder"],
  ["folder", "question before", "cold Finder"],
  ["damage", "question before", "cold Finder"],
] as const) test(name === "cold Finder"
  // F-new-source-cold-finder
  ? `a local article stays readable before its first listing when a Finder copy fails (${scope})`
  // F-new-source-offline-duplicate, F-new-source-copy-logs, F-new-source-copy-title
  // F-new-source-copy-writes, F-new-source-highlight-duplicate
  : `a previously listed local article stays readable while its duplicate downloads (${scope}, ${variant}, ${name})`, async () => {
  const lib = await tempLibrary();
  const url = "https://example.test/read";
  const capture = variant === "shared" ? { id: ulid(), added: new Date().toISOString(), url } : undefined;
  const item = await createItem(lib, { type: "article", title: "One", body: "One thought.", url, capture });
  const id = item.meta.id;
  if (variant === "retitled") await renameItem(lib, id, "My new article title");
  // As in the source list, a renamed folder loses to a matching ID even when it sorts first.
  const copy = name === "Finder" || name === "cold Finder" ? item.dir + " copy" : join(dirname(item.dir), name === "earlier" ? "Earlier" : "zzz-" + id);
  const question = () => addHighlight(item, { exact: item.body, intent: "question" });
  const prior = variant === "question before" ? question() : undefined;
  cpSync(item.dir, copy, { recursive: true });
  const mark = prior ?? question();
  const local = () => sourceCatalog(lib).filter(row => !row.unavailable).map(row => [row.dir, row.questions[0]?.id]);
  if (name !== "cold Finder") expect(local()).toEqual([[item.dir, mark.id]]);
  const path = scope === "folder" ? copy : join(copy, "doc.md");
  if (scope === "damage") writeFileSync(path, "---\ntitle: [\n---\n");
  else renameSync(path, join(dirname(path), "." + basename(path) + ".icloud"));
  for (let run = 0; run < 2; run++) {
    expect(listedItem(lib, id).dir).toBe(item.dir);
    expect(local()).toEqual([[item.dir, mark.id]]);
    expect(findItem(lib, id).dir).toBe(item.dir);
    expect(findItemDir(lib, id)).toBe(item.dir);
    expect(itemsForChange(lib, new Set([id]))[0]?.dir).toBe(item.dir);
    expect(findAnnotation(lib, mark.id).item.dir).toBe(item.dir);
  }
});

// F-new-source-duplicate-io
for (const code of ["EBUSY", "EDEADLK", "EACCES"]) test(`a file error in a listed duplicate leaves only the original usable (${code})`, async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "article", title: "One", body: "One thought." });
  const id = item.meta.id, copy = join(dirname(item.dir), "zzz-" + id);
  cpSync(item.dir, copy, { recursive: true });
  expect(sourceCatalog(lib).map(row => row.dir)).toEqual([item.dir]);
  const { result } = readProbe(lib, `
    let unavailable;
    mock.module("node:fs", () => ({ ...fs, statSync(p, ...args) {
      if (p === unavailable) throw Object.assign(new Error("File unavailable"), { code: "${code}", path: p });
      return stat(p, ...args);
    }}));
    const { findItem, itemsForChange } = await import(core + "items.ts");
    const id = "${id}";
    const result = ${JSON.stringify([join(copy, "doc.md"), item.docPath])}.map(path => {
      unavailable = path;
      return [() => findItem(lib, id, {readOnly:true}), () => findItem(lib, id), () => itemsForChange(lib, new Set([id]))[0]]
        .map(lookup => { try { return lookup().dir; } catch { return "blocked"; } });
    });
  `);
  expect(result).toEqual([[item.dir, item.dir, item.dir], ["blocked", "blocked", "blocked"]]);
});

// F-new-source-offline-replaced, F-new-source-reused-suffix
for (const name of ["Chapter", "ID"]) test(`a new log under an old folder name cannot hide the article that moved (${name})`, async () => {
  const lib = await tempLibrary();
  const a = await createItem(lib, { type: "article", title: "One", body: "One thought." });
  const question = addHighlight(a, { exact: a.body, intent: "question" });
  const first = name === "ID" ? a.dir : join(dirname(a.dir), name), moved = first + " 2";
  if (first !== a.dir) renameSync(a.dir, first);
  expect(sourceCatalog(lib).map(row => row.dir)).toEqual([first]);
  renameSync(first, moved);
  const b = await createItem(lib, { type: "article", title: "Two", body: "Another thought." });
  addHighlight(b, { exact: b.body, intent: "keep" });
  renameSync(b.dir, first);
  renameSync(join(first, "doc.md"), join(first, ".doc.md.icloud"));
  expect(listedItem(lib, a.meta.id).dir).toBe(moved);
  expect(findItem(lib, a.meta.id).dir).toBe(moved);
  expect(findItemDir(lib, a.meta.id)).toBe(moved);
  expect(findAnnotation(lib, question.id).item.dir).toBe(moved);
  expect(itemsForChange(lib, new Set([a.meta.id]))[0]?.dir).toBe(moved);
  const warnings: string[] = [];
  expect(sourceCatalog(lib, warnings).filter(row => !row.unavailable)).toMatchObject([{ dir: moved, questions: [{ id: question.id }] }]);
  expect(warnings.join(" ")).toContain("iCloud");
});

// F-new-source-year-reappeared
for (const listed of [false, true]) test(`a prior list of a year cannot rule out the original returning there (${listed ? "listed" : "cold"})`, async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "article", title: "Learn", body: "A thought.", skills: ["teaching"] });
  const mark = addHighlight(item, { exact: item.body, intent: "question" });
  const id = item.meta.id, year = dirname(item.dir);
  const copy = join(dirname(year), String(Number(basename(year)) - 1), basename(item.dir));
  mkdirSync(dirname(copy));
  renameSync(item.dir, copy);
  await createItem(lib, { type: "article", title: "Other", body: "Only this was here before." });
  if (listed) expect(sourceCatalog(lib)).toHaveLength(2);
  cpSync(copy, item.dir, { recursive: true });
  reviseAnnotation(item, mark, { note: "A newer question" });
  renameSync(year, join(dirname(year), "." + basename(year) + ".icloud"));
  const reason = new RegExp("Download .*" + basename(year) + ".*Finder");
  const before = readFileSync(join(copy, "doc.md"), "utf8");
  for (let run = 0; run < 2; run++) {
    expect(() => listedItem(lib, id)).toThrow(reason);
    expect(() => findItem(lib, id)).toThrow(reason);
    expect(() => findItemDir(lib, id)).toThrow(reason);
    expect(() => findAnnotation(lib, mark.id)).toThrow(reason);
    expect(() => itemsForChange(lib, new Set([id]))).toThrow(reason);
    await expect(fileItemSkills(lib, id, { filed: ["teaching"], undo: true })).rejects.toThrow(reason);
    expect(readFileSync(join(copy, "doc.md"), "utf8")).toBe(before);
    expect(sourceCatalog(lib).filter(row => !row.unavailable)).toEqual([]);
  }
});

// F-new-source-folder-reused
for (const listed of [false, true]) for (const named of [false, true]) test(`a folder's previous owner cannot turn a download into a deletion (${listed ? "listed" : "cold"}, ${named ? "ID" : "renamed"})`, async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "article", title: "Learn", body: "My article." });
  const other = await createItem(lib, { type: "article", title: "Other", body: "Something else." });
  const dir = named ? other.dir : join(dirname(other.dir), "Reading");
  if (dir !== other.dir) renameSync(other.dir, dir);
  if (listed) expect(sourceCatalog(lib)).toHaveLength(2);
  renameSync(dir, join(lib.root, "Other"));
  renameSync(item.dir, dir);
  const doc = join(dir, "doc.md"), placeholder = join(dir, ".doc.md.icloud");
  renameSync(doc, placeholder);
  const id = item.meta.id, warning = "Download “" + basename(dir) + "” in Finder";
  for (let run = 0; run < 2; run++) {
    expect(() => itemsForChange(lib, new Set([id]))).toThrow(warning);
    expect(() => listedItem(lib, id)).toThrow(warning);
    expect(() => findItem(lib, id)).toThrow(warning);
    expect(() => findItemDir(lib, id)).toThrow(warning);
    expect(sourceCatalog(lib).filter(row => !row.unavailable)).toEqual([]);
  }
  renameSync(placeholder, doc);
  expect(itemsForChange(lib, new Set([id])).map(item => item.dir)).toEqual([dir]);
  expect(findItem(lib, id).dir).toBe(dir);
  rmSync(dir, { recursive: true });
  expect(itemsForChange(lib, new Set([id]))).toEqual([]);
});

// F-new-source-cached-copy
for (const listing of ["cold", "copy", "reused folder", "both"]) test(`an unchanged listed copy cannot replace a renamed article that is downloading (${listing})`, async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "article", title: "Learn", body: "Earlier text.", skills: ["teaching"] });
  const year = dirname(item.dir), copy = join(year, "Earlier"), original = join(year, "My book"), id = item.meta.id;
  renameSync(item.dir, copy);
  if (listing === "reused folder") {
    const other = await createItem(lib, { type: "article", title: "Other", body: "Another article." });
    renameSync(other.dir, original);
    expect(sourceCatalog(lib)).toHaveLength(2);
    renameSync(original, join(lib.root, "Other"));
  } else if (listing === "copy") expect(sourceCatalog(lib).map(row => row.dir)).toEqual([copy]);
  cpSync(copy, original, { recursive: true });
  const saved = readFileSync(join(copy, "doc.md"), "utf8");
  if (listing === "both") expect(sourceCatalog(lib).map(row => row.dir)).toEqual([copy]);
  writeFileSync(join(original, "doc.md"), saved.replace("Earlier text.", "Newer text."));
  renameSync(join(original, "doc.md"), join(original, ".doc.md.icloud"));
  const reason = /Download .My book.*Finder/;
  for (let run = 0; run < 2; run++) {
    expect(() => listedItem(lib, id)).toThrow(reason);
    expect(() => findItem(lib, id)).toThrow(reason);
    expect(() => findItemDir(lib, id)).toThrow(reason);
    expect(() => itemsForChange(lib, new Set([id]))).toThrow(reason);
    expect(sourceCatalog(lib).filter(row => !row.unavailable)).toEqual([]);
    await expect(fileItemSkills(lib, id, { filed: ["teaching"], undo: true })).rejects.toThrow(reason);
    expect(readFileSync(join(copy, "doc.md"), "utf8")).toBe(saved);
  }
});

// F-new-source-preview-undo
for (const listed of [true, false]) for (const renamed of [false, true]) test(`Undo of a skill deletion finds the kept article beside its Feed preview (${listed ? "listed" : "cold"}, ${renamed ? "new suffix" : "Finder"})`, async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "article", title: "Learn", body: "A thought.", skills: ["teaching"] });
  const id = item.meta.id, saved = readFileSync(item.docPath, "utf8");
  const kept = renamed ? join(dirname(item.dir), "folder-" + ulid()) : item.dir + " copy";
  cpSync(item.dir, kept, { recursive: true });
  const preview = saved.replace("status: inbox", "status: inbox\npreview: '2026-01-01'");
  writeFileSync(item.docPath, preview);
  expect(readItemDir(item.dir).meta.preview).toBeTruthy();
  if (listed) sourceCatalog(lib);
  const { removed } = await removeSkill(lib, "teaching", { archive: true });
  expect(removed.items).toMatchObject([{ id, archived: true }]);
  expect(readItemDir(kept).meta.skills).toEqual([]);
  await restoreSkill(lib, removed);
  expect(readItemDir(kept).meta.skills).toEqual(["teaching"]);
  expect(readItemDir(kept).meta.archived_at).toBeUndefined();
  expect(readFileSync(item.docPath, "utf8")).toBe(preview);
  expect(itemsForChange(lib, new Set([id])).map(item => item.dir)).toEqual([kept]);
  if (!renamed) expect(listedItem(lib, id).dir).toBe(kept);
  expect(sourceCatalog(lib).map(row => row.dir)).toEqual([kept]);
});

// F-new-source-log-property-order
for (const offline of [false, true]) test(`a copied question keeps its identity when only JSON key order changes (${offline ? "offline" : "local"})`, async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "article", title: "Learn", body: "A thought." });
  const mark = addHighlight(item, { exact: item.body, intent: "question" });
  reviseAnnotation(item, mark, { answers: [{ ts: mark.ts, text: "An answer." }] });
  const copy = item.dir + " copy";
  cpSync(item.dir, copy, { recursive: true });
  const log = join(copy, readdirSync(copy).find(name => name.endsWith(".jsonl"))!);
  const [first, second] = readFileSync(log, "utf8").trim().split("\n");
  const revision = JSON.parse(second!);
  revision.answers = [{ text: "An answer.", ts: mark.ts }];
  writeFileSync(log, first + "\n" + JSON.stringify(Object.fromEntries(Object.entries(revision).reverse())) + "\n");
  if (offline) renameSync(join(copy, "doc.md"), join(copy, ".doc.md.icloud"));
  expect(findAnnotation(lib, mark.id)).toMatchObject({ item: { dir: item.dir }, annotation: { rev: 2 } });
  expect(sourceCatalog(lib).filter(row => !row.unavailable).map(row => row.dir)).toEqual([item.dir]);
  writeFileSync(log, readFileSync(log, "utf8").replace("An answer.", "A different answer."));
  expect(() => findAnnotation(lib, mark.id)).toThrow(offline ? /Download.*Finder/ : /copy.*Finder/);
});

// F-new-source-nonfile-log
test("a folder named like a highlight log leaves a different question editable", async () => {
  const lib = await tempLibrary();
  const local = await createItem(lib, { type: "article", title: "Learn", body: "A thought." });
  const mark = addHighlight(local, { exact: local.body, intent: "question" });
  const other = await createItem(lib, { type: "article", title: "Other", body: "Another thought." });
  const own = addHighlight(other, { exact: other.body, intent: "question" });
  mkdirSync(join(other.dir, "annotations.orphan.jsonl"));
  renameSync(other.docPath, join(other.dir, ".doc.md.icloud"));
  const { item, annotation } = findAnnotation(lib, mark.id);
  reviseAnnotation(item, annotation, { note: "A question." });
  expect(findAnnotation(lib, mark.id).annotation.note).toBe("A question.");
  expect(() => findAnnotation(lib, own.id)).toThrow(/Download.*other-.*Finder/);
});

// F-new-source-retitle-scan
for (const listing of ["cold", "before", "after"]) test(`retitling an article leaves targeted refresh on its own document (${listing})`, async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "article", title: "Learn", body: "A thought." });
  for (const title of ["Other", "An essay", "Draft"]) {
    const other = await createItem(lib, { type: "article", title, body: "An unrelated book." });
    addHighlight(other, { exact: other.body, intent: "question" });
  }
  if (listing !== "cold") sourceCatalog(lib);
  await renameItem(lib, item.meta.id, "A new title");
  if (listing === "after") sourceCatalog(lib);
  const probe = readProbe(lib, `
    const { itemCommands } = await import(core + "../../cli/src/cmd-items.ts");
    active = true;
    const result = (await itemCommands.ls.run([], { ids: "${item.meta.id}" })).data;
  `);
  expect(probe.result).toMatchObject([{ id: item.meta.id, title: "A new title" }]);
  expect(probe.reads.filter(path => path.includes("/items/"))).toEqual([item.docPath]);
  expect(probe.checks.filter(path => path.endsWith("/doc.md") && path !== item.docPath)).toEqual([]);
});

// F-new-source-long-share, F-new-source-retitled-question
for (const shared of [true, false]) for (const listed of [false, true]) {
  test(`a ${shared ? "long shared filename" : "retitled article"} keeps a question editable during another download (${listed ? "listed" : "cold"})`, async () => {
    const lib = await tempLibrary();
    const capture = async () => {
      const input = join(lib.root, "A long reading assignment ".repeat(4) + "additional notes.md");
      writeFileSync(input, "# Learning\n\nRecall improves memory.\n");
      const file = queueFile(lib, input);
      expect((await importOnPhone(lib, job => job())).added).toMatchObject([{ id: file.id }]);
      return findItem(lib, file.id);
    };
    const item = shared ? await capture() : await createItem(lib, { type: "article", title: "Learn", body: "Recall improves memory." });
    const id = item.meta.id;
    const mark = addHighlight(item, { exact: "Recall improves memory.", intent: "question" });
    if (listed) sourceCatalog(lib);
    if (!shared) await renameItem(lib, id, "Learning");
    if (listed) sourceCatalog(lib);
    const other = join(dirname(item.dir), "Other");
    mkdirSync(other);
    writeFileSync(join(other, ".doc.md.icloud"), "");
    const current = findAnnotation(lib, mark.id);
    reviseAnnotation(current.item, current.annotation, { note: "What else helps?" });
    for (let run = 0; run < 2; run++) {
      expect(findAnnotation(lib, mark.id).annotation.note).toBe("What else helps?");
      expect(listedItem(lib, id).dir).toBe(item.dir);
      expect(findItemDir(lib, id)).toBe(item.dir);
      expect(findItem(lib, id).dir).toBe(item.dir);
      expect(itemsForChange(lib, new Set([id]))[0]?.dir).toBe(item.dir);
      expect(sourceCatalog(lib).filter(row => !row.unavailable)).toMatchObject([{ dir: item.dir, questions: [{ id: mark.id }] }]);
    }
  });
}

// F-new-source-retitled-marks, F-new-source-retitled-second-log
for (const intent of ["keep", "card", "question", "apply"] as const) for (const second of intent === "question" || intent === "apply" ? [true, false] : [false]) {
  test(`listing a retitled source keeps its local highlights usable during another download (${intent}, ${second ? "second device" : "one device"})`, async () => {
    const lib = await tempLibrary();
    const item = await createItem(lib, { type: "article", title: "Learn", body: "Spacing matters. Retrieval helps." });
    const first = join(item.dir, "annotations 2.jsonl"); // sorts before every device name
    if (second) {
      addHighlight(item, { exact: "Spacing matters.", intent: "keep" });
      renameSync(join(item.dir, readdirSync(item.dir).find(name => name.endsWith(".jsonl"))!), first);
    }
    const mark = addHighlight(item, { exact: "Retrieval helps.", intent });
    const id = item.meta.id;
    await renameItem(lib, id, "Learning");
    const other = join(dirname(item.dir), "Other");
    mkdirSync(other);
    writeFileSync(join(other, ".doc.md.icloud"), "");
    const current = () => {
      expect(listedItem(lib, id).dir).toBe(item.dir);
      expect(findItemDir(lib, id)).toBe(item.dir);
      expect(findItem(lib, id).dir).toBe(item.dir);
      expect(itemsForChange(lib, new Set([id]))[0]?.dir).toBe(item.dir);
      return findAnnotation(lib, mark.id);
    };
    expect(current().annotation.rev).toBe(1);
    expect(sourceCatalog(lib).filter(row => !row.unavailable)).toMatchObject([{ dir: item.dir }]);
    if (second) renameSync(first, join(lib.root, "moved-log"));
    const local = current();
    reviseAnnotation(local.item, local.annotation, { note: "Try it tomorrow." });
    expect(current().annotation.rev).toBe(2);
    expect(sourceCatalog(lib).filter(row => !row.unavailable)).toMatchObject([{ dir: item.dir }]);
    expect(current().annotation.rev).toBe(2);
  });
}

// F-new-source-preview-reads
for (const listed of [false, true]) test(`opening a Feed preview checks no other ordinary source (${listed ? "listed" : "cold"})`, async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "article", title: "Preview", body: "A thought.", preview: true });
  const other = await createItem(lib, { type: "article", title: "Other", body: "Another thought." });
  addHighlight(other, { exact: other.body, intent: "question" });
  if (listed) sourceCatalog(lib);
  const probe = readProbe(lib, `
    const { itemCommands } = await import(core + "../../cli/src/cmd-items.ts");
    active = true;
    const result = (await itemCommands.show.run(["${item.meta.id}"], {})).data;
  `);
  expect(probe.result).toMatchObject({ dir: item.dir, body: item.body });
  expect(probe.reads.filter(path => path.includes("/items/"))).toEqual([item.docPath]);
  expect(probe.checks.filter(path => path === other.docPath)).toEqual([]);
});

// F-new-source-selected-history
test("an empty second copy cannot prove the selected source’s history is complete", async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "article", title: "Learn", body: "A thought." });
  cpSync(item.dir, item.dir + " copy", { recursive: true });
  writeFileSync(join(item.dir, ".annotations.iphone.jsonl.icloud"), "");
  const reason = /Download.*learn-.*Finder/;
  expect(() => findItem(lib, item.meta.id)).toThrow(reason);
  expect(() => itemsForChange(lib, new Set([item.meta.id]))).toThrow(reason);
  expect(() => listedItem(lib, item.meta.id)).toThrow(reason);
});

// F-new-source-offline-copy-history, F-new-source-reader-pending-history
for (const listed of [false, true]) test(`a pending device history in a copy cannot be treated as empty (${listed ? "listed" : "cold"})`, async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "article", title: "Learn", body: "Recall improves memory." });
  const mark = addHighlight(item, { exact: item.body, intent: "question" });
  const copy = item.dir + " copy";
  cpSync(item.dir, copy, { recursive: true });
  if (listed) sourceCatalog(lib);
  const waiting = join(copy, ".annotations.other.jsonl.icloud");
  writeFileSync(waiting, JSON.stringify({ ...mark, rev: 2, note: "Another device" }) + "\n");
  const reason = /Download.*copy.*Finder/;
  expect(() => listedItem(lib, item.meta.id)).toThrow(reason);
  expect(() => findAnnotation(lib, mark.id)).toThrow(reason);
  expect(() => itemsForChange(lib, new Set([item.meta.id]))).toThrow(reason);
  expect(sourceCatalog(lib).filter(row => !row.unavailable)).toEqual([]);
  renameSync(join(copy, "doc.md"), join(copy, ".doc.md.icloud"));
  expect(() => findAnnotation(lib, mark.id)).toThrow(reason);
  expect(() => itemsForChange(lib, new Set([item.meta.id]))).toThrow(reason);
  renameSync(join(copy, ".doc.md.icloud"), join(copy, "doc.md"));
  renameSync(waiting, join(copy, "annotations.other.jsonl"));
  expect(() => findAnnotation(lib, mark.id)).toThrow(/copy.*Finder/);
  rmSync(copy, { recursive: true });
  expect(findAnnotation(lib, mark.id).annotation.rev).toBe(1);
});
