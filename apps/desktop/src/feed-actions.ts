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
