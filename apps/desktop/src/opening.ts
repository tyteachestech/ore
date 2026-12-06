import { useSyncExternalStore } from "react";

// The feed posts being fetched to open, kept above the Feed screen (Mac and iPhone): he can leave the Feed and come
// back while one still loads, and its row still says Opening… (the sweep's silent wait, 2026-12-06). Several can be
// out at once: each asked for again while the first still loads.
let counts = new Map<string, number>();
let now: ReadonlySet<string> = new Set();
const subs = new Set<() => void>();
// Counted, not a set: the first ask ending must not clear the mark of the second, still loading.
const bump = (url: string, by: number) => {
  const n = (counts.get(url) ?? 0) + by;
  counts = new Map(counts);
  if (n > 0) counts.set(url, n);
  else counts.delete(url);
  now = new Set(counts.keys());
  for (const s of subs) s();
};

/** Marks `url` as opening until `done` settles. */
export function opening<T>(url: string, done: Promise<T>): Promise<T> {
  bump(url, 1);
  return done.finally(() => bump(url, -1));
}

/** The posts opening now. */
export const useOpening = () => useSyncExternalStore((s) => (subs.add(s), () => void subs.delete(s)), () => now);
