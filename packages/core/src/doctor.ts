import { historyPaused } from "./history.ts";
import { existsSync, readFileSync, statSync, unlinkSync } from "node:fs";
import { basename, join, relative, resolve } from "node:path";
import { AnnotationSchema, anchorAnnotations, annotationRevs, annotationsPath, reanchorItem } from "./annotations.ts";
import { Chat } from "./chats.ts";
import { strays } from "./inbox.ts";
import { cardFiles, readCardFile } from "./cards.ts";
import { syncIndex } from "./db.ts";
import { errorLine, logFiles, readJsonlLines, realNow, sha256, subdirs, visible } from "./fsutil.ts";
import { ID_END, itemDirs, missingDocument, readItemDir, sourceFile, type Item } from "./items.ts";
import { brokenLinks } from "./links.ts";
import { recoverReimport, reimportRecovery } from "./ingest/index.ts";
import { lockStale, tryWithLock, withLock } from "./lock.ts";
import { paths, type Library } from "./library.ts";
import { VariantSchema } from "./remix.ts";
import { reviewLogFiles, ReviewSchema, UndoSchema } from "./reviews.ts";
import { loadParams } from "./scheduler.ts";
import { loadSkills, skillsFileProblems } from "./skills.ts";
import { readTopic } from "./topics.ts";

const CUT = "cut off or not JSON (a crash mid-write leaves this), so it is skipped; delete that line in a text editor";

export interface Issue {
  level: "error" | "warn";
  /** The library is usable, but a verified move still needs this material. */
  code?: "incomplete";
  path: string;
  message: string;
}

export interface DoctorReport {
  ok: boolean;
  errors: number;
  warnings: number;
  issues: Issue[];
  fixed: string[];
}

// Validate files, anchors and references. With fix: re-anchor edited docs
// (new annotation revs + text_sha256) and clear a stale lock. Nothing else
// is changed automatically.
export async function doctor(lib: Library, opts: { fix?: boolean } = {}): Promise<DoctorReport> {
  const issues: Issue[] = [];
  const fixed: string[] = [];
  const rel = (p: string) => relative(lib.root, p);
  const add = (level: Issue["level"], path: string, message: string) => issues.push({ level, path: rel(path), message });
  const incomplete = (path: string, message: string) => issues.push({ level: "warn", code: "incomplete", path: rel(path), message });
  // Loaded here, not at the top: every `ore` call loads this file, and the Markdown converter behind this is an importer's.
  const { rewriteImageUrls } = await import("./ingest/markdown.ts");

  let skillIds = new Set<string>();
  let skillsOk = true;
  try {
    const skills = loadSkills(lib).skills;
    skillIds = new Set(skills.map((s) => s.id));
    for (const p of skillsFileProblems(lib)) add("warn", paths.skills(lib), `${p}; fix it in a text editor`);
    // Two entries with one id (a hand merge): every write finds only the first. macOS file names ignore case, so "AI" and "ai" share skills/ai/.
    const ids = skills.map((s) => s.id.toLowerCase());
    for (const id of new Set(ids.filter((id, n) => ids.indexOf(id) !== n))) add("error", paths.skills(lib), `two skills have the id "${id}"; give one of them another id, or merge them`);
  } catch (e) {
    skillsOk = false;
    add("error", paths.skills(lib), errorLine(e));
  }
  if (existsSync(paths.fsrsParams(lib)) && !loadParams(lib)) add("warn", paths.fsrsParams(lib), "can't be read, so the default review weights are used; delete it, or run ore optimize to write it again");
  const topicSlugs = new Set<string>();
  const topicDir = paths.topics(lib);
  for (const f of visible(topicDir).filter((f) => f.endsWith(".md"))) {
    try {
      if (readTopic(lib, f.slice(0, -3))) topicSlugs.add(f.slice(0, -3));
    } catch (e) {
      add("error", join(topicDir, f), `topic frontmatter invalid: ${errorLine(e)}`);
    }
  }
  const checkRefs = (path: string, skills: string[], topics: string[]) => {
    if (skillsOk) for (const s of skills) if (!skillIds.has(s)) add("warn", path, `unknown skill "${s}"`);
    for (const t of topics) if (!topicSlugs.has(t)) add("warn", path, `topic "${t}" has no topics/${t}.md`);
  };

  // An add stopped before doc.md was written (Ore quit or was killed): its folder lists nowhere, so say so (Codex sweep 4).
  const root = paths.items(lib);
  for (const y of subdirs(root))
    for (const d of subdirs(join(root, y)))
      if (missingDocument(join(root, y, d))) {
        const dir = join(root, y, d);
        if (reimportRecovery(lib, dir)) {
          if (opts.fix) {
            await withLock(paths.lock(lib), () => recoverReimport(lib, dir));
            fixed.push(`${rel(dir)}: restored doc.md from an interrupted reimport`);
          } else incomplete(dir, "an interrupted reimport left doc.md missing; run ore doctor --fix to restore its saved copy");
        } else if (existsSync(join(dir, ".doc.md.icloud")))
          // Evicted, not lost: deleting the folder would take his highlights and notes with it (F1232).
          incomplete(dir, "iCloud hasn't downloaded this source's doc.md yet, so it isn't listed: open the folder in Finder, or wait, and it comes back");
        else incomplete(dir, "doc.md is missing, possibly from an add that stopped before it finished. Keep this folder and restore the document from history or a backup.");
      }

  const items = new Map<string, Item>();
  // Folders named as Ore names them first, so a copy is the one called a copy (Ore shows the other, oncePerId).
  for (const dir of itemDirs(lib).sort((a, b) => Number(!ID_END.test(a)) - Number(!ID_END.test(b)))) {
    const doc = join(dir, "doc.md");
    let item: Item;
    try {
      item = readItemDir(dir);
    } catch (e) {
      // Doctor already names the file. Report the bad field from the parser.
      add("error", doc, `doc.md frontmatter invalid: ${errorLine(e instanceof Error ? e.cause ?? e : e)}`);
      continue;
    }
    const twin = items.get(item.meta.id);
    if (twin) {
      // iCloud's "… 2" or Finder's "… copy".
      add("error", doc, `a copy of ${rel(twin.dir)} (same id); Ore shows that one, so delete this copy once you've checked nothing in it is newer`);
      continue;
    }
    items.set(item.meta.id, item);
    if (!ID_END.test(dir)) add("error", doc, `the folder name doesn't end in its id, so search skips it: rename it back to end in -${item.meta.id}`);
    else if (!dir.endsWith(item.meta.id)) add("error", doc, `id ${item.meta.id} does not match folder name`);
    checkRefs(doc, item.meta.skills, item.meta.topics);
    // Plain text and snippets need no original to read again; a deferred transcript has not kept one yet.
    if (item.meta.type !== "markdown" && item.meta.type !== "snippet" && !item.meta.owed?.length && !sourceFile(item))
      incomplete(dir, "no kept original; add the file again to restore it, or reimport from its link if it has one");
    // Use the Markdown parser shared with import: code examples are not images, references are.
    const images = new Set<string>();
    rewriteImageUrls(item.body, (url) => { images.add(url); return undefined; });
    for (const url of images) {
      if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(url)) continue;
      let local = url.split(/[?#]/)[0]!;
      try { local = decodeURIComponent(local); } catch { /* Older hand edits may contain a literal %. */ }
      if (local && !existsSync(resolve(dir, local))) incomplete(doc, `image "${url}" is missing; wait for sync, or restore the image from the original or a backup`);
    }
    const annPath = annotationsPath(dir);
    for (const f of logFiles(annPath))
      for (const l of readJsonlLines(f)) {
        if (l.error) add("error", f, `line ${l.line}: ${CUT}`);
        else if (!AnnotationSchema.safeParse(l.value).success) add("error", f, `line ${l.line}: not a valid highlight, so it is skipped; fix or delete that line`);
      }
    if (sha256(item.body) !== item.meta.text_sha256) {
      if (opts.fix) {
        const r = await reanchorItem(lib, item);
        fixed.push(`${rel(doc)}: re-anchored ${r.moved.length}, hash updated`);
        for (const id of r.orphaned) add("warn", annPath, `annotation ${id} is orphaned (quote not found)`);
      } else {
        const anchored = anchorAnnotations(item);
        const moved = anchored.filter((a) => a.anchor && a.anchor.method !== "position").length;
        add("warn", doc, `body changed since capture (text_sha256); ${moved} highlight(s) need re-anchoring — run ore doctor --fix`);
        for (const a of anchored) if (!a.anchor) add("warn", annPath, `annotation ${a.id} is orphaned (quote not found)`);
      }
    } else {
      // After --fix updates the hash, an orphan would otherwise never be reported again.
      for (const a of anchorAnnotations(item)) if (!a.anchor) add("warn", annPath, `annotation ${a.id} is orphaned (quote not found)`);
    }
  }

  const cardIds = new Set<string>();
  for (const path of cardFiles(lib)) {
    try {
      const c = readCardFile(path);
      cardIds.add(c.meta.id);
      // A synced copy ("<id> 2.md") is named below, with what to do about it.
      if (basename(path) !== `${c.meta.id}.md` && !new RegExp(`^${c.meta.id} \\d+\\.md$`).test(basename(path))) add("error", path, `id ${c.meta.id} does not match file name`);
      const item = items.get(c.meta.item);
      // A retired card is out of review, so a missing source no longer matters (doctor suggests retiring it).
      if (!item) { if (c.meta.state !== "retired") add("error", path, `its source ${c.meta.item} is missing or can't be read: restore the source's folder, or retire the card (ore card retire ${c.meta.id})`); }
      else if (c.meta.annotation && !annotationRevs(item.dir).some((a) => a.id === c.meta.annotation)) add("warn", path, `annotation ${c.meta.annotation} not found`);
      if (c.meta.kind === "prompt" && (c.rubric.length < 2 || c.rubric.length > 4)) add("warn", path, `prompt has ${c.rubric.length} rubric points (want 2–4)`);
      checkRefs(path, c.meta.skills, c.meta.topics);
    } catch (e) {
      add("error", path, errorLine(e).replace(`${path}: `, ""));
    }
  }

  for (const f of reviewLogFiles(lib)) {
    for (const l of readJsonlLines<Record<string, unknown>>(f)) {
      if (l.error) add("error", f, `line ${l.line}: ${CUT}`);
      else {
        if (UndoSchema.safeParse(l.value).success) continue;
        let r = ReviewSchema.safeParse(l.value);
        if (!r.success && l.value && "drawing" in l.value) {
          // A drawing from another build must never invite deleting the original rating or changing its Undo ID.
          r = ReviewSchema.safeParse({ ...l.value, drawing: undefined });
          if (r.success) add("warn", f, `line ${l.line}: the drawing cannot be read by this version. Keep the line for its rating and Undo history.`);
        }
        if (!r.success) add("error", f, `line ${l.line}: not a valid review (${errorLine(r.error)}), so it is skipped; fix or delete that line`);
        else if (!cardIds.has(r.data.card)) add("warn", f, `line ${l.line}: card ${r.data.card} not found`);
        // A device whose clock ran ahead: the card's schedule counts from that review until the day it names.
        else if (Date.parse(r.data.ts) > Date.now() + 864e5) add("warn", f, `line ${l.line}: dated ${r.data.ts.slice(0, 10)}, ahead of today (a clock was wrong), so card ${r.data.card} is scheduled from then; delete that line if it never happened`);
      }
    }
  }

  for (const name of visible(paths.chats(lib)).filter((f) => f.endsWith(".json"))) {
    const file = join(paths.chats(lib), name);
    try {
      Chat.parse(JSON.parse(readFileSync(file, "utf8")));
    } catch (e) {
      incomplete(file, `chat cannot be read: ${errorLine(e)}; wait for sync, or restore the chat from a backup`);
    }
  }
  for (const name of visible(paths.inbox(lib)).filter((f) => /\.(link|file)\.json$/.test(f))) {
    const file = join(paths.inbox(lib), name);
    try {
      // Match the queue reader's older formats; optional capture metadata is not required.
      const entry = JSON.parse(readFileSync(file, "utf8"));
      if (name.endsWith(".file.json")) {
        if (typeof entry?.file !== "string" || strays(entry.file)) throw new Error("invalid attachment path");
        if (!existsSync(join(paths.inbox(lib), entry.file))) throw new Error(`attachment "${entry.file}" is missing`);
      } else if (typeof entry?.url !== "string") throw new Error("missing link");
    } catch (e) {
      incomplete(file, `inbox entry cannot be read: ${errorLine(e)}; wait for sync, or restore the entry and its attachment from the capture device or a backup`);
    }
  }

  // Logs no other check reads line by line: a crash mid-write leaves a cut-off last line.
  const jsonl = (dir: string) => visible(dir).filter((f) => f.endsWith(".jsonl")).map((f) => join(dir, f));
  // A line that parses but isn't a record is skipped by its reader, so it is reported too.
  const isReceipt = (v: unknown) => {
    const r = v as { type?: unknown; id?: unknown; ts?: unknown } | null;
    return !!r && (r.type === "start" || r.type === "end" || r.type === "reopen") && typeof r.id === "string" && typeof r.ts === "string" && !Number.isNaN(Date.parse(r.ts));
  };
  const checks: [string, string, (v: unknown) => boolean][] = [
    ...jsonl(paths.sessions(lib)).map((f): [string, string, (v: unknown) => boolean] => [f, "session receipt", isReceipt]),
    ...jsonl(paths.cards(lib)).map((f): [string, string, (v: unknown) => boolean] => [f, "variant", (v) => !f.endsWith(".variants.jsonl") || VariantSchema.safeParse(v).success]),
  ];
  for (const [f, what, valid] of checks)
    for (const l of readJsonlLines(f)) {
      if (l.error) add("error", f, `line ${l.line}: ${CUT}`);
      else if (!valid(l.value)) add("warn", f, `line ${l.line}: not a valid ${what}, so it is skipped; fix or delete that line`);
      else if (f.endsWith(".variants.jsonl")) {
        const variant = VariantSchema.parse(l.value);
        if (!cardIds.has(variant.card)) incomplete(f, `line ${l.line}: variant's exercise ${variant.card} is missing; wait for sync, or restore the exercise from a backup`);
      }
    }

  if (skillIds.size)
    try {
      for (const l of brokenLinks(lib)) add("warn", l.path, `link "${l.text}" points to a missing ${l.target.kind === "item" ? "source" : "skill"} (${l.target.id})`);
    } catch (e) {
      add("error", lib.root, `links couldn't be checked: ${errorLine(e)}`);
    }

  // A git killed mid-snapshot leaves index.lock, and every later snapshot (D5) quietly fails.
  const gitLock = join(lib.root, ".git", "index.lock");
  if (existsSync(gitLock) && realNow() - statSync(gitLock).mtimeMs > 60_000) {
    if (opts.fix) { unlinkSync(gitLock); fixed.push(".git/index.lock: removed stale lock, so library history saves again"); }
    else incomplete(gitLock, "library history has stopped saving: a git run was cut off and left this lock — run ore doctor --fix");
  }

  // A restore left half done holds history back until it is finished (history recovery pass): say so, and how.
  const paused = historyPaused(lib);
  if (paused) add("warn", join(lib.root, ".git"), `library history is paused: ${paused}`);

  const lock = paths.lock(lib);
  // An empty lock (a crash between create and write) read as pid 0, which kill() takes as our own group.
  if (existsSync(lock)) {
    if (lockStale(lock)) {
      if (opts.fix) { if (tryWithLock(lock, () => true)) fixed.push(".ore/lock: removed stale lock"); }
      else add("warn", lock, "stale lock (its process is gone, or an incomplete legacy lock is over a minute old) — run ore doctor --fix");
    }
  }
  const session = paths.openSession(lib);
  if (existsSync(session) && realNow() - statSync(session).mtimeMs > 86_400_000) {
    add("warn", session, "a review session has been open for over a day (ore session end)");
  }

  // The index reads skills.yaml for every card's retention, so it waits until that file reads.
  if (skillsOk) {
    try {
      const { index, report } = syncIndex(lib);
      index.close();
      for (const e of report.errors) issues.push({ level: "error", path: e.path, message: `index: ${e.error}` });
    } catch (e) {
      add("error", paths.index(lib), `the search index couldn't be updated: ${errorLine(e)} (ore reindex builds it again)`);
    }
  }

  for (const [copy, of] of syncedCopies(lib)) add("warn", copy, `a synced copy of ${basename(of)} that differs from it (two devices wrote it at once); Ore reads only ${basename(of)}, so move what you need from the copy into it, then delete the copy`);

  const unique = issues.filter((i, n) => issues.findIndex((j) => j.path === i.path && j.message === i.message) === n);
  const errors = unique.filter((i) => i.level === "error").length;
  return { ok: errors === 0, errors, warnings: unique.length - errors, issues: unique, fixed };
}

/** The copies iCloud makes when two devices wrote one file ("notes 2.md" beside "notes.md") of a file Ore reads one copy
 *  of, each with the file it copies, where the two differ (F1233): a phone's lines in a note's copy were
 *  never seen. Logs (`.jsonl`) are read with their copies, a source folder's copy is its own check above, and a topic's
 *  copy shows as a topic of its own. */
function syncedCopies(lib: Library): [string, string][] {
  const out: [string, string][] = [];
  const look = (dir: string) => {
    for (const name of visible(dir)) {
      const m = name.match(/^(.+) \d+(\.(?:md|yaml|json))$/);
      if (!m) continue;
      const of = join(dir, m[1]! + m[2]!);
      if (existsSync(of) && statSync(join(dir, name)).isFile() && readFileSync(join(dir, name), "utf8") !== readFileSync(of, "utf8")) out.push([join(dir, name), of]);
    }
  };
  look(lib.root);
  look(paths.cards(lib));
  for (const dir of itemDirs(lib)) look(dir);
  const walk = (dir: string) => {
    look(dir);
    for (const d of subdirs(dir)) walk(join(dir, d));
  };
  walk(paths.skillNotes(lib));
  return out;
}
