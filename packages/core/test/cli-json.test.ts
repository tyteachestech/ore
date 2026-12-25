import { expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { cachedCatalog, sourceCatalog } from "../src/catalog.ts";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { addHighlight, findAnnotation, reviseAnnotation } from "../src/annotations.ts";
import { findCard, listCards, writeNewCard } from "../src/cards.ts";
import { appendJsonl } from "../src/fsutil.ts";
import { catchUpDue } from "../src/catchup.ts";
import { createItem, findItem, readItemDir, updateItemMeta } from "../src/items.ts";
import { copiedQuestion, offloadQuestion } from "./helpers/copied-question.ts";
import { paths, type Library } from "../src/library.ts";
import { findVariant, type Variant } from "../src/remix.ts";
import { fileItemSkills, loadSkills } from "../src/skills.ts";
import { readReviews } from "../src/reviews.ts";
import { recordReview } from "../src/study.ts";
import { tempLibrary } from "./helpers.ts";

async function ore(lib: Library, args: string[], options: { background?: boolean } = {}) {
  // Exercise the real launch checks with no access to AI tools or login settings.
  const env = options.background ? { PATH: lib.root, HOME: lib.root, ORE_NO_ENRICH: "" } : { ...process.env, ORE_NO_ENRICH: "1" };
  const child = Bun.spawn([process.execPath, join(import.meta.dir, "../../cli/src/ore.ts"), ...args, "--json"], {
    env: { ...env, ORE_LIBRARY: lib.root, ORE_AI: "", ORE_AI_MODEL: "" },
    stdin: "ignore", stdout: "pipe", stderr: "pipe",
  });
  const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  return { code, data: JSON.parse(stdout), stderr };
}

// Compare saved library bytes, not the disposable index or automatic history snapshots.
function saved(lib: Library): Record<string, string> {
  const files: Record<string, string> = {};
  function walk(dir: string, prefix = "") {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (!prefix && [".git", ".ore", ".index"].includes(entry.name)) continue;
      const rel = join(prefix, entry.name), path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path, rel);
      else files[rel] = readFileSync(path).toString("base64");
    }
  }
  walk(lib.root);
  return files;
}

test("Finish refuses a replaced question, answer or set of marks before writing or grading", async () => {
  const lib = await tempLibrary();
  const { meta: { id }, docPath } = await createItem(lib, { type: "markdown", title: "Learning", body: "Recall improves memory." });
  const q = "What helps?", after = "Practice.";
  const points = ["Recall", "Spacing"];
  const check = { covered: [true, false], ai: { vendor: "claude", model: "fake", prompt_version: "check@1" } };
  await updateItemMeta(lib, id, (m) => ({ ...m, prequestions: [{ q, after, points: points.map(text => ({ text, evidence: [] })), check }] }));
  const guard = (...shown: unknown[]) => "--if-attempt=" + JSON.stringify(shown);
  const before = readFileSync(docPath, "utf8");
  for (const args of [
    ["prequestion", id, "1", "--after=Draft", guard("Rewritten?", after)],
    ["prequestion", id, "1", "--after=no idea", guard(q, null), guard(q, "Earlier answer.")],
    ["check", id, "1", guard(q, "Earlier answer.", points)],
    ["check", id, "1", "--covered=0,1", guard("Rewritten?", after, points)],
    ["check", id, "1", "--covered=0,1", guard(q, after, [...points].reverse())],
  ]) {
    const result = await ore(lib, args, { background: true });
    expect(result.code).toBe(1);
    expect(result.data.error).toMatch(/changed/);
    expect(result.data.error).not.toMatch(/Practice|Draft|Earlier answer/);
  }
  expect(readFileSync(docPath, "utf8")).toBe(before);
  const marked = await ore(lib, ["check", id, "1", "--covered=0,1", guard(q, after, points)]);
  expect(marked.data.check).toMatchObject({ covered: [false, true], edited: true });
  const corrected = await ore(lib, ["prequestion", id, "1", "--after=Corrected", "--confidence=2", guard(q, null), guard(q, after)]);
  expect(corrected.data.after).toBe("Corrected");
  expect(corrected.data.check).toBeUndefined();
  const late = await ore(lib, ["prequestion", id, "1", "--after=Corrected", "--confidence=3", guard(q, "Corrected")]);
  expect(late.code).toBe(1);
  expect(findItem(lib, id).meta.prequestions![0]!.confidence).toBe(2);
  const cleared = await ore(lib, ["prequestion", id, "1", "--after=Corrected", guard(q, "Corrected", 2)]);
  expect(cleared.code).toBe(0);
  expect(cleared.data.confidence).toBeUndefined();
});

test("try validates the expected plan lines and never echoes them on failure", async () => {
  const lib = await tempLibrary();
  const { id } = (await ore(lib, ["try", "--skill=learning", "--plan=Private words"])).data;
  const guard = (was: string) => "--if-fields=" + was;
  const first = await ore(lib, ["try", id, "--plan=Updated", guard('{"plan":"Private words"}')]);
  expect(first.data).toMatchObject({ note: "Updated" });
  const before = saved(lib);
  for (const was of ['{"plan":"Private words"}', 'Private words', 'null', '[]', '{}', '{"plan":1}', '{"when":""}', '{"plan":"Updated","other":""}']) {
    const result = await ore(lib, ["try", id, "--plan=Draft", guard(was)]);
    expect(result.code).toBe(1);
    expect(result.data.error).toMatch(/plan changed|--if-fields/);
    expect(result.data.error).not.toMatch(/Private words|Updated|Draft/);
  }
  for (const args of [["--skill=learning", "--plan=Draft"], [id, "--pick"], [id, "--plan=Draft", "--when=Noon"]])
    expect((await ore(lib, ["try", ...args, guard('{"plan":"Updated"}')])).code).toBe(1);
  expect(saved(lib)).toEqual(before);
});

test("annotate validates every flag before moving a passage (JSON-04)", async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "markdown", title: "Learning", body: "Recall improves memory.\n\nSpacing practice helps retention." });
  const a = addHighlight(item, { exact: "Recall improves memory.", intent: "card" });
  for (const flag of ["--status", "--intent"]) {
    const before = saved(lib);
    const result = await ore(lib, ["annotate", a.id, "--exact", "Spacing practice helps retention.", flag, "invalid"]);
    expect(result.code).toBe(1);
    expect(result.data.error).toContain(flag);
    expect(saved(lib)).toEqual(before);
  }
  const stale = await ore(lib, ["annotate", a.id, "--exact", "Spacing practice helps retention.", "--field=question", "--status", "done"]);
  expect(stale.code).toBe(1);
  expect(findAnnotation(lib, a.id).annotation.exact).toBe(a.exact);
  const result = await ore(lib, ["annotate", a.id, "--exact", "Spacing practice helps retention.", "--status", "done", "--note", "Keep practicing"]);
  expect(result.code).toBe(0);
  expect(findAnnotation(lib, a.id).annotation).toMatchObject({ exact: "Spacing practice helps retention.", status: "done", note: "Keep practicing" });
});

test("annotate --note-was: a note changed since the writer read it is kept above the new one, never written over (real-use round 9)", async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "markdown", title: "Learning", body: "Recall improves memory." });
  const a = addHighlight(item, { exact: "Recall improves memory.", intent: "card", note: "First thought." });
  const note = () => findAnnotation(lib, a.id).annotation.note;
  // Unchanged since he read it: his note replaces it.
  let r = await ore(lib, ["annotate", a.id, "--note", "Second thought.", "--note-was", "First thought."]);
  expect(r.data.merged).toBeUndefined();
  expect(note()).toBe("Second thought.");
  // Changed in another window meanwhile: both are kept, and the answer says so.
  r = await ore(lib, ["annotate", a.id, "--note", "My half thought", "--note-was", "First thought."]);
  expect(r.data).toMatchObject({ merged: true, note: "Second thought.\n\nMy half thought" });
  expect(note()).toBe("Second thought.\n\nMy half thought");
  // The same words from both, or his box emptied over a newer note: the newer note stands.
  r = await ore(lib, ["annotate", a.id, "--note", "", "--note-was", "First thought."]);
  expect(note()).toBe("Second thought.\n\nMy half thought");
  expect(r.data.merged).toBe(true);
});

// F2087
test("a highlight edit keeps a newer device note with a JSON-escaped ID", async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "article", title: "Learning", body: "Recall improves memory." });
  const a = addHighlight(item, { exact: item.body, intent: "keep", note: "Original" });
  // The source and highlight can share the same time prefix. Escape both in this device's file.
  const phone = JSON.stringify({ ...a, rev: 2, note: "From the phone" }).replaceAll(a.id.slice(0, 8),
    prefix => prefix.slice(0, 3) + "\\u00" + prefix.charCodeAt(3).toString(16) + prefix.slice(4));
  writeFileSync(join(item.dir, "annotations.other-device.jsonl"), phone + "\n");
  const edit = await ore(lib, ["annotate", a.id, "--note", "From the Mac", "--note-was", "Original"]);
  expect(edit.data).toMatchObject({ rev: 3, merged: true, note: "From the phone\n\nFrom the Mac" });
  expect(findAnnotation(lib, a.id).annotation).toMatchObject({ rev: 3, note: "From the phone\n\nFrom the Mac" });
});

// F1970
for (const scope of ["file", "folder", "year"]) test(`a highlight edit waits for its original beside a Finder copy (${scope})`, async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { title: "Learning", type: "article", body: "Explain it." });
  const highlight = addHighlight(item, { exact: item.body, intent: "keep" });
  const nextYear = String(Number(basename(dirname(item.dir))) + 1);
  const copy = join(paths.items(lib), nextYear, basename(item.dir) + " copy");
  cpSync(item.dir, copy, { recursive: true });
  const path = scope === "file" ? item.docPath : scope === "folder" ? item.dir : dirname(item.dir);
  const placeholder = join(dirname(path), "." + basename(path) + ".icloud");
  renameSync(path, placeholder);
  const before = saved(lib);
  const edit = () => ore(lib, ["annotate", highlight.id, "--note", "Keep my note."]);
  const result = await edit();
  expect(result.code).toBe(1);
  expect(result.data.error).toContain("iCloud");
  expect(saved(lib)).toEqual(before);
  renameSync(placeholder, path);
  rmSync(copy, { recursive: true });
  expect((await edit()).code).toBe(0);
  expect(findAnnotation(lib, highlight.id).annotation.note).toBe("Keep my note.");
});

test("a highlight edit names a damaged document and how to repair it (F1972)", async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { title: "Learning", type: "article", body: "Explain it." });
  const mark = addHighlight(item, { exact: item.body, intent: "keep" });
  writeFileSync(item.docPath, "---\ntitle: [\n---\n");
  const before = saved(lib);
  const result = await ore(lib, ["annotate", mark.id, "--note", "Keep my note."]);
  expect(result.code).toBe(1);
  expect(result.data.error).toContain(basename(item.dir) + "/doc.md");
  expect(result.data.error).toContain("Fix the lines between the --- lines");
  expect(saved(lib)).toEqual(before);
});

// F1959
test("a highlight edit uses the source in its own folder, even after a misleading rename (F1953)", async () => {
  const lib = await tempLibrary();
  const one = await createItem(lib, { title: "Learning", type: "article", body: "Explain the idea." });
  const two = await createItem(lib, { title: "Teaching", type: "article", body: "Explain the idea." });
  const highlight = addHighlight(two, { exact: two.body, intent: "keep" });
  const dir = join(dirname(one.dir), "aaa-" + one.meta.id);
  renameSync(two.dir, dir);
  const edited = await ore(lib, ["annotate", highlight.id, "--note", "Use an example."]);
  expect(edited.code).toBe(0);
  expect(findAnnotation(lib, highlight.id)).toMatchObject({ item: { dir }, annotation: { note: "Use an example.", rev: 2 } });

  // If a copy or a hand edit replaces the document under this log, neither source may change.
  writeFileSync(join(dir, "doc.md"), readFileSync(one.docPath));
  const before = saved(lib);
  const wrong = await ore(lib, ["annotate", highlight.id, "--note", "Wrong source"]);
  expect(wrong.code).toBe(1);
  expect(wrong.data.error).toContain("different source");
  // Selecting the identical passage can revise an existing mark without a lookup by highlight ID.
  const repeated = await ore(lib, ["highlight", one.meta.id, "--exact", one.body, "--intent", "question"]);
  expect(repeated.code).toBe(1);
  expect(repeated.data.error).toContain("different source");
  expect(saved(lib)).toEqual(before);
});

for (const present of [true, false]) test(`Import Undo checks the document ID before changing a matching folder (${present ? "two folders" : "one folder"}, F1930)`, async () => {
  const lib = await tempLibrary();
  const target = await createItem(lib, { title: "Learning", type: "article", body: "Space your practice.", skills: ["learning", "teaching"] });
  const other = await createItem(lib, { title: "Teaching", type: "article", body: "Explain the method.", skills: ["teaching"] });
  const dir = join(dirname(target.dir), "aaa-" + target.meta.id);
  renameSync(other.dir, dir);
  if (!present) rmSync(target.dir, { recursive: true });
  const before = readFileSync(join(dir, "doc.md"), "utf8");
  const filing = { filed: ["teaching"] };
  // A command looks up the ID before locking. The import path can also
  // supply the ID directly to the operation that runs under the lock.
  const result = await ore(lib, ["edit", target.meta.id, "--filing", JSON.stringify(filing), "--undo"]);
  const replay = await fileItemSkills(lib, target.meta.id, { ...filing, undo: true }).then(() => true, () => false);
  expect(readFileSync(join(dir, "doc.md"), "utf8")).toBe(before);
  expect(result.code).toBe(present ? 0 : 1);
  expect(replay).toBe(present);
  if (present) expect(findItem(lib, target.meta.id).meta.skills).toEqual(["learning"]);
});

test("Reader never substitutes a stale copy for a listed source whose frontmatter broke (F1956)", async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { title: "Learning", type: "article", body: "Original." });
  const copy = join(dirname(item.dir), "zzz-" + item.meta.id);
  mkdirSync(copy);
  const original = readFileSync(item.docPath, "utf8");
  writeFileSync(join(copy, "doc.md"), original.replace("Original.", "Outdated."));
  const list = async () => (await ore(lib, ["ls", "--all"])).data.items;
  expect(await list()).toMatchObject([{ id: item.meta.id, dir: item.dir }]);
  writeFileSync(item.docPath, "---\ntitle: [\n---\n");
  expect(await list()).toMatchObject([{ dir: item.dir, unavailable: expect.any(String) }]);
  const lookup = async () => Promise.all([ore(lib, ["show", item.meta.id, "--annotations"]), ore(lib, ["ls", "--ids", item.meta.id])]);
  const failed = await lookup();
  expect(failed.map(r => r.code)).toEqual([1, 1]);
  for (const r of failed) expect(r.data.error).toContain(basename(item.dir));
  writeFileSync(item.docPath, original);
  const [shown, listed] = await lookup();
  expect(shown.data).toMatchObject({ dir: item.dir, body: item.body });
  expect(listed.data).toMatchObject([{ dir: item.dir }]);
});

// F1996
for (const state of ["missing", "invalid", "busy"]) test(`a broken original stays unavailable during simultaneous reads with a ${state} index`, async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { title: "Learning", type: "article", body: "Original." });
  const id = item.meta.id, copy = join(dirname(item.dir), "zzz-" + id);
  cpSync(item.dir, copy, { recursive: true });
  expect(sourceCatalog(lib).map(row => row.dir)).toEqual([item.dir]);
  writeFileSync(item.docPath, "---\ntitle: [\n---\n");
  const index = paths.index(lib);
  const lock = state === "busy" ? new Database(index) : undefined;
  if (state === "missing") rmSync(index);
  if (state === "invalid") writeFileSync(index, "not an index");
  try {
    // Exclude readers as well as writers. Each command must fall back to the files.
    lock?.exec("pragma journal_mode = delete; begin exclusive");
    const results = await Promise.all([ore(lib, ["show", id]), ore(lib, ["ls", "--ids", id]), ore(lib, ["ls", "--all"])]);
    expect(results.map(result => result.code)).toEqual([1, 1, 0]);
    expect(results[2]!.data.items.filter((row: { unavailable?: string }) => !row.unavailable)).toEqual([]);
    for (const result of results.slice(0, 2)) expect(result.data.error).toContain(basename(item.dir));
    expect(() => findItem(lib, id)).toThrow(/doc.md/);
  } finally { lock?.close(); }
});

for (const warm of [true, false]) for (const scope of ["year", "document", "folder", "frontmatter"]) {
  // F1973, F1974, F1975
  // F1976, F1977, F1978
  // F1979
  test(`Reader, highlight edits and import Undo wait for the same original (${scope}, ${warm ? "listed" : "cold"})`, async () => {
    const lib = await tempLibrary();
    const item = await createItem(lib, { title: "Learning", type: "article", body: "Original.", skills: ["learning", "teaching"] });
    const mark = addHighlight(item, { exact: item.body, intent: "keep" });
    const id = item.meta.id, year = dirname(item.dir);
    const dir = scope === "year" ? item.dir : join(year, "My book");
    if (dir !== item.dir) renameSync(item.dir, dir);
    const copy = scope === "year" ? join(paths.items(lib), String(Number(basename(year)) + 1), basename(dir))
      : warm ? join(year, "Yesterday") : dir + " copy";
    cpSync(dir, copy, { recursive: true });
    const doc = join(dir, "doc.md"), original = readFileSync(doc, "utf8");
    writeFileSync(join(copy, "doc.md"), original.replace("Original.", "Outdated."));
    const list = async () => (await ore(lib, ["ls", "--all"])).data.items;
    if (warm) expect(await list()).toMatchObject([{ id, dir }]);
    const path = scope === "year" ? year : scope === "folder" ? dir : doc;
    const placeholder = join(dirname(path), "." + basename(path) + ".icloud");
    if (scope === "frontmatter") writeFileSync(doc, "---\ntitle: [\n---\n");
    else renameSync(path, placeholder);
    if (warm) expect(await list()).toMatchObject([{ dir, unavailable: expect.any(String) }]);
    const before = saved(lib);
    const show = () => ore(lib, ["show", id, "--annotations"]);
    const undo = () => ore(lib, ["edit", id, "--filing", JSON.stringify({ filed: ["teaching"] }), "--undo"]);
    const edit = () => ore(lib, ["annotate", mark.id, "--note", "Keep this."]);
    const results = [await show(), await ore(lib, ["ls", "--ids", id]), await undo(), await edit()];
    expect(results.map(r => r.code)).toEqual([1, 1, 1, 1]);
    expect(results[0]!.data.error).toMatch(scope === "frontmatter" ? /My book\/doc.md/ : /iCloud.*Finder/);
    expect(saved(lib)).toEqual(before);
    if (scope === "frontmatter") writeFileSync(doc, original);
    else renameSync(placeholder, path);
    expect((await show()).data).toMatchObject({ dir, body: item.body, skills: ["learning", "teaching"] });
    rmSync(copy, { recursive: true });
    expect((await undo()).code).toBe(0);
    expect((await edit()).code).toBe(0);
    expect(findAnnotation(lib, mark.id)).toMatchObject({ item: { dir, meta: { skills: ["learning"] } }, annotation: { rev: 2, note: "Keep this." } });
  });
}

for (const name of ["aaa", "zzz"]) test(`Reader opens the listed article beside a damaged duplicate (${name}, F1931)`, async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { title: "Learning", type: "article", body: "Space your practice." });
  const copy = join(dirname(item.dir), name + "-" + item.meta.id);
  mkdirSync(copy);
  writeFileSync(join(copy, "doc.md"), name === "aaa" ? "---\ntitle: [\n---\n" : "Incomplete");
  const listed = await ore(lib, ["ls", "--all"]);
  expect(listed.data.items).toMatchObject([{ id: item.meta.id, dir: item.dir }]);
  const shown = await ore(lib, ["show", item.meta.id, "--annotations"]);
  expect(shown.data).toMatchObject({ id: item.meta.id, dir: item.dir, body: item.body });
  const selected = await ore(lib, ["ls", "--ids", item.meta.id]);
  expect(selected.data).toMatchObject([{ id: item.meta.id, dir: item.dir }]);
});

for (const scope of ["file", "folder"]) test(`Reader uses a local original before an unavailable copy and never the reverse (${scope}, F1932)`, async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { title: "Learning", type: "article", body: "Space your practice." });
  const copy = join(dirname(item.dir), "zzz-" + item.meta.id);
  mkdirSync(copy);
  writeFileSync(join(copy, "doc.md"), readFileSync(item.docPath));
  const target = (dir: string) => scope === "file" ? join(dir, "doc.md") : dir;
  const away = (dir: string) => join(dirname(target(dir)), "." + basename(target(dir)) + ".icloud");
  renameSync(target(copy), away(copy));
  const show = () => ore(lib, ["show", item.meta.id, "--annotations"]);
  expect((await show()).data.dir).toBe(item.dir);
  renameSync(away(copy), target(copy));
  renameSync(target(item.dir), away(item.dir));
  expect((await show()).data.error).toMatch(/iCloud/);
});

test("course set refuses invalid filing before renaming any lesson (JSON-05)", async () => {
  const lib = await tempLibrary();
  for (const part of [1, 2]) {
    const item = await createItem(lib, { type: "markdown", title: `Lesson ${part}`, body: "Recall improves memory.", skills: ["learning"] });
    await updateItemMeta(lib, item.meta.id, (m) => ({ ...m, course: { id: "course-test", title: "Original course", part } }));
  }
  const before = saved(lib);
  const result = await ore(lib, ["course", "set", "course-test", "--title", "Changed", "--skills", "missing"]);
  expect(result.code).toBe(1);
  expect(result.data.error).toContain('unknown skill "missing"');
  expect(saved(lib)).toEqual(before);
  expect((await ore(lib, ["course", "set", "course-test", "--title", "Changed", "--skills", "learning"])).code).toBe(0);
});

async function refusedWhileAway(lib: Library, folder: "cards" | "reviews", args: string[]) {
  const dir = join(lib.root, folder);
  const holder = join(lib.root, `.${folder}.icloud`);
  renameSync(dir, holder);
  const before = saved(lib);
  const result = await ore(lib, args);
  expect(result.code).toBe(1);
  expect(result.data.error).toMatch(/iCloud.*Finder/);
  expect(saved(lib)).toEqual(before);
  renameSync(holder, dir);
}

for (const folder of ["cards", "reviews"] as const) test(`a course edit waits for all lessons before renaming or filing any (${folder}, F1847)`, async () => {
  const lib = await tempLibrary();
  const lessons = [];
  for (const part of [1, 2]) {
    const item = await createItem(lib, { type: "markdown", title: `Lesson ${part}`, body: "Recall improves memory.", skills: ["learning"] });
    lessons.push(item.meta.id);
    await updateItemMeta(lib, item.meta.id, (m) => ({ ...m, course: { id: "course-test", title: "Original course", part } }));
  }
  // Only the last lesson has an exercise. Only its filing needs the review history.
  const card = writeNewCard(lib, { kind: "card", item: lessons[1]!, skills: ["learning"], topics: [], content_type: "fact", question: "What helps?", answer: "Recall", rubric: [] });
  const edit = ["course", "set", "course-test", "--title", "Changed", "--skills", "teaching"];
  await refusedWhileAway(lib, folder, edit);
  expect((await ore(lib, edit)).code).toBe(0);
  for (const id of lessons) expect(findItem(lib, id).meta).toMatchObject({ course: { title: "Changed" }, skills: ["teaching"] });
  expect(findCard(lib, card.meta.id).meta.skills).toEqual(["teaching"]);
});

for (const action of ["file", "rename", "archive"]) test(`a course change waits for an offloaded lesson before editing the others (${action}, F1875)`, async () => {
  const lib = await tempLibrary();
  const lesson = (part: number) => createItem(lib, { type: "markdown", title: "Lesson " + part, body: "Recall helps.",
    course: { id: "course-test", title: "Original", part }, skills: ["learning"] });
  const first = await lesson(1);
  const last = await lesson(2);
  const args = action === "archive" ? ["course", "archive", "course-test"] :
    ["course", "set", "course-test", "--title", "Changed", ...(action === "file" ? ["--skills", "teaching"] : [])];
  const pending = join(last.dir, ".doc.md.icloud");
  renameSync(last.docPath, pending);
  const before = saved(lib);
  const result = await ore(lib, args);
  expect(result.code).toBe(1);
  expect(result.data.error).toMatch(/iCloud.*Finder/);
  expect(saved(lib)).toEqual(before);
  renameSync(pending, last.docPath);
  expect((await ore(lib, args)).code).toBe(0);
  for (const source of [first, last]) {
    const { meta } = findItem(lib, source.meta.id);
    if (action === "archive") expect(meta.archived_at).toBeTruthy();
    else expect(meta).toMatchObject({ course: { title: "Changed" }, skills: [action === "file" ? "teaching" : "learning"] });
  }
});

for (const folder of ["cards", "reviews"] as const) test(`a combined source edit waits for the filing before changing metadata (${folder}, F1846)`, async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "markdown", title: "Learning", body: "Recall helps.", skills: ["learning"] });
  const card = writeNewCard(lib, { kind: "card", item: item.meta.id, skills: ["learning"], topics: [], content_type: "fact", question: "What helps?", answer: "Recall", rubric: [] });
  const edit = ["edit", item.meta.id, "--title", " Changed ", "--author", "Someone", "--priority", "p3", "--skills", "teaching"];
  await refusedWhileAway(lib, folder, edit);
  const result = await ore(lib, edit);
  expect(result.code).toBe(0);
  expect(result.data.cards_before).toEqual({ [card.meta.id]: ["learning"] });
  expect(findItem(lib, item.meta.id).meta).toMatchObject({ title: "Changed", author: "Someone", priority: "P3", skills: ["teaching"] });
  expect(findCard(lib, card.meta.id).meta.skills).toEqual(["teaching"]);
});

async function reviewedExercise(lib: Library) {
  const item = await createItem(lib, { type: "markdown", title: "Learning", body: "Recall helps." });
  const c = writeNewCard(lib, { kind: "prompt", item: item.meta.id, skills: [], topics: [], content_type: "concept",
    question: "Why recall?", answer: "It helps.", rubric: ["Recall"] });
  await recordReview(lib, c.meta.id, { rating: 3, confidence: 2 });
  return c.meta.id;
}

function addVariant(lib: Library, card: string) {
  const v: Variant = { id: "V1", card, rev: 1, type: "new-case", setting: "School", question: "At school?", answer: "Practise.",
    status: "ready", rubric: ["Recall"], maps: [0], created: new Date().toISOString(), ai: { vendor: "claude", model: "fake", prompt_version: "variant@1" } };
  appendJsonl(paths.variants(lib, card), v);
  return v.id;
}

for (const variant of [false, true]) test(`a stale exercise cannot receive a grade or a rating (${variant ? "variant" : "original"}, F-new-review-displayed-question)`, async () => {
  const lib = await tempLibrary();
  const id = await reviewedExercise(lib);
  const which = variant ? ["--variant", addVariant(lib, id)] : [];
  const { shown } = (await ore(lib, ["card", "show", id, ...which])).data;
  const changed = (await ore(lib, ["card", "set", id, ...which, "--point", "Recall before rereading"])).data;
  expect(changed.shown).not.toBe(shown);
  const before = readReviews(lib);
  for (const cmd of ["grade", "review"]) {
    const args = [cmd, id, ...which, "--answer=First try", "--shown=" + shown];
    if (cmd === "review") args.push("--rating=3");
    const result = await ore(lib, args, { background: true });
    expect(result.code).toBe(1);
    expect(result.data.error).toMatch(/exercise changed elsewhere/i);
  }
  expect(readReviews(lib)).toEqual(before);
  const ok = await ore(lib, ["review", id, ...which, "--answer=New answer", "--rating=3", "--shown=" + changed.shown]);
  expect(ok.code).toBe(0);
  expect(readReviews(lib)).toHaveLength(before.length + 1);
  expect(readReviews(lib).at(-1)?.variant).toBe(variant ? "V1" : undefined);
});

for (const variant of [false, true]) test(`an exercise edit waits for its review history before saving (${variant ? "variant" : "original"}, F1848)`, async () => {
  const lib = await tempLibrary();
  const id = await reviewedExercise(lib);
  const v = variant && addVariant(lib, id);
  const edit = ["card", "set", id, "--question", "Changed?", ...(v ? ["--variant", v] : [])];
  await refusedWhileAway(lib, "reviews", edit);
  const result = await ore(lib, edit);
  expect(result.code).toBe(0);
  expect(result.data).toMatchObject({ state: "live", question: "Changed?", history: { reviews: [{ rating: 3 }] } });
  if (v) {
    expect(findVariant(lib, id, v)).toMatchObject({ question: "Changed?", rev: 2 });
    expect(findCard(lib, id).question).toBe("Why recall?");
  } else expect(findCard(lib, id).question).toBe("Changed?");
});

// F2077
for (const original of [true, false]) for (const variant of [true, false]) for (const short of [true, false])
test(`an exercise edit refuses a different ID in its file (${original ? "other file present" : "only this file"}, ${variant ? "variant" : "original"}, ${short ? "short" : "full"})`, async () => {
  const lib = await tempLibrary();
  const id = await reviewedExercise(lib);
  // Same suffix, so even a short reference must verify the complete ID on disk.
  const other = (id[0] === "0" ? "1" : "0") + id.slice(1);
  const path = paths.card(lib, id), text = readFileSync(path, "utf8");
  writeFileSync(path, text.replace(id, other));
  if (original) writeFileSync(paths.card(lib, other), text.replace(id, other));
  if (variant) {
    addVariant(lib, id);
    addVariant(lib, other);
  }
  const ref = short ? (original ? id.slice(0, 15) : id.slice(-15)).toLowerCase() : id;
  const edit = ["card", "set", ref, "--question", "Different?", ...(variant ? ["--variant", "V1"] : [])];
  const before = saved(lib);
  const result = await ore(lib, edit);
  expect(result.code).toBe(1);
  expect(result.data.error).toMatch(/different exercise/);
  expect(saved(lib)).toEqual(before);
  writeFileSync(path, text);
  expect((await ore(lib, edit)).data).toMatchObject({ id, question: "Different?" });
});

for (const action of ["retire", "restore"]) test(`changing exercise state waits for review history before saving (${action}, F1849)`, async () => {
  const lib = await tempLibrary();
  const id = await reviewedExercise(lib);
  if (action === "restore") expect((await ore(lib, ["card", "retire", id])).code).toBe(0);
  const edit = ["card", action, id, ...(action === "restore" ? ["--state", "draft"] : [])];
  await refusedWhileAway(lib, "reviews", edit);
  const result = await ore(lib, edit);
  expect(result.code).toBe(0);
  // A restored draft with an existing rating is live in Review.
  expect(result.data.state).toBe(action === "restore" ? "live" : "retired");
  expect(findCard(lib, id).meta.state).toBe(action === "restore" ? "draft" : "retired");
});

test("a new figure exercise reports its own draft state while history downloads (F1851)", async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "markdown", title: "Cells", body: "![Cell](cell.png)" });
  renameSync(paths.reviews(lib), join(lib.root, ".reviews.icloud"));
  const result = await ore(lib, ["card", "figure", item.meta.id, "--src", "cell.png", "--box", ".2,.3,.2,.2", "--answer", "Nucleus"]);
  const exercises = listCards(lib);
  expect(exercises).toHaveLength(1);
  expect(result.code).toBe(0);
  expect(result.data).toMatchObject({ id: exercises[0]!.meta.id, state: "draft", answer: "Nucleus", figure_file: join(item.dir, "cell.png") });
});

for (const folder of ["cards", "reviews"]) test(`a saved goal does not depend on finding exercises to remix (${folder}, F1852)`, async () => {
  const lib = await tempLibrary();
  await reviewedExercise(lib);
  renameSync(join(lib.root, folder), join(lib.root, `.${folder}.icloud`));
  const result = await ore(lib, ["goal", "--minutes", "23", "--remix", "true"], { background: true });
  expect(loadSkills(lib).review).toMatchObject({ goal_minutes: 23, remix: true });
  expect(result.code).toBe(0);
  expect(result.data).toMatchObject({ goal_minutes: 23, remix: true });
  expect(result.data.background_failures).toEqual([{ job: "remix", message: expect.stringMatching(/exercise versions.*iCloud/i) }]);
});

test("a saved rating keeps Undo when the next variant cannot be read (F1866)", async () => {
  const lib = await tempLibrary();
  const id = await reviewedExercise(lib);
  const before = readReviews(lib);
  mkdirSync(paths.variants(lib, id)); // the second Good qualifies for a remix, but its log is unreadable
  const result = await ore(lib, ["review", id, "--rating", "3", "--confidence", "2"], { background: true });
  expect(readReviews(lib)).toHaveLength(2);
  expect(result.code).toBe(0);
  expect(result.data).toMatchObject({ card: id, rating: 3 });
  expect(result.data.background_failures).toEqual([{ job: "remix", card: id, message: expect.stringMatching(/exercise versions/i) }]);
  expect((await ore(lib, ["review", id, "--undo", result.data.ts])).code).toBe(0);
  // A retry after Undo rechecks the exercise. The one remaining rating isn't enough for a new version.
  const retry = await ore(lib, ["remix", id, "--background"], { background: true });
  expect(retry.data).toEqual({ started: false });
  expect(readReviews(lib)).toEqual(before);
});

test("a failed catch-up launch leaves the next attempt due (F1903)", async () => {
  const lib = await tempLibrary();
  writeFileSync(paths.logs(lib), "unavailable");
  const response = await ore(lib, ["today"], { background: true });
  expect(response.code).toBe(0);
  expect(response.data.due).toBe(0);
  expect(response.data.background_failures).toEqual([{ job: "catch-up", message: expect.stringMatching(/catch-up.*logs/i) }]);
  const reminder = await ore(lib, ["remind"], { background: true });
  expect(reminder.code).toBe(0);
  expect(reminder.data.background_failures).toEqual(response.data.background_failures);
  expect(catchUpDue(lib)).toBe(true);
});

test("a failed worker launch keeps the saved goal, rejection and session receipts (F1867)", async () => {
  const lib = await tempLibrary();
  const id = await reviewedExercise(lib);
  await recordReview(lib, id, { rating: 3, confidence: 2 });
  const v = addVariant(lib, id);
  await ore(lib, ["goal", "--remix", "false"]);
  writeFileSync(paths.logs(lib), "unavailable"); // no worker can open its log
  const run = (args: string[]) => ore(lib, args, { background: true });
  const goal = await run(["goal", "--minutes", "23", "--remix", "true"]);
  const rejection = await run(["variant", "reject", id, v]);
  const session = await run(["session", "start"]);
  expect(loadSkills(lib).review).toMatchObject({ goal_minutes: 23, remix: true });
  expect(findVariant(lib, id, v).status).toBe("rejected");
  expect([goal.code, rejection.code, session.code]).toEqual([0, 0, 0]);
  expect(goal.data).toMatchObject({ goal_minutes: 23, remix: true });
  expect(rejection.data).toMatchObject({ id: v, status: "rejected" });
  const remix = { job: "remix", message: expect.stringMatching(/exercise versions.*logs/i) };
  const catchUp = { job: "catch-up", message: expect.stringMatching(/catch-up.*logs/i) };
  expect(goal.data.background_failures).toEqual([remix]);
  expect(rejection.data.background_failures).toEqual([{ ...remix, card: id }]);
  expect(session.data.background_failures).toEqual([remix, catchUp]);
  const before = saved(lib);
  for (const args of [["remix", "--pending"], ["remix", id], ["catch-up"]]) {
    const again = await run([...args, "--background"]);
    expect(again.code).toBe(1);
    expect(again.data.error).toMatch(/logs/);
    expect(saved(lib)).toEqual(before);
  }
  expect((await ore(lib, ["variant", "restore", id, rejection.data.id])).code).toBe(0);
  expect(findVariant(lib, id, v).status).toBe("ready");
  expect((await ore(lib, ["session", "end", session.data.id])).code).toBe(0);
});

test("changing minutes or rejecting an ineligible variant starts no remix worker (F1868)", async () => {
  const lib = await tempLibrary();
  const id = await reviewedExercise(lib); // one Good, needs two
  const v = addVariant(lib, id);
  const log = join(paths.logs(lib), "remix.log");
  expect((await ore(lib, ["goal", "--minutes", "22"], { background: true })).code).toBe(0);
  const afterGoal = existsSync(log);
  rmSync(log, { force: true });
  expect((await ore(lib, ["variant", "reject", id, v], { background: true })).code).toBe(0);
  expect([afterGoal, existsSync(log)]).toEqual([false, false]);
});

test("Bad version keeps its receipt when history is unavailable for a replacement (F1853)", async () => {
  const lib = await tempLibrary();
  const id = await reviewedExercise(lib);
  const v = addVariant(lib, id);
  renameSync(paths.reviews(lib), join(lib.root, ".reviews.icloud"));
  const result = await ore(lib, ["variant", "reject", id, v], { background: true });
  expect(findVariant(lib, id, v)).toMatchObject({ rev: 2, status: "rejected" });
  expect(result.code).toBe(0);
  expect(result.data).toMatchObject({ id: v, rev: 2, status: "rejected" });
  expect((await ore(lib, ["variant", "restore", id, v])).code).toBe(0);
  expect(findVariant(lib, id, v)).toMatchObject({ rev: 3, status: "ready" });
});

test("edit validates card map syntax, shape and skills before saving metadata (JSON-06)", async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "markdown", title: "Learning", body: "Recall helps.", skills: ["learning"] });
  const card = writeNewCard(lib, { kind: "card", item: item.meta.id, skills: ["learning"], topics: [], content_type: "fact", question: "What helps?", answer: "Recall", rubric: [] });
  const before = saved(lib);
  for (const cards of ["{", "null", "[]", JSON.stringify({ [card.meta.id]: "learning" }), JSON.stringify({ [card.meta.id]: ["missing"] }), JSON.stringify({ [card.meta.id]: [""] })]) {
    const result = await ore(lib, ["edit", item.meta.id, "--title", "Changed", "--author", "Someone", "--priority", "P1", "--skills", "learning", "--cards", cards]);
    expect(result.code).toBe(1);
    expect(saved(lib)).toEqual(before);
    expect(result.data.error).toMatch(/--cards|unknown skill/);
  }
  const result = await ore(lib, ["edit", item.meta.id, "--title", "Changed", "--skills", "learning", "--cards", JSON.stringify({ [card.meta.id]: [] })]);
  expect(result.code).toBe(0);
  expect(result.data.cards_before).toEqual({ [card.meta.id]: ["learning"] });
  expect(findItem(lib, item.meta.id).meta.title).toBe("Changed");
});

test("settings validates a model before changing the library AI vendor (JSON-07)", async () => {
  const lib = await tempLibrary();
  const before = saved(lib);
  const result = await ore(lib, ["settings", "--ai", "codex", "--model", "bad model name"]);
  expect(result.code).toBe(1);
  expect(result.data.error).toContain("isn’t a model name");
  expect(saved(lib)).toEqual(before);
  const valid = await ore(lib, ["settings", "--ai", "codex", "--model", " gpt-test "]);
  expect(valid.code).toBe(0);
  expect(loadSkills(lib)).toMatchObject({ ai: "codex", models: { codex: "gpt-test" } });
  expect((await ore(lib, ["settings", "--model", ""])).code).toBe(0);
  expect(loadSkills(lib).models?.codex).toBeUndefined();
});

test("cards --item resolves the same source references as show (JSON-08)", async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "markdown", title: "Learning", body: "Recall helps." });
  const card = writeNewCard(lib, { kind: "card", item: item.meta.id, skills: [], topics: [], content_type: "fact", question: "What helps?", answer: "Recall", rubric: [] });
  for (const ref of [item.meta.id, item.meta.id.slice(0, 12).toLowerCase(), item.meta.id.slice(-12).toLowerCase()]) {
    expect((await ore(lib, ["show", ref])).data.id).toBe(item.meta.id);
    const result = await ore(lib, ["cards", "--item", ref]);
    expect(result.code).toBe(0);
    expect(result.data.map((c: { id: string }) => c.id)).toEqual([card.meta.id]);
  }
  const empty = await createItem(lib, { type: "markdown", title: "No exercises", body: "More to learn." });
  expect((await ore(lib, ["cards", "--item", empty.meta.id])).data).toEqual([]);
  const missing = await ore(lib, ["cards", "--item", "missing"]);
  expect(missing.code).toBe(1);
  expect(missing.data.error).toContain("no item matches");
  const ambiguous = await ore(lib, ["cards", "--item", item.meta.id.slice(0, 2)]);
  expect(ambiguous.code).toBe(1);
  expect(ambiguous.data.error).toContain("use more of the id");
  // A source whose folder is gone: doctor says to find its exercises and retire them, so its full id still lists them.
  rmSync(item.dir, { recursive: true, force: true });
  expect((await ore(lib, ["cards", "--item", item.meta.id])).data.map((c: { id: string }) => c.id)).toEqual([card.meta.id]);
});

// F1980, F1981
for (const scope of ["other year", "damaged copy"]) test(`a readable article keeps its questions beside a failure (${scope})`, async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { title: "Practice", type: "article", body: "What helps?", skills: ["learning"] });
  const q = addHighlight(item, { exact: item.body, intent: "question" });
  const id = item.meta.id;
  if (scope === "other year") {
    renameSync(item.dir, join(dirname(item.dir), "My reading"));
    mkdirSync(join(paths.items(lib), ".2002.icloud"));
  } else {
    const duplicate = join(dirname(item.dir), "zzz-" + id);
    mkdirSync(duplicate);
    writeFileSync(join(duplicate, "doc.md"), "---\ntitle: [\n---\n");
  }
  expect((await ore(lib, ["show", id])).data.body).toBe(item.body);
  const result = await ore(lib, ["questions", "--item", id, "--with-status"]);
  expect(result.data).toMatchObject({ questions: [{ id: q.id, here: "from" }], warning: expect.stringContaining("questions") });
});

test("available questions survive an unrelated download on the skill and the source", async () => {
  const lib = await tempLibrary();
  const local = await createItem(lib, { title: "Practice", type: "article", body: "What is the key idea?", skills: ["learning"] });
  const mark = addHighlight(local, { exact: local.body, intent: "question" });
  const other = await createItem(lib, { title: "Lessons", type: "article", body: "Check understanding.", skills: ["teaching"] });
  const placeholder = join(other.dir, ".doc.md.icloud");
  renameSync(other.docPath, placeholder);
  const check = async (scope: string) => (await ore(lib, ["questions", scope, "--with-status"])).data;
  const plain = (await ore(lib, ["questions", "--skill=learning"])).data;
  expect(plain).toMatchObject([{ id: mark.id, exact: "What is the key idea?" }]);
  const partial = await check("--skill=learning");
  expect(partial.questions).toEqual(plain);
  expect(partial.warning).toMatch(/questions.*iCloud.*Finder/);
  expect(await check("--item=" + local.meta.id)).toMatchObject({ questions: [{ id: mark.id, here: "from" }], warning: partial.warning });
  expect(await check("--skill=teaching")).toEqual({ questions: [], warning: partial.warning });
  renameSync(placeholder, other.docPath);
  expect(await check("--skill=learning")).toEqual({ questions: plain, warning: null });
  expect(await check("--skill=teaching")).toEqual({ questions: [], warning: null });
});

// F1935
test("available techniques survive an unrelated download and distinguish an incomplete list from an empty one", async () => {
  const lib = await tempLibrary();
  const local = await createItem(lib, { title: "Practice", type: "article", body: "Space your practice.", skills: ["learning"] });
  const mark = addHighlight(local, { exact: local.body, intent: "apply", note: "Repeat on Friday" });
  const other = await createItem(lib, { title: "Lessons", type: "article", body: "Check understanding.", skills: ["teaching"] });
  const placeholder = join(other.dir, ".doc.md.icloud");
  renameSync(other.docPath, placeholder);
  const args = ["tries", "--skill=learning"];
  const plain = (await ore(lib, args)).data;
  expect(plain).toMatchObject([{ id: mark.id, note: "Repeat on Friday", active: true }]);
  const check = async (skill: string) => (await ore(lib, ["tries", "--skill", skill, "--with-status"])).data;
  const partial = await check("learning");
  expect(partial.tries).toEqual(plain);
  expect(partial.warning).toMatch(/techniques.*iCloud.*Finder/);
  expect(await check("teaching")).toEqual({ tries: [], warning: partial.warning });
  renameSync(placeholder, other.docPath);
  expect(await check("learning")).toEqual({ tries: plain, warning: null });
  expect(await check("teaching")).toEqual({ tries: [], warning: null });
});

test("try mutations return the same source title and section as tries (JSON-09)", async () => {
  const lib = await tempLibrary();
  const added = await ore(lib, ["try", "--skill", "learning", "--plan", "Recall one idea"]);
  expect(added.code).toBe(0);
  const check = async (args: string[]) => {
    const result = await ore(lib, args);
    expect(result.code).toBe(0);
    const listed = (await ore(lib, ["tries"])).data.find((t: { id: string }) => t.id === result.data.id);
    expect(typeof result.data.item_title).toBe("string");
    expect(result.data.item_title).toBe(listed.item_title);
    expect(result.data.section).toBe(listed.section);
  };
  expect(added.data.item_title).toBe(findItem(lib, added.data.item).meta.title);
  await check(["try", added.data.id, "--when", "After coffee"]);
  await check(["tried", added.data.id]);
  await check(["tried", added.data.id, "--undo"]);
  const item = await createItem(lib, { type: "markdown", title: "Practice", body: "# Retrieval\n\nRecall strengthens memory." });
  const a = addHighlight(item, { exact: "Recall strengthens memory.", intent: "apply" });
  await check(["try", a.id, "--plan", "Try recall"]);
  await check(["tried", a.id]);
});

test("edit --cards without --skills is refused, not saved as nothing", async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "markdown", title: "Learning", body: "Recall helps." });
  const r = await ore(lib, ["edit", item.meta.id, "--title", "Renamed", "--cards", "{}"]);
  expect(r.code).toBe(1);
  expect(r.data.error).toContain("--cards goes with --skills");
  expect(findItem(lib, item.meta.id).meta.title).toBe("Learning");
});

test("annotate toggles independently under the lock and merges only edits to the same field", async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "markdown", title: "Learning", body: "Recall improves memory." });
  const a = addHighlight(item, { exact: "Recall improves memory.", intent: "apply", note: "Quiz tomorrow" });
  const edit = (...args: string[]) => ore(lib, ["annotate", a.id, ...args]);
  const read = () => findAnnotation(lib, a.id).annotation;
  const writes = await Promise.all([
    edit("--mark", "card", "--enabled", "true", "--field", "keep", "--note=My note"),
    edit("--mark", "question", "--enabled", "true", "--field", "question", "--note=Why?"),
  ]);
  expect(writes.map((r) => r.code)).toEqual([0, 0]);
  expect(read()).toMatchObject({ rev: 3, marks: ["card", "question", "apply"], note: "My note", questionText: "Why?", plan: "Quiz tomorrow" });
  const update = await edit("--field", "apply", "--note-was=Quiz tomorrow", "--note=Quiz Friday");
  expect(update.data.merged).toBeUndefined();
  const conflict = await edit("--field", "question", "--note-was=", "--note=When?");
  expect(conflict.data).toMatchObject({ merged: true, note: "My note", questionText: "Why?\n\nWhen?", plan: "Quiz Friday" });
  await edit("--field", "question", "--status", "done");
  await edit("--mark", "question", "--enabled", "false");
  expect(read().marks).toEqual(["card", "apply"]);
  await edit("--marks=");
  expect(read()).toMatchObject({ marks: [], intent: "keep", status: "open" });
  await edit("--status", "deleted");
  await edit("--marks=question,apply", "--status", "open", "--field", "keep", "--note=");
  expect(read()).toMatchObject({ marks: ["question", "apply"], intent: "question", status: "done", tryStatus: "open", questionText: "Why?\n\nWhen?", plan: "Quiz Friday" });
  expect(read().note).toBeUndefined();
});

test("reselecting a passage waits for the annotation writer and preserves its change", async () => {
  const { itemCommands } = await import("../../cli/src/cmd-items.ts");
  const { withLock } = await import("../src/lock.ts");
  const { paths } = await import("../src/library.ts");
  const { reviseAnnotation } = await import("../src/annotations.ts");
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "markdown", title: "Learning", body: "Recall improves memory." });
  const a = addHighlight(item, { exact: "Recall improves", intent: "card" });
  const was = process.env.ORE_LIBRARY;
  process.env.ORE_LIBRARY = lib.root;
  try {
    let selecting!: Promise<unknown>;
    await withLock(paths.lock(lib), () => {
      selecting = itemCommands.highlight!.run([item.meta.id], { exact: "improves memory.", intent: "apply" });
      reviseAnnotation(item, a, { marks: ["card", "question"] });
    });
    await selecting;
    expect(findAnnotation(lib, a.id).annotation).toMatchObject({ rev: 3, exact: item.body.trim(), marks: ["card", "question", "apply"] });
  } finally {
    if (was === undefined) delete process.env.ORE_LIBRARY;
    else process.env.ORE_LIBRARY = was;
  }
});

// F2050
for (const listed of [false, true]) for (const named of [false, true]) {
  test(`a range edit cannot revise the stale copy of a recovered question (${listed ? "listed" : "cold"}, ${named ? "ID" : "renamed"})`, async () => {
    const { lib, id, mark, copy } = await copiedQuestion(listed ? "both listed" : "cold", named ? "capture" : "Earlier");
    const edit = (exact: string) => ore(lib, ["highlight", id, "--exact", exact, "--intent", "question", "--note", "Changed."]);
    for (const conflict of [false, true]) {
      if (conflict) reviseAnnotation(readItemDir(copy), mark, { note: "A separate edit." });
      const before = saved(lib);
      for (const exact of [mark.exact, "improves memory."]) {
        const result = await edit(exact);
        expect(result.code).toBe(1);
        expect(result.data.error).toMatch(/copy.*Finder/);
        expect(saved(lib)).toEqual(before);
      }
    }
    rmSync(copy, { recursive: true });
    expect((await edit(mark.exact)).data).toMatchObject({ id: mark.id, rev: 3 });
  });
}

// F2088, F2092
for (const listed of [false, true]) for (const name of ["Finder", "same ID"])
test(`a pending Feed preview leaves the saved source readable (${listed ? "listed" : "cold"}, ${name})`, async () => {
  const lib = await tempLibrary();
  const item = await createItem(lib, { type: "article", title: "Learn", body: "A thought." });
  const id = item.meta.id, kept = name === "Finder" ? item.dir + " copy" : join(dirname(item.dir), "zzz-" + id);
  cpSync(item.dir, kept, { recursive: true });
  await updateItemMeta(lib, id, m => ({ ...m, preview: m.captured_at }));
  if (listed) sourceCatalog(lib);
  writeFileSync(join(item.dir, ".doc.md.icloud"), "");
  const before = saved(lib);
  expect((await ore(lib, ["show", id])).data).toMatchObject({ dir: kept, body: item.body });
  expect((await ore(lib, ["ls", "--ids", id])).data).toMatchObject([{ dir: kept }]);
  expect(sourceCatalog(lib).filter(row => !row.unavailable).map(row => row.dir)).toEqual([kept]);
  expect(() => findItem(lib, id)).toThrow(/Download.*Finder/);
  expect(saved(lib)).toEqual(before);
  // Its document is a preview, but the missing log could hold a newer edit.
  writeFileSync(join(item.dir, ".annotations.phone.jsonl.icloud"), "");
  expect((await ore(lib, ["show", id])).data.error).toMatch(/Download.*Finder/);
  expect(sourceCatalog(lib).filter(row => !row.unavailable)).toEqual([]);
});

// F2080
for (const listing of ["cold", "listed", "both listed"] as const) for (const name of ["My book", "other ID"] as const)
test(`a pending document cannot win over another copy discovered by its contents (${listing}, ${name})`, async () => {
  const { lib, id, copy, original } = await copiedQuestion(listing, "capture", name);
  writeFileSync(join(copy, ".doc.md.icloud"), "");
  const show = () => ore(lib, ["show", id, "--annotations"]);
  const before = saved(lib);
  const result = await show();
  expect(result.code).toBe(1);
  expect(result.data.error).toMatch(/Download.*learn-.*Finder/);
  expect(sourceCatalog(lib).filter(row => !row.unavailable)).toEqual([]);
  expect(cachedCatalog(lib)?.[0]?.unavailable).toMatch(/Download.*learn-.*Finder/);
  expect(saved(lib)).toEqual(before);
  rmSync(original, { recursive: true });
  expect((await show()).data).toMatchObject({ dir: copy, annotations: [{ rev: 1 }] });
  expect(sourceCatalog(lib).filter(row => !row.unavailable)).toMatchObject([{ dir: copy }]);
  expect(cachedCatalog(lib)?.filter(row => !row.unavailable)).toMatchObject([{ dir: copy }]);
});

// F2063
test("a pending original prevents both a passage edit and an edit by question ID", async () => {
  const { lib, id, mark, original } = await copiedQuestion("cold", "same ID", "My book");
  offloadQuestion(original);
  const before = saved(lib);
  for (const action of [["highlight", id, "--exact", mark.exact, "--intent", "question"], ["annotate", mark.id]]) {
    const result = await ore(lib, [...action, "--note", "Changed."]);
    expect(result.code).toBe(1);
    expect(result.data.error).toMatch(/Download .*My book.*Finder/);
    expect(saved(lib)).toEqual(before);
  }
});

// F2058
test("Review checks the selected skills in one read, even when No skill and a shared plan are picked", async () => {
  const lib = await tempLibrary();
  const shared = await createItem(lib, { type: "markdown", title: "Method", body: "Draw a map.", skills: ["ai", "teaching"] });
  const mark = addHighlight(shared, { exact: "Draw a map.", intent: "apply" });
  for (const plan of ["First", "Second"]) await ore(lib, ["try", "--skill=learning", "--plan=" + plan]);
  const active = (await ore(lib, ["tries", "--skill=learning"])).data.find((t: { active?: boolean }) => t.active);
  const now = (...ids: string[]) => ore(lib, ["tries", "--now", ...ids.map(id => "--skill=" + id)]);
  // Pick order breaks ties when two plans have the same timestamp. Don't
  // hide a shared one because a skill he didn't select also owns it.
  expect((await now("learning", "-", "teaching")).data).toMatchObject([
    { id: active.id, activeSkill: "learning" }, { id: mark.id, activeSkill: "teaching" },
  ]);
  expect((await now("teaching", "ai")).data).toMatchObject([{ id: mark.id, activeSkill: "teaching" }]);
  expect((await now("-")).data).toEqual([]);
  expect((await now("ai", "unknown")).code).not.toBe(0);
  expect((await ore(lib, ["tries", "--skill=learning"])).data).toHaveLength(2);
});
