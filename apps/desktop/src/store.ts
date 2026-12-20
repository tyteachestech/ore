import { HUNG, writesLanded } from "./reads";

/** One landing rule behind the screens (spec #835, move 6): which answer may land, and what is read again after a
 *  write, by the key of what it shows. Before it each screen kept its own guard (`readGuard`, gone since), so a write from one
 *  screen (the Reader's rename) never stopped another screen's read (the lists) from landing over it.
 *
 *  Keys name what a screen shows: `sources` (both lists), `sources/<id>` (one source's row), `feed` (the Feed's posts and feeds), `questions` (a skill's
 *  questions and numbers; `questions/list` is a question asked, answered or marked, which wakes no other screen), and the
 *  answers other screens still read for themselves, which wake them (`names`, `questions`, `today`). A write to `sources/<id>` also touches
 *  `sources`, as one row is part of the lists. Commands say what they touch in `touches` (packages/cli/src/answers.ts).
 *
 *  The rule: an answer lands only if it is the newest of its reader and no write touching its key started or
 *  settled since it was asked; `unchanged` is stricter, for one field shown as he set it, and also asks that none
 *  was out when it began. A write that settled without failing reads its keys again, once no other write to them is
 *  out: never between an action and an Undo pressed during its save, whose read would show the action standing. A
 *  write that hangs holds that read back only `HUNG` ms. A read dropped for a write it crossed is read again
 *  the same way, even when that write fails. Reopen it if a screen needs a rule this can't say. */
export type Key = string;
type Count = { started: number; settled: number; pending: number };
type Reread = (keys: Key[]) => void;

/** `sources/a` is part of `sources`; a write to all of `sources` also counts as `sources/*`, which a read of one
 *  row counts too (a course's filing reaches every lesson's row). */
const within = (key: Key): Key[] => {
  const at = key.indexOf("/");
  return at < 0 ? [key, `${key}/*`] : [key, key.slice(0, at)];
};
/** What a read of `key` counts: its own writes, and a write to all of what it is part of. */
const counted = (key: Key): Key[] => {
  const at = key.indexOf("/");
  return at < 0 ? [key] : [key, `${key.slice(0, at)}/*`];
};
/** Whether a follower of `key` hears a write to `written`. */
const hears = (key: Key, written: Key) => written === key || within(written).includes(key) || (!written.includes("/") && key.startsWith(`${written}/`));

export function createStore() {
  const counts = new Map<Key, Count>();
  const followers = new Map<Key, Set<Reread>>();
  const owed = new Map<Reread, Set<Key>>();
  const timers = new Map<Reread, ReturnType<typeof setTimeout>>();
  /** Each write still out on a key, and when it started: one out past `HUNG` holds no read back. */
  type Out = { at: number; p: Promise<unknown> };
  const since = new Map<Key, Out[]>();
  const count = (k: Key) => {
    let c = counts.get(k);
    if (!c) counts.set(k, (c = { started: 0, settled: 0, pending: 0 }));
    return c;
  };
  const flush = (reread: Reread) => {
    const keys = owed.get(reread);
    if (!keys) return;
    const out = [...keys].flatMap((k) => since.get(k) ?? []);
    const wait = out.length ? Math.min(...out.map((o) => o.at)) + HUNG - Date.now() : 0;
    clearTimeout(timers.get(reread));
    timers.delete(reread);
    // Held by a write still out: that one reads again when it settles, or this one does once it is `HUNG`.
    if (wait > 0) return void timers.set(reread, setTimeout(() => flush(reread), wait));
    owed.delete(reread);
    reread([...keys]);
  };
  const owe = (written: Key[]) => {
    for (const k of written) for (const [key, set] of followers) if (hears(key, k)) for (const reread of set) {
      const keys = owed.get(reread) ?? new Set();
      keys.add(k);
      owed.set(reread, keys);
    }
    for (const reread of [...owed.keys()]) flush(reread);
  };
  return {
    /** Counts a write against the keys it touches, from when it is asked (before its turn in a queue comes) until
     *  it settles; returns the same promise. `failed()`, asked when it settles, says to read its keys again even
     *  though it failed (an Undo that failed after its action saved: what the screen put back is checked). */
    writing<T>(keys: readonly Key[], p: Promise<T>, failed?: () => boolean): Promise<T> {
      const all = [...new Set(keys.flatMap(within))];
      const out: Out = { at: Date.now(), p };
      for (const k of all) {
        const c = count(k);
        c.started++;
        c.pending++;
        since.set(k, [...(since.get(k) ?? []), out]);
      }
      const settled = (ok: boolean) => {
        for (const k of all) {
          const c = count(k);
          c.settled++;
          c.pending--;
          const left = since.get(k)!;
          left.splice(left.indexOf(out), 1);
          if (!left.length) since.delete(k);
        }
        owe(ok || failed?.() ? [...keys] : []);
      };
      p.then(() => settled(true), () => settled(false));
      return p;
    },
    /** Once no write to these keys is out, or the oldest out has been out `HUNG`: for a screen's first read, which
     *  has nothing on screen yet that a dropped read could leave standing (a skill page opened while an answer made
     *  in the Reader still saves). */
    async landed(asked: readonly Key[], max = HUNG): Promise<void> {
      const keys = [...new Set(asked.flatMap(counted))];
      const until = Date.now() + max;
      // A write asked while it waited (a second mark) is waited for too; one out past `max` no longer holds it, and
      // the whole wait ends `max` after it began, so writes that keep coming never hold a screen empty.
      for (;;) {
        const out = keys.flatMap((k) => since.get(k) ?? []).filter((o) => Date.now() - o.at < max);
        const left = Math.min(until, ...out.map((o) => o.at + max)) - Date.now();
        if (!out.length || left <= 0) return;
        await writesLanded(Promise.allSettled(out.map((o) => o.p)), left);
      }
    },
    /** A reader: each `begin(keys)` starts a read of those keys; `newest` is among this reader's reads. */
    reader() {
      let reads = 0;
      return {
        begin(asked: readonly Key[]) {
          const keys = [...new Set(asked.flatMap(counted))];
          const now = () => keys.map((k) => count(k).started + count(k).settled).join();
          const n = ++reads;
          const at = now();
          const out = keys.some((k) => count(k).pending);
          const newest = () => n === reads;
          let owing = false;
          const lands = () => {
            const ok = newest() && at === now();
            // Dropped for a write it crossed: read again once that write settles, failed or not, or once it has been
            // out `HUNG` (a save that hangs never holds a screen's answer back for good, F2170).
            if (!ok && newest() && !owing) {
              owing = true;
              owe([...asked]);
            }
            return ok;
          };
          return { newest, lands, unchanged: () => !out && at === now() };
        },
      };
    },
    /** `reread(keys)` once a write to `key` (or a part of it) settles: the keys written. */
    follow(key: Key, reread: Reread): () => void {
      const set = followers.get(key) ?? new Set();
      set.add(reread);
      followers.set(key, set);
      return () => {
        set.delete(reread);
        owed.delete(reread);
        clearTimeout(timers.get(reread));
        timers.delete(reread);
      };
    },
  };
}
export type Store = ReturnType<typeof createStore>;

/** The window's one store. */
export const store = createStore();

/** A source's row as a key; no ids is every source. */
export const sourceKeys = (ids?: readonly string[]): Key[] => (ids?.length ? ids.map((id) => `sources/${id}`) : ["sources"]);
/** The sources a list should read again for these keys; undefined is every source. */
export const sourcesOf = (keys: readonly Key[]): string[] | undefined =>
  keys.includes("sources") ? undefined : keys.flatMap((k) => (k.startsWith("sources/") ? [k.slice(8)] : []));
