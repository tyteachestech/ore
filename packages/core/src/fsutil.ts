import { appendFileSync, closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, renameSync, statSync, writeFileSync } from "node:fs";
import type { Stats } from "node:fs";
import { hostname } from "node:os";
import { dirname, basename, join } from "node:path";
import { slugify } from "./ids.ts";

/** The phone also supplies its native scanner's version across launches. Keep the
 *  in-memory time too, so a new write invalidates a row before reaching disk. */
export const fileStamp = (s: Pick<Stats, "mtimeMs" | "size"> & Partial<Pick<Stats, "ctimeMs" | "ino">> & { diskStamp?: string }) =>
  `${s.mtimeMs}:${s.size}:${s.diskStamp ?? `${s.ctimeMs ?? ""}:${s.ino ?? ""}`}`;

/** The native scanner's stamp can itself contain colons. An invalid prefix forces a fresh read. */
export const diskStampOf = (stamp: unknown) =>
  typeof stamp === "string" ? /^-?\d+(?:\.\d+)?:\d+:(.+)$/.exec(stamp)?.[1] : undefined;

/** A library folder's entries, without dotfiles (Finder's .DS_Store, AppleDouble ._ files, our temp files),
 *  in name order: the filesystem's own order differs by Mac and Bun, and readers keep the first copy they read. */
export const visible = (dir: string): string[] => (existsSync(dir) ? readdirSync(dir).filter((n) => !n.startsWith(".")).sort() : []);

/** A library folder's subfolders, without dotfolders or stray files. */
export function subdirs(dir: string, waiting?: (path: string) => void): string[] {
  if (!existsSync(dir)) return [];
  const names: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.name.startsWith(".")) {
      if (entry.isDirectory()) names.push(entry.name);
    } else if (waiting && /^\.[^.].*\.icloud$/.test(entry.name)) {
      const path = join(dir, entry.name.slice(1, -7));
      if (!existsSync(path)) waiting(path);
    }
  }
  return names.sort();
}

/** A missing file with a File Provider placeholder is still the user's file. Never start
 *  a new note or log at its name while its previous contents are unavailable. */
export function requireLocal(path: string): void {
  if (existsSync(join(dirname(path), `.${basename(path)}.icloud`)))
    throw new Error(`“${basename(path)}” is in iCloud. Download it in Finder, then try again.`);
}

/** Check the Mac placeholder and the phone's blocked path before treating a file or
 *  folder as absent. Finder can leave the placeholder beside a readable file.
 *  The phone can keep old bytes too, but explicitly marks those unavailable. */
export function localStat(path: string, readOnly = false) {
  const info = statSync(path, { throwIfNoEntry: false });
  if (!readOnly || !info) requireLocal(path);
  if (info && "unavailable" in info && info.unavailable) throw info.unavailable;
  return info;
}

/** Check File Provider's hidden names against the same selection as the real files. */
function localNames(dir: string, include: (name: string) => boolean, history?: string): string[] {
  if (!localStat(dir)) return [];
  const names = readdirSync(dir);
  const pending = names.find((n) => n.startsWith(".") && /\.icloud$/i.test(n) && include(n.slice(1, -7).toLowerCase()));
  if (pending) {
    const name = pending.slice(1, -7);
    if (history) throw new Error(`Part of your ${history} history is in iCloud. Download “${name}” in Finder, then try again.`);
    throw new Error(`“${name}” is in iCloud. Download it in Finder, then try again.`);
  }
  return names.filter(include).sort();
}

/** A whole-skill change must see all exercises and topics that name the skill. */
export function localMarkdownNames(dir: string, include?: (name: string) => boolean): string[] {
  return localNames(dir, (n) => !n.startsWith(".") && n.endsWith(".md") && (!include || include(n)));
}

export const REVIEW_LOG = /^\d{4}-\d{2}\b.*\.jsonl$/;

/** The month's logs can include separate devices and conflicted copies. A hidden
 *  placeholder means the history would be incomplete, even with other logs present. */
export function historyFiles(dir: string, kind: "review" | "session"): string[] {
  const log = kind === "review" ? REVIEW_LOG : /^[^.].*\.jsonl$/;
  return localNames(dir, (f) => log.test(f), kind).map((f) => join(dir, f));
}

// Atomic write: temp file in the same directory, then rename.
/** The real time, for a file's age and the machine's boot: `ore` can run with a moved clock (ORE_CLOCK_OFFSET_MS,
 *  F739, whose Date carries its `offset`), and a file written a moment ago must not look days old to a lock or a prune.
 *  The wall clock less that offset, never `performance`'s, which stops while the Mac sleeps (F753). */
export const realNow = () => Date.now() - ((Date as unknown as { offset?: number }).offset ?? 0);

export function writeAtomic(path: string, content: string | Uint8Array): void {
  requireLocal(path);
  mkdirSync(dirname(path), { recursive: true });
  const tmp = join(dirname(path), `.${basename(path)}.${process.pid}.${Date.now()}.tmp`);
  writeFileSync(tmp, content);
  renameSync(tmp, path);
}

/** Runs `write`, which changes several of `files` (all there already), as one change: a file iCloud hasn't
 *  downloaded stops it before the first write, and a write that fails puts back the ones before it, so trying again
 *  starts from the same place. Under the library's lock. */
export function together<T>(files: string[], write: () => T): T {
  for (const file of files) requireLocal(file);
  const was = files.map((file) => [file, readFileSync(file, "utf8")] as const);
  try {
    return write();
  } catch (e) {
    let failed: string | undefined;
    for (const [file, text] of was) {
      try { if (readFileSync(file, "utf8") !== text) writeAtomic(file, text); } catch (undo) { failed ??= errorLine(undo); }
    }
    if (failed) throw new Error(`${errorLine(e)} Couldn’t put back what was already changed. ${failed}`);
    throw e;
  }
}

// One JSON object per line. O_APPEND keeps concurrent single-line appends intact. A file whose last line
// lost its newline (a crash or a sync mid-write, an editor that drops the final newline) gets one first,
// so the new record never joins that line and makes both unreadable.
export function appendJsonl(path: string, record: object): void {
  requireLocal(path);
  mkdirSync(dirname(path), { recursive: true });
  appendFileSync(path, (endsOpen(path) ? "\n" : "") + JSON.stringify(record) + "\n");
}

function endsOpen(path: string): boolean {
  if (!existsSync(path)) return false;
  const size = statSync(path).size;
  if (!size) return false;
  const fd = openSync(path, "r");
  try {
    const last = new Uint8Array(1);
    readSync(fd, last, 0, 1, size - 1);
    return last[0] !== 0x0a;
  } finally {
    closeSync(fd);
  }
}

export interface JsonlLine<T> {
  line: number;
  value?: T;
  error?: string;
}

export function readJsonlLines<T>(path: string, contains?: string): JsonlLine<T>[] {
  if (!existsSync(path)) return [];
  const text = readFileSync(path, "utf8");
  // A JSON Unicode escape can hide any part of a highlight ID from a raw substring check.
  if (contains && !text.includes(contains) && !text.includes("\\u")) return [];
  const out: JsonlLine<T>[] = [];
  text
    .split("\n")
    .forEach((raw, i) => {
      if (!raw.trim()) return;
      try {
        const value = JSON.parse(raw);
        // A record is an object; anything else (a stray `null`, an array) is a bad line, skipped like broken JSON.
        out.push(value && typeof value === "object" && !Array.isArray(value) ? { line: i + 1, value: value as T } : { line: i + 1, error: "not a JSON object" });
      } catch (e) {
        out.push({ line: i + 1, error: (e as Error).message });
      }
    });
  return out;
}

export function readJsonl<T>(path: string, contains?: string): T[] {
  return readJsonlLines<T>(path, contains).flatMap((l) => (l.value === undefined ? [] : [l.value]));
}

/** Compare copied log records by JSON value, including objects inside arrays
 *  such as answers. Key order is incidental. The order of answers matters. */
export const revisionKey = (row: object): string => JSON.stringify(row, (_, v) =>
  v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v);

// Latest revision per id ("rev" semantics for append-only edit logs). Two devices can each write the
// same rev; the later one wins.
export function latestRevs<T extends { id: string; rev: number; ts?: string }>(records: T[]): T[] {
  const byId = new Map<string, T>();
  for (const r of records) {
    const prev = byId.get(r.id);
    if (!prev || r.rev > prev.rev || (r.rev === prev.rev && (r.ts ?? "") >= (prev.ts ?? ""))) byId.set(r.id, r);
  }
  return [...byId.values()];
}

// ---- Logs shared by several devices (iPhone + Mac). A synced folder turns two devices appending to one
// file into a conflicted copy, so each device appends to its own file beside it (`2026-10.jsonl` →
// `2026-10.tys-mac.jsonl`) and readers take the union. Files without a device part, written before,
// and conflicted copies (`2026-10 2.jsonl`) are read too; readers drop the duplicates.

/** This device's name in log file names: ORE_DEVICE, else the computer's name. */
export const deviceName = (): string => slugify(process.env.ORE_DEVICE || hostname().replace(/\.local$/, "")) || "device";

/** The file this device appends to for the log at `path` (`x.jsonl` → `x.<device>.jsonl`). */
export const deviceLog = (path: string): string => path.replace(/\.jsonl$/, `.${deviceName()}.jsonl`);

/** A log left in iCloud may contain a newer edit, answer or deletion. */
export const waitingForHighlights = (name: string) => /^\.annotations(?:[. ].*)?\.jsonl\.icloud$/i.test(name);

/** Every file of the log at `path`: the shared one, each device's, and conflicted copies of either. */
export function logFiles(path: string, names?: string[]): string[] {
  const dir = dirname(path);
  const stem = basename(path, ".jsonl");
  // A folder (or a link outside the library) can have the same suffix as
  // a device log. Only regular files supply revisions.
  const files = names ?? (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).filter(e => e.isFile()).map(e => e.name) : []);
  return files
    .filter((f) => f.endsWith(".jsonl") && (f === `${stem}.jsonl` || f.startsWith(`${stem}.`) || f.startsWith(`${stem} `)))
    .sort()
    .map((f) => join(dir, f));
}

/** The records of a log across all its files. */
export const readLog = <T>(path: string): T[] => logFiles(path).flatMap((f) => readJsonl<T>(f));

/** An error as one line for the user: a schema check names the field and what was wrong, not the JSON of its issues. */
export function errorLine(e: unknown): string {
  const issues = (e as { issues?: { path: PropertyKey[]; message: string }[] } | null)?.issues;
  if (Array.isArray(issues) && issues.length) return issues.map((i) => `${i.path.map(String).join(".") || "value"}: ${i.message}`).join("; ");
  // A folder or file he (or a sync) made read-only: say where and what to check, not the raw EACCES with a temp name.
  const code = (e as { code?: string } | null)?.code;
  const path = (e as { path?: string } | null)?.path;
  if (code === "EDEADLK" || code === "EDEADLOCK") return `This file is in iCloud. Download ${path ? `“${basename(path)}”` : "it"} in Finder, then try again.`;
  // A temp file of an atomic write names its folder; anything else names itself.
  if ((code === "EACCES" || code === "EPERM") && path) return `Ore doesn’t have permission to use ${/\.tmp$/.test(path) ? dirname(path) : path}: check its permissions in Finder › Get Info (Sharing & Permissions)`;
  if (code === "EROFS" && path) return `Ore can’t write to ${/\.tmp$/.test(path) ? dirname(path) : path}: its disk is read-only`;
  const line = (e instanceof Error ? e.message : String(e)).split("\n")[0]!;
  // The index in a library he can't write to: SQLite's words name neither the folder nor what to check
  // (F1390). Even a read keeps the index fresh, so Home's `ore today` met it.
  if (code === "SQLITE_READONLY" || /attempt to write a readonly database/.test(line)) return "Ore can’t write to your library folder: check its permissions in Finder › Get Info (Sharing & Permissions)";
  return line;
}

export const sha256 =(text: string): string => new Bun.CryptoHasher("sha256").update(text).digest("hex");
