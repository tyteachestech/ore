import { allOrNone, change } from "./change";
import type { Notify } from "./util";

type Io<T> = {
  notify: Notify;
  run: (...args: string[]) => Promise<unknown>;
  show: (update: (posts: T[]) => T[]) => void;
};

/** One mark (read, or on Later) set on one post or a selection, with one history step. Kept outside the screen so
 *  mixed selections and their writes can be exercised through the same action as Feed's menus and shortcuts. */
function mark<T extends { url: string }>(post: T | T[], on: boolean, io: Io<T>, m: {
  name: string;
  is: (p: T) => boolean;
  set: (p: T, on: boolean) => T;
  message: (on: boolean, what: string) => string;
  args: (on: boolean) => string[];
}): Promise<boolean> {
  // Posts already in the requested state are not part of this change or its inverse.
  const urls = new Set((Array.isArray(post) ? post : [post]).filter((p) => m.is(p) !== on).map((p) => p.url));
  if (!urls.size) return Promise.resolve(true);
  const field = (url: string) => `feed ${m.name} ${url}`;
  const values = [...urls].map((url) => ({ field: field(url), before: !on, after: on }));
  return change(io.notify, {
    values,
    key: [...urls].map(field),
    message: m.message(on, urls.size > 1 ? ` ${urls.size} posts` : ""),
    show: (v, owned) => {
      const states = new Map(values.filter((value) => !owned || owned.includes(value.field)).map((value) => [value.field, v ? value.after : value.before]));
      io.show((posts) => posts.map((p) => states.has(field(p.url)) ? m.set(p, states.get(field(p.url))!) : p));
    },
    write: (v) => allOrNone([true, false].flatMap((was) => {
      const group = [...urls].filter((_, i) => values[i]!.before === was);
      if (!group.length) return [];
      return [(forward: boolean) => io.run("feed", ...m.args(forward ? on : was), ...group)];
    }), v),
  });
}

export const markFeedRead = <T extends { url: string; read: boolean }>(post: T | T[], on: boolean, io: Io<T>): Promise<boolean> => mark(post, on, io, {
  name: "post",
  is: (p) => p.read,
  set: (p, read) => ({ ...p, read }),
  message: (read, what) => (read ? `Marked${what} read` : `Marked${what} unread`),
  args: (read) => [read ? "read" : "unread"],
});

/** Puts posts on Later, or takes them off (D-new-feed-later). */
export const markFeedLater = <T extends { url: string; later?: boolean }>(post: T | T[], on: boolean, io: Io<T>): Promise<boolean> => mark(post, on, io, {
  name: "later",
  is: (p) => !!p.later,
  set: (p, later) => ({ ...p, later }),
  message: (later, what) => (later ? `Kept${what || " it"} for later` : `Took${what || " it"} off Later`),
  args: (later) => (later ? ["later"] : ["later", "--undo"]),
});

/** One word muted in a feed, or taken off it (D-new-feed-mute): one history step. The step knows only its own
 *  word, as a skill refiled does (`unfile`): shown, undone or put back after a failed save, it adds or takes off
 *  that word in the list as it is then, so a word muted meanwhile stays. Every write saves the list the screen
 *  has at that moment (`words`), never a list remembered from when the step was made. */
export function muteFeedWord(feed: { url: string; title: string }, word: string, on: boolean, io: {
  notify: Notify;
  run: (...args: string[]) => Promise<unknown>;
  /** The feed's muted words as the screen has them now. */
  words: () => string[];
  /** Puts a new list on screen at once: `words` gives it back from then on. */
  show: (update: (words: string[]) => string[]) => void;
  /** Once saved: read the posts again, since which titles a word hides is the library's to say. */
  settled?: () => void;
}): Promise<boolean> {
  const same = (w: string) => w.toLowerCase() === word.toLowerCase();
  // Where a word taken off sat, so Undo puts it back there.
  const at = io.words().findIndex(same);
  const put = (muted: boolean) => io.show((now) => {
    if (!muted) return now.filter((w) => !same(w));
    if (now.some(same)) return now;
    return on || at < 0 ? [...now, word] : [...now.slice(0, at), word, ...now.slice(at)];
  });
  return change(io.notify, {
    message: on ? `Muted “${word}” in ${feed.title}` : `Unmuted “${word}” in ${feed.title}`,
    key: feed.url,
    show: (v) => put(v === on),
    // An empty flag clears the list.
    write: () => io.run("feed", "set", feed.url, ...(io.words().length ? io.words() : [""]).map((w) => `--mute=${w}`)),
    settled: io.settled,
  });
}
