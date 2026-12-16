import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve, sep } from "node:path";
import { z } from "zod";
import { localStat, requireLocal } from "./fsutil.ts";
import { paths, type Library } from "./library.ts";

// A skill's id names its folder under skills/ (its note, its digs). Ore writes slugs, but a hand-written id
// (spaces, underscores, capitals) worked before and must keep working, so only an id that could name another
// folder is refused: empty, `.` or `..`, or holding a slash (deep scan 4, EDGES-03).
export const SkillId = z.string().refine((id) => id.trim() !== "" && id !== "." && id !== ".." && !/[\/\\\0]/.test(id), "skill id can't be empty or hold a slash; fix skills.yaml");

/** The file in a skill's folder that holds its id, so the folder is still that skill's after a rename in Finder
 *  (F1080, Tyler 2026-12-01: "record the id in the folder"; a source's folder is followed by the id in its doc.md,
 *  and a skill's note is his writing only, with no place for one). Hidden, so Finder carries it with the folder. */
const MARK = ".skill";

type Blocked = (path: string, error: unknown) => void;
const markOf = (dir: string, blocked?: Blocked): string | undefined => {
  const path = join(dir, MARK);
  try {
    if (blocked) requireLocal(path);
    return readFileSync(path, "utf8").trim() || undefined;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") blocked?.(path, e);
    return undefined;
  }
};

/** The skill a folder under skills/ holds: the id it is marked with, else its own name. */
export const skillIdOf = (dir: string): string => markOf(dir) ?? basename(dir);

/** Every folder under skills/ with the skill it holds: the id it is marked with, else its own name. A marked
 *  folder is still found inside folders he made to group them (skills/Work/learning, real-use round 16: moved
 *  there, its note looked empty); an unmarked one counts only directly under skills/, by its name. */
export function skillFolders(lib: Library, blocked?: Blocked): { id: string; dir: string }[] {
  const root = resolve(paths.skillNotes(lib));
  const all: { id: string; dir: string; named: string; depth: number }[] = [];
  const walk = (at: string, depth: number) => {
    let names: string[];
    try { names = readdirSync(at); } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ENOENT") blocked?.(at, e);
      return;
    }
    for (const name of names) {
      const n = blocked && /^\.[^.].*\.icloud$/.test(name) ? name.slice(1, -7) : name;
      if (n.startsWith(".")) continue;
      const dir = join(at, n);
      try {
        const info = blocked ? localStat(dir) : statSync(dir, { throwIfNoEntry: false });
        if (!info?.isDirectory()) continue;
      } catch (e) { blocked?.(dir, e); continue; }
      const mark = markOf(dir, blocked);
      if (mark || depth === 0) all.push({ id: mark ?? n, dir, named: depth === 0 ? n : "", depth });
      if (!mark && depth < 3) walk(dir, depth + 1);
    }
  };
  walk(root, 0);
  // One folder a skill: a folder copied in Finder carries the same mark, and the one named by the id is the
  // skill's, else the one nearest skills/ (a copy he put away in a folder is the copy).
  const own = new Map<string, (typeof all)[number]>();
  for (const f of all) {
    const had = own.get(f.id);
    if (!had || f.named === f.id || (had.named !== had.id && f.depth < had.depth)) own.set(f.id, f);
  }
  return [...own.values()].map(({ id, dir }) => ({ id, dir }));
}

/** Marks the folder Ore has just written a skill's file into as that skill's. Never throws: a library that can't
 *  be written still reads. */
export function markSkillDir(dir: string, id: string): void {
  try { if (existsSync(dir) && !localStat(join(dir, MARK))) writeFileSync(join(dir, MARK), `${id}\n`); } catch { /* read-only: followed by name as before */ }
}

/** Marks every listed skill's folder that has none yet (a library from before F1080). */
export function markSkillFolders(lib: Library, ids?: string[]): void {
  for (const f of skillFolders(lib)) if ((!ids || ids.includes(f.id)) && !existsSync(join(f.dir, MARK))) markSkillDir(f.dir, f.id);
}

/** A skill's folder: the one named by its id, or, once that is gone or is another skill's, the one marked with it. */
export function skillDir(lib: Library, id: string, skillIds?: string[]): string {
  SkillId.parse(id);
  const root = resolve(paths.skillNotes(lib));
  const dir = resolve(join(root, id));
  if (!dir.startsWith(root + sep)) throw new Error("skill folder must stay inside skills/");
  if (skillIds) {
    localStat(root);
    localStat(dir);
  }
  const mark = markOf(dir, skillIds ? (_path, error) => { throw error; } : undefined);
  if (mark === id || (mark === undefined && existsSync(dir))) return dir;
  // A note must not start a second folder while a renamed or grouped original may
  // still be downloading. A sibling at its own skill's name can wait independently.
  let waiting: unknown;
  const blocked: Blocked = (path, error) => {
    if (dirname(path) === root && skillIds?.includes(basename(path))) return;
    waiting ??= error;
  };
  const marked = skillFolders(lib, skillIds ? blocked : undefined).find((f) => f.id === id && markOf(f.dir) === id)?.dir;
  if (marked) return marked;
  if (waiting) throw waiting;
  if (mark === undefined) return dir;
  // The folder with its name is another skill's (renamed onto it) and none is marked as its own: a folder beside
  // it, never the other skill's note.
  for (let n = 2; ; n++) if (!existsSync(`${dir}-${n}`)) return `${dir}-${n}`;
}
