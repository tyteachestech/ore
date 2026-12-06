import { useSyncExternalStore } from "react";

// The feed posts being fetched to open, kept above the Feed screen (Mac and iPhone): he can leave the Feed and come
// back while one still loads, and its row still says Opening… (the sweep's silent wait, 2026-12-06). Several can be
// out at once: each asked for again while the first still loads.
let now: ReadonlySet<string> = new Set();
const subs = new Set<() => void>();
const set = (next: Set<string>) => {
  now = next;
  for (const s of subs) s();
};

/** Marks `url` as opening until `done` settles. */
export function opening<T>(url: string, done: Promise<T>): Promise<T> {
  set(new Set(now).add(url));
  return done.finally(() => {
    const next = new Set(now);
    next.delete(url);
    set(next);
  });
}

/** The posts opening now. */
export const useOpening = () => useSyncExternalStore((s) => (subs.add(s), () => void subs.delete(s)), () => now);
