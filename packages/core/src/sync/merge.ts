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

/** A review or session log: only ever added to, so two copies merge by their lines whatever their history. So does a
 *  device's reading places, where the latest line of a source wins (places.ts), and what it read or kept in the Feed. */
export const appendOnly = (path: string) => /^(?:(?:reviews|sessions)\/\d{4}-\d{2}\b[^/]*|reading\/places\.[^/.]+|feeds\/(?:read|later)\b[^/]*)\.jsonl$/.test(path);

export function merge(path: string, base: Uint8Array | null, mine: Uint8Array | null, theirs: Uint8Array | null): Merged {
  // An edit against a delete: the edit wins and the file comes back.
  if (!mine || !theirs) return { bytes: mine ?? theirs, conflict: false };
  if (equal(mine, theirs)) return { bytes: mine, conflict: false };
  // A restored device can share its predecessor's log name. Ratings, Undo and session receipts are append-only,
  // even without a common version or after an interrupted merge. A line of the common version that one side no
  // longer has was taken out there (a log put back from the library's history) and stays out.
  if (appendOnly(path)) return { bytes: unionLog(mine, theirs, base), conflict: false };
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

// Preserve the bytes of even a torn UTF-8 line for doctor. A missing final newline must
// not swallow the first record from the other device. Only whole, identical lines coalesce.
export function unionLog(mine: Uint8Array, theirs: Uint8Array, base: Uint8Array | null): Uint8Array {
  const out = new Uint8Array(mine.length + theirs.length + 2);
  const seen = new Set<string>();
  // A single-byte key distinguishes even invalid UTF-8 without expanding the bytes to decimal.
  // Write the original bytes, never the key. Keep the server's order so two devices holding
  // the same records in a different order agree immediately, without another upload.
  const keyOf = new TextDecoder("latin1");
  const each = (bytes: Uint8Array, line: (line: Uint8Array, key: string) => void) => {
    for (let start = 0, end; start < bytes.length; start = end + 1) {
      end = bytes.indexOf(10, start);
      if (end < 0) end = bytes.length;
      if (end > start) line(bytes.subarray(start, end), keyOf.decode(bytes.subarray(start, end)));
    }
  };
  const keys = (bytes: Uint8Array) => {
    const set = new Set<string>();
    each(bytes, (_, key) => set.add(key));
    return set;
  };
  // Taken out on one side since the version both started from.
  const gone = new Set<string>();
  if (base) {
    const [m, t] = [keys(mine), keys(theirs)];
    each(base, (_, key) => (m.has(key) && t.has(key) ? undefined : gone.add(key)));
  }
  let at = 0;
  for (const bytes of [theirs, mine]) {
    each(bytes, (line, key) => {
      if (seen.has(key) || gone.has(key)) return;
      seen.add(key);
      out.set(line, at);
      at += line.length;
      out[at++] = 10;
    });
  }
  return out.subarray(0, at);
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
