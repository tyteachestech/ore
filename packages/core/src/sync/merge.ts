import { diff3Merge } from "node-diff3";
import { asText } from "./crypto.ts";

// How Ore Sync puts two devices' edits of one file together (docs/design/ore-sync.md, Conflicts), from the version
// both started from (`base`), this device's (`mine`) and the one the other device synced first (`theirs`). This
// device's edit is the later one, since it reaches the server second, so where the two can't both stand, it keeps
// the file and theirs stays on the server as a version. `null` is a file that isn't there (deleted, or never made).

export interface Merged {
  bytes: Uint8Array | null;
  /** True when both changed the same part, and only this device's edit of it is in the file. */
  conflict: boolean;
}

const enc = new TextEncoder();

export function merge(path: string, base: Uint8Array | null, mine: Uint8Array | null, theirs: Uint8Array | null): Merged {
  // An edit against a delete: the edit wins and the file comes back.
  if (!mine || !theirs) return { bytes: mine ?? theirs, conflict: false };
  if (equal(mine, theirs)) return { bytes: mine, conflict: false };
  const [b, m, t] = [base ? asText(base) : "", asText(mine), asText(theirs)];
  // No version both started from (a device whose copy came some other way, or a base the server no longer keeps):
  // nothing says which lines are whose, so this device's file stands and theirs stays a version.
  if (!base || b === null || m === null || t === null) return { bytes: mine, conflict: true };
  if (path.endsWith(".json")) {
    const merged = mergeJson(b, m, t);
    if (merged) return { bytes: enc.encode(merged.text), conflict: merged.conflict };
  }
  const merged = mergeLines(b, m, t, !/\.ya?ml$/.test(path));
  return { bytes: enc.encode(merged.text), conflict: merged.conflict };
}

const equal = (a: Uint8Array, b: Uint8Array) => a.byteLength === b.byteLength && a.every((x, i) => x === b[i]);
// "" is no lines at all, so two devices that each made the same new file add their lines side by side.
const lines = (s: string) => (s === "" ? [] : s.split("\n"));

/** Line by line, as git merges; where both changed the same lines, this device's lines stand. `sideBySide`: lines
 *  both added at the same place both stay; off for YAML, where two adds at the end are often the same key twice. */
export function mergeLines(base: string, mine: string, theirs: string, sideBySide = true): { text: string; conflict: boolean } {
  const out: string[] = [];
  let conflict = false;
  for (const r of diff3Merge(lines(mine), lines(base), lines(theirs), { excludeFalseConflicts: true })) {
    if (r.ok) out.push(...r.ok);
    else if (r.conflict) {
      const { a, o, b } = r.conflict;
      // Both only added lines at the same place (two notes appended at the end): both stay, this device's first.
      if (!o.length && sideBySide) out.push(...a, ...b);
      else {
        conflict = true;
        out.push(...a);
      }
    }
  }
  return { text: out.join("\n"), conflict };
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
/** Equal as JSON values, whatever order an object's keys were written in. */
const same = (a: unknown, b: unknown): boolean => {
  if (isObj(a) && isObj(b)) {
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every((k) => k in b && same(a[k], b[k]));
  }
  return JSON.stringify(a) === JSON.stringify(b);
};

/** A JSON object Ore writes (a source's metadata, settings) key by key; a key both changed keeps this device's
 *  value. Anything but three objects is left to the line merge. Keeps the indent `mine` was written with. */
function mergeJson(base: string, mine: string, theirs: string): { text: string; conflict: boolean } | null {
  let b: unknown, m: unknown, t: unknown;
  try {
    [b, m, t] = [JSON.parse(base), JSON.parse(mine), JSON.parse(theirs)];
  } catch {
    return null;
  }
  if (!isObj(b) || !isObj(m) || !isObj(t)) return null;
  let conflict = false;
  const walk = (b: Obj, m: Obj, t: Obj): Obj => {
    const out: Obj = {};
    for (const key of new Set([...Object.keys(m), ...Object.keys(t)])) {
      const [bv, mv, tv] = [b[key], m[key], t[key]];
      const inM = key in m;
      const inT = key in t;
      if (same(mv, tv) && inM === inT) out[key] = mv;
      else if (isObj(mv) && isObj(tv)) out[key] = walk(isObj(bv) ? bv : {}, mv, tv);
      else if (same(bv, mv) && (key in b) === inM) {
        if (inT) out[key] = tv;
      } else if (same(bv, tv) && (key in b) === inT) {
        if (inM) out[key] = mv;
      } else {
        conflict = true;
        if (inM) out[key] = mv;
      }
    }
    return out;
  };
  const merged = walk(b, m, t);
  const indent = mine.match(/^\{\n([ \t]+)"/)?.[1] ?? (mine.includes("\n") ? 2 : undefined);
  return { text: JSON.stringify(merged, null, indent) + (mine.endsWith("\n") ? "\n" : ""), conflict };
}
