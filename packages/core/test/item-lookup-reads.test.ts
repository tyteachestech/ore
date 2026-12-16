import { expect, test } from "bun:test";
import { cpSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { addHighlight, findAnnotation, reviseAnnotation } from "../src/annotations.ts";
import { listedItem, sourceCatalog } from "../src/catalog.ts";
import { ulid } from "../src/ids.ts";
import { createItem, findItem, findItemDir, itemsForChange, listItems, readItemDir, renameItem } from "../src/items.ts";
import { setNotes } from "../src/notes.ts";
import { fileItemSkills } from "../src/skills.ts";
import { tempLibrary } from "./helpers.ts";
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

test("a damaged original cannot be replaced by the same folder name in another year on a cold start", async () => {
  const lib = await tempLibrary();
  const a = await createItem(lib, { type: "article", title: "One", body: "One thought." });
  const year = dirname(a.dir);
  cpSync(a.dir, join(dirname(year), String(Number(basename(year)) + 1), basename(a.dir)), { recursive: true });
  writeFileSync(a.docPath, "---\ntitle: [\n---\n");
  expect(() => findItem(lib, a.meta.id, { readOnly: true })).toThrow(/doc.md/);
  expect(sourceCatalog(lib).filter(row => !row.unavailable)).toEqual([]);
});

for (const state of ["listed", "both listed", "cold"]) for (const problem of ["damage", "document"]) {
  test(`a copied question cannot take an edit while its newer log sits under a different ID (${state}, ${problem})`, async () => {
    const lib = await tempLibrary();
    const a = await createItem(lib, { type: "article", title: "Learn", body: "A thought." });
    const mark = addHighlight(a, { exact: a.body, intent: "question" });
    const id = a.meta.id, year = dirname(a.dir);
    const original = join(year, "zzz-" + ulid()), copy = join(year, "Earlier");
    renameSync(a.dir, original);
    if (state === "listed") expect(sourceCatalog(lib).map(row => row.dir)).toEqual([original]);
    cpSync(original, copy, { recursive: true });
    if (state === "both listed") expect(sourceCatalog(lib).map(row => row.dir)).toEqual([copy]);
    reviseAnnotation(readItemDir(original), mark, { note: "Newer question" });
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
    reviseAnnotation(readItemDir(copy), mark, { note: "Separate revision" });
    expect(() => findAnnotation(lib, mark.id)).toThrow(/copy.*Finder/);
    rmSync(copy, { recursive: true });
    expect(findAnnotation(lib, mark.id)).toMatchObject({ item: { dir: original }, annotation: { rev: 2 } });
  });
}

for (const [state, copyName, problem, unmarked] of [
  ["numbered", "Chapter", "document"],
  ["numbered", "Chapter", "damage"],
  ["numbered after", "Chapter", "document", true],
  ["numbered listed", "Chapter", "document"],
  ["cold", "capture in another year", "document", true],
  ["copy listed", "zzz-id", "document", true],
  ["copy listed", "capture in another year", "document", true],
  ["notes", "zzz-id", "damage", true],
  ["notes", "capture in another year", "damage", true],
  ["notes", "zzz-id", "document", true],
  ["notes", "aaa-id", "document", true],
  ["cold", "My book copy", "damage", true],
  ["cold", "My book copy 2", "damage", true],
  ["cold", "My book 2", "damage", true],
  ["copy listed", "My book copy", "document"],
  ["copy listed", "Earlier", "damage"],
  ["cold", "Yesterday", "folder"],
  ["cold", "Earlier", "folder"],
  ["cold", "zzz-id", "damage"],
  ["cold", "aaa-id", "document"],
  ["cold", "zzz-id", "folder"],
  ["cold", "capture", "folder"],
  ["standard", "aaa-id", "document"],
  ["standard", "aaa-id", "damage"],
  ["original listed", "capture in another year", "document"],
  ["original listed", "capture in another year", "folder"],
] as const) test(`a copy cannot replace an unresolved original (${state}, ${copyName}, ${problem})`, async () => {
  const lib = await tempLibrary();
  const a = await createItem(lib, { type: "article", title: "Learn", body: "A thought." });
  if (!unmarked) addHighlight(a, { exact: a.body, intent: "question" });
  const id = a.meta.id, year = dirname(a.dir);
  const receipt = state === "notes" ? await fileItemSkills(lib, id, { filed: ["teaching"] }) : undefined;
  const original = state === "standard" ? a.dir : join(year, state.startsWith("numbered") ? "Chapter 7" : "My book");
  const copy = copyName === "capture in another year"
    ? join(dirname(year), String(Number(basename(year)) + 1), basename(a.dir))
    : copyName === "capture" ? a.dir : join(year, copyName.replace("-id", "-" + id));
  if (state === "copy listed") mkdirSync(dirname(copy), { recursive: true });
  if (state !== "standard") renameSync(a.dir, state === "copy listed" ? copy : original);
  if (state.endsWith("listed")) expect(sourceCatalog(lib).map(row => row.dir)).toEqual([state === "copy listed" ? copy : original]);
  if (state === "copy listed") cpSync(copy, original, { recursive: true });
  else cpSync(original, copy, { recursive: true });
  if (state.startsWith("numbered")) addHighlight(readItemDir(original), { exact: "thought", intent: "question" });
  const mark = addHighlight(readItemDir(copy), { exact: "thought", intent: "keep" });
  if (receipt) writeFileSync(join(original, "notes.md"), "The current notes.");
  const doc = join(original, "doc.md");
  if (problem === "damage") writeFileSync(doc, "---\ntitle: [\n---\n");
  else if (problem === "folder") renameSync(original, join(year, ".My book.icloud"));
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

for (const scope of ["document", "folder", "cold folder", "hidden", "cold hidden", "retitled hidden", "shared link hidden", "shared file hidden"]) test(`an unrelated download leaves the article, its question and filing receipt usable (${scope})`, async () => {
  const lib = await tempLibrary();
  const file = scope.startsWith("shared file") ? "Reading material.md" : undefined;
  const url = scope.startsWith("shared link") ? "https://example.test/lesson" : undefined;
  const capture = file || url ? { id: ulid(), added: new Date().toISOString(), file, url: file ?? url! } : undefined;
  const a = await createItem(lib, { type: "article", title: "Learning", body: "A thought.", url, capture,
    source: file ? { ext: "md", data: "A thought." } : undefined });
  const mark = addHighlight(a, { exact: a.body, intent: "question" });
  const id = a.meta.id;
  const { filed } = await fileItemSkills(lib, id, { filed: ["teaching"] });
  if (scope.endsWith("hidden")) {
    if (scope === "hidden" || scope === "retitled hidden") sourceCatalog(lib);
    if (scope === "retitled hidden") await renameItem(lib, id, "The new title");
    const dir = join(dirname(a.dir), "Hidden");
    mkdirSync(dir);
    writeFileSync(join(dir, ".doc.md.icloud"), "");
  } else {
    const b = await createItem(lib, { type: "article", title: "Other", body: "Another thought." });
    const copy = b.dir + " copy";
    cpSync(b.dir, copy, { recursive: true });
    if (scope !== "cold folder") expect(sourceCatalog(lib)).toHaveLength(2);
    const path = scope.endsWith("folder") ? copy : join(copy, "doc.md");
    renameSync(path, join(dirname(path), "." + basename(path) + ".icloud"));
  }
  for (let run = 0; run < 2; run++) {
    expect(listedItem(lib, id).dir).toBe(a.dir);
    expect(itemsForChange(lib, new Set([id]))[0]?.dir).toBe(a.dir);
    expect(findAnnotation(lib, mark.id).item.dir).toBe(a.dir);
    const rows = sourceCatalog(lib).filter(row => !row.unavailable && row.meta.id === id);
    expect(rows).toMatchObject([{ dir: a.dir, questions: [{ id: mark.id }] }]);
  }
  const undo = await fileItemSkills(lib, id, { filed, undo: true });
  expect(undo.meta.skills).toEqual([]);
});

for (const target of ["capture", "listed", "log", "folder", "listed with copy", "log with copy"]) test(`Reader names the requested download when two sources are unavailable (${target})`, async () => {
  const lib = await tempLibrary();
  const a = await createItem(lib, { type: "article", title: "Learn", body: "A thought." });
  const year = dirname(a.dir);
  const original = target === "capture" ? a.dir : join(year, "My book");
  if (target.startsWith("log")) addHighlight(a, { exact: a.body, intent: "question" });
  if (original !== a.dir) renameSync(a.dir, original);
  if (target.startsWith("listed") || target === "folder") sourceCatalog(lib);
  if (target.endsWith("copy")) cpSync(original, join(year, "Earlier"), { recursive: true });
  mkdirSync(join(year, ".Another article.icloud"));
  const path = target === "folder" ? original : join(original, "doc.md");
  renameSync(path, join(dirname(path), "." + basename(path) + ".icloud"));
  const id = a.meta.id;
  for (let run = 0; run < 2; run++) {
    for (const lookup of [() => listedItem(lib, id), () => findItemDir(lib, id), () => findItem(lib, id), () => itemsForChange(lib, new Set([id]))])
      expect(lookup).toThrow(`Download “${basename(original)}” in Finder`);
    sourceCatalog(lib);
  }
});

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
  ? `a local article stays readable before its first listing when a Finder copy fails (${scope})`
  : `a previously listed local article stays readable while its duplicate downloads (${scope}, ${variant}, ${name})`, async () => {
  const lib = await tempLibrary();
  const url = "https://example.test/read";
  const capture = variant === "shared" ? { id: ulid(), added: new Date().toISOString(), url } : undefined;
  const item = await createItem(lib, { type: "article", title: "One", body: "One thought.", url, capture });
  const id = item.meta.id;
  if (variant === "retitled") await renameItem(lib, id, "My new article title");
  // As in the source list, a renamed folder loses to a matching ID even when it sorts first.
  const copy = name.endsWith("Finder") ? item.dir + " copy" : join(dirname(item.dir), name === "earlier" ? "Earlier" : "zzz-" + id);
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
