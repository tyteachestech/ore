import { cachedCatalog } from "@ore/core/catalog";
import { readFileSync } from "node:fs";
import { arrangeFeeds, closePost, unkeepPost, feedView, findFeed, followFeed, FeedSchema, importOpml, keepPreviewVersion, markLater, markRead, openLibrary, openPost, refreshFeeds, restoreFeed, setFeed, teachRunning, unfollowFeed, writeTeachLines } from "@ore/core";
import { startEnrich, startTeach } from "./background.ts";
import type { Command } from "./types.ts";
import { int, need, str, strs, table } from "./util.ts";

const SUBS = ["find", "follow", "import", "unfollow", "restore", "arrange", "set", "read", "unread", "later", "open", "close", "keep", "unkeep", "teach"] as const;

const openedPost = (item: Awaited<ReturnType<typeof openPost>>) => ({ id: item.meta.id, title: item.meta.title, preview: !!item.meta.preview });
export type OpenedPost = ReturnType<typeof openedPost>;
const keptPost = (previewVersion?: string) => ({ kept: !!previewVersion, previewVersion });
const releasedPost = (preview: boolean) => ({ preview });
const feedData = (view: ReturnType<typeof feedView>, refreshed: Awaited<ReturnType<typeof refreshFeeds>> | undefined, teaching: boolean) =>
  ({ ...view, ...(refreshed ? { failed: refreshed.failed } : {}), ...(teaching ? { teaching: true } : {}) });
export type FeedData = ReturnType<typeof feedData>;
export type KeptPost = ReturnType<typeof keptPost>;
export type ReleasedPost = ReturnType<typeof releasedPost>;

export const feedCommands: Record<string, Command> = {
  feed: {
    usage: `[--refresh | --cached] | find <url> | follow <url> [--skill s] | import <file.opml> [--skill s] | unfollow <feed> | restore '<feed json>' --at N | arrange '["<feed url>",…]' | set <feed> [--name n] [--skill s] [--mute word] | read|unread <post url>… | later [--undo] <post url>… | open <post url> | close <item> | keep|unkeep <item> [--if-doc <previewVersion>] | teach   the Feed: posts of the last 14 days from the feeds he follows (--refresh fetches them first). A post opened is a preview, kept as a source once he highlights or writes in it, or by keep; close drops it otherwise, except after Undo while Redo still needs it. import follows every feed another reader's OPML export lists, under the names it gives them (RSSHub routes are read from the site's own feed, or skipped with why). later keeps a post in the Feed past the 14 days until he keeps it or takes it off (--undo). set --mute (repeat it; "" clears) leaves out that feed's posts whose title holds the word or phrase. teach asks the AI, in one call, for a line on what each unread post would teach him (a refresh on the Mac starts it in the background)`,
    options: { "if-doc": { type: "string" }, cached: { type: "boolean" }, refresh: { type: "boolean" }, skill: { type: "string", multiple: true }, name: { type: "string" }, at: { type: "string" }, undo: { type: "boolean" }, mute: { type: "string", multiple: true }, run: { type: "string" } },
    async run([sub, ...args], f) {
      const lib = openLibrary();
      if (f.cached && (sub || f.refresh)) throw new Error("use --cached by itself to read the saved Feed");
      if (sub && !(SUBS as readonly string[]).includes(sub)) throw new Error(`unknown subcommand "${sub}" (${SUBS.join("|")})`);
      if (sub === "find") {
        const found = await findFeed(need(args[0], "<url>"));
        return { data: found, text: `${found.title}: ${found.posts} posts${found.newest ? `, newest ${found.newest.slice(0, 10)}` : ""}\n  ${found.url}` };
      }
      if (sub === "follow") {
        const r = await followFeed(lib, need(args[0], "<url>"), { skills: strs(f.skill) });
        await refreshFeeds(lib, [r.feed.url]);
        const teaching = (await startTeach(lib)) !== "skipped";
        return { data: { ...r, ...(teaching ? { teaching } : {}) }, text: `${r.already ? "Already following" : "Following"} ${r.feed.title}: ${r.found.posts} posts${r.found.newest ? `, newest ${r.found.newest.slice(0, 10)}` : ""}` };
      }
      if (sub === "import") {
        const r = await importOpml(lib, readFileSync(need(args[0], "<file.opml>"), "utf8"), { skills: strs(f.skill) });
        if (r.followed.length) await refreshFeeds(lib, r.followed.map((x) => x.url));
        const teaching = (await startTeach(lib)) !== "skipped";
        const lines = [`Following ${r.followed.length} feed${r.followed.length === 1 ? "" : "s"}${r.already.length ? `; ${r.already.length} already followed` : ""}`, ...r.skipped.map((s) => `  Skipped ${s.title}: ${s.reason}`)];
        return { data: { ...r, ...(teaching ? { teaching } : {}) }, text: lines.join("\n") };
      }
      if (sub === "unfollow") {
        const r = await unfollowFeed(lib, need(args[0], "<feed>"));
        return { data: r, text: `Unfollowed ${r.feed.title}` };
      }
      if (sub === "restore") {
        const feed = FeedSchema.parse(JSON.parse(need(args[0], "<feed json>")));
        const feeds = await restoreFeed(lib, feed, int(f.at, "at") ?? 0);
        return { data: feeds, text: `Following ${feed.title} again` };
      }
      if (sub === "arrange") {
        const order = JSON.parse(need(args[0], "<order>")) as unknown;
        if (!Array.isArray(order) || !order.every((u) => typeof u === "string")) throw new Error("give the feeds as a JSON list of their links");
        return { data: await arrangeFeeds(lib, order), text: "Arranged" };
      }
      if (sub === "set") {
        const feed = await setFeed(lib, need(args[0], "<feed>"), { title: str(f.name), skills: f.skill === undefined ? undefined : strs(f.skill), mute: f.mute === undefined ? undefined : [f.mute].flat().map(String) });
        return { data: feed, text: `${feed.title}: skills ${feed.skills.join(", ") || "none"}${feed.mute ? `; muted ${feed.mute.join(", ")}` : ""}` };
      }
      if (sub === "read" || sub === "unread") {
        markRead(lib, need(args.length ? args : undefined, "<post url>"), sub === "read");
        return { data: { marked: args.length }, text: `Marked ${args.length} ${sub}` };
      }
      if (sub === "later") {
        markLater(lib, need(args.length ? args : undefined, "<post url>"), !f.undo);
        return { data: { marked: args.length }, text: f.undo ? `Took ${args.length} off Later` : `Kept ${args.length} for later` };
      }
      if (sub === "open") {
        const item = await openPost(lib, need(args[0], "<post url>"));
        return { data: openedPost(item), text: `${item.meta.preview ? "Reading" : "Already a source"}: ${item.meta.title} (${item.meta.id})` };
      }
      if (sub === "close") {
        const r = await closePost(lib, need(args[0], "<item>"));
        return { data: { result: r }, text: r === "kept" ? "Kept as a source" : r === "source" ? "Already a source" : "Not saved" };
      }
      if (sub === "keep" || sub === "unkeep") {
        const expected = str(f["if-doc"]);
        if (expected !== undefined && !/^[0-9a-f]{64}$/.test(expected)) throw new Error("--if-doc needs the previewVersion from the save.");
        if (sub === "keep") {
          const kept = await keepPreviewVersion(lib, need(args[0], "<item>"), expected);
          if (kept) startEnrich(lib, args[0]!);
          return { data: keptPost(kept), text: kept ? "Kept as a source" : expected ? "Left as it is" : "Already a source" };
        }
        const r = await unkeepPost(lib, need(args[0], "<item>"), expected);
        return { data: releasedPost(r), text: r ? "Not saved again: nothing of yours is in it" : "Left as it is" };
      }
      if (sub === "teach") {
        // --run: the mark a refresh claimed for this run (background.ts). By hand it claims its own, or waits its turn.
        const r = await writeTeachLines(lib, { run: str(f.run) });
        return { data: r, text: r.busy ? "Another run is writing the lines; try again when it is done" : r.asked ? `Wrote a line for ${r.written} of ${r.asked} posts` : "Every unread post has been asked about" };
      }
      const refreshed = f.refresh ? await refreshFeeds(lib) : undefined;
      // The lines come a moment after the posts: the answer says a run is writing them (started here, or by a
      // follow, an import or another refresh), so the app reads again for them.
      const teaching = (refreshed ? (await startTeach(lib)) !== "skipped" : false) || (!process.env.ORE_NO_ENRICH && teachRunning(lib));
      const rows = f.cached ? cachedCatalog(lib) : undefined;
      if (rows === null) return { data: null, text: "No saved list yet." };
      const view = feedView(lib, new Date(), false, rows);
      const text = !view.feeds.length
        ? "Not following anything yet. `ore feed follow <url>` follows a blog, newsletter or YouTube channel."
        : view.posts.length
          ? table(view.posts.map((p) => [p.read ? " " : "•", p.later ? "later" : "", (p.published ?? "").slice(0, 10), p.feed_title, p.title]))
          : "No posts in the last 14 days.";
      return { data: feedData(view, refreshed, teaching), text };
    },
  },
};
