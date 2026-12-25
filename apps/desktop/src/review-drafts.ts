import { change } from "./change";
import { Stale } from "./history";
import type { Kept, Notify } from "./util";

// Quick Quiz and full Review share both stores. A rating can finish after another
// window has changed either entry. Undo Later can also bring a previous exercise
// back. Keep only the versions this session has opened or written for each id.
export function sessionDrafts<T>(store: Kept<T>) {
  const versions = new Map<string, { v: T; at: number }>();
  const remember = (id: string) => {
    const v = store.get(id), at = store.at(id);
    if (v !== undefined && at !== undefined) versions.set(id, { v, at });
    else versions.delete(id);
  };
  const unchanged = (id: string) => {
    const seen = versions.get(id);
    // A storage event reloads even identical entries as new objects.
    return !!seen && seen.at === store.at(id) && JSON.stringify(seen.v) === JSON.stringify(store.get(id));
  };
  // A timer save can leave the same answer with a different elapsed time.
  const answer = (value: T) => JSON.stringify({ ...value, elapsedMs: undefined });
  const owns = (id: string) => {
    store.sync();
    const seen = versions.get(id), current = store.get(id);
    return seen ? current !== undefined && seen.at === store.at(id) && answer(seen.v) === answer(current) : current === undefined;
  };
  return {
    remember, unchanged, owns,
    last: (id: string) => versions.get(id)?.v,
    set(id: string, value: T, at?: number) {
      store.set(id, value, at);
      remember(id);
    },
    restore(id: string, restored: T, notify: Notify, show: (on: boolean, previous: T) => void) {
      // Follow only this step's own writes. Typing here also updates versions,
      // so checking the session's latest version on Undo would lose that edit.
      const before = versions.get(id);
      let expected = before;
      // The timer may advance without an edit. A rewording can keep both
      // the revision and the timestamp, so include the question itself.
      // Taking a hint or checking a miss leaves the response itself alone.
      const response = (v: T) => answer({ ...v, firstTry: undefined, cued: undefined });
      let previous: T;
      const matches = (v: T, at: number) => {
        previous = v;
        return expected?.at === at && response(v) === response(expected.v);
      };
      return change(notify, {
        message: "Restore earlier answer",
        kind: "quiet",
        write: async (on) => {
          if (!before || !store.replace(id, matches, on ? restored : before.v, on ? undefined : before.at))
            throw new Stale("The answer changed. Your latest draft was left alone.");
          remember(id);
          expected = versions.get(id);
          show(on, previous);
        },
      });
    },
    clear(id: string) {
      if (unchanged(id)) store.delete(id);
      versions.delete(id);
    },
  };
}
