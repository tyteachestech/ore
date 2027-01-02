import { afterEach, describe, expect, test } from "bun:test";
import { appendFileSync, cpSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { readProbe } from "./helpers/read-probe.ts";
import { basename, dirname, join } from "node:path";
import { addHighlight, findAnnotation, reviseAnnotation } from "../src/annotations.ts";
import { cachedCatalog, listedItem, sourceCatalog } from "../src/catalog.ts";
import { cleanDate } from "../src/ingest/check.ts";
import { feedName, arrangeFeeds, clearPreviews, closePost, unkeepPost, feedView, findFeed, followFeed, importOpml, listFeeds, markLater, markRead, openPost, parseFeed, refreshFeeds, restoreFeed, setFeed, unfollowFeed } from "../src/feeds.ts";
import { addSource, linkKey } from "../src/ingest/index.ts";
import { allItems, createItem, findItem, keepPreview, listItems, updateItemMeta } from "../src/items.ts";
import { readNotes, setNotes } from "../src/notes.ts";
import { paths } from "../src/library.ts";
import { archiveSkill } from "../src/skills.ts";
import { withLock } from "../src/lock.ts";
import { tempLibrary } from "./helpers.ts";

const day = 86400_000;
const ago = (d: number) => new Date(Date.now() - d * day).toUTCString();
const iso = (d: number) => new Date(Date.now() - d * day).toISOString();

const ATOM = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/">
  <title>Simon Willison's Weblog</title>
  <link href="https://simonwillison.net/" rel="alternate"/>
  <link href="https://simonwillison.net/atom/everything/" rel="self"/>
  <entry><title>Prompt injection &amp; you</title><link href="https://simonwillison.net/2026/Nov/1/injection/" rel="alternate"/>
    <published>${iso(1)}</published><author><name>Simon Willison</name></author>
    <content type="html">&lt;p&gt;Hello &lt;img src="/static/a.png"&gt;&lt;/p&gt;</content></entry>
  <entry><title>Older</title><link href="https://simonwillison.net/2026/Oct/1/old/" rel="alternate"/><published>${iso(30)}</published></entry>
</feed>`;

const RSS = `<?xml version="1.0"?><rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/"><channel>
  <title>How I AI</title><link>https://howiai.example.com</link>
  <item><title><![CDATA[Claire on agents]]></title><link>https://howiai.example.com/p/agents</link><pubDate>${ago(2)}</pubDate><dc:creator>Claire Vo</dc:creator>
    <enclosure url="https://cdn.example.com/cover.jpg" type="image/jpeg"/></item>
  <item><title>Newest</title><link>https://howiai.example.com/p/newest</link><pubDate>${ago(0.5)}</pubDate></item>
</channel></rss>`;

const YOUTUBE = `<?xml version="1.0" encoding="UTF-8"?><feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/" xmlns="http://www.w3.org/2005/Atom">
 <title>How I AI</title><link rel="alternate" href="https://www.youtube.com/channel/UC123"/>
 <entry><title>Episode 40</title><link rel="alternate" href="https://www.youtube.com/watch?v=abc123"/><author><name>How I AI</name></author><published>${iso(3)}</published>
  <media:group><media:title>Episode 40</media:title><media:thumbnail url="https://i1.ytimg.com/vi/abc123/hqdefault.jpg" width="480" height="360"/></media:group></entry>
</feed>`;

const ARTICLE = (t: string) => `<html><head><title>${t}</title></head><body><article><h1>${t}</h1>${`<p>${t} is a post with enough words in it to read as an article and not a stub page.</p>`.repeat(8)}</article></body></html>`;

/** The feeds as followed a month ago: a new follow lists its newest posts whatever their age (D391). */
const settled = (lib: Parameters<typeof listFeeds>[0], days = 30) => {
  const file = join(lib.root, "feeds.yaml");
  writeFileSync(file, readFileSync(file, "utf8").replace(/followed_at: .*/g, `followed_at: "${iso(days)}"`));
};

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

/** A small web: blogs, their feeds and posts; `down` hosts don't answer, `swap` pages answer something else. */
function serve(down = new Set<string>(), swap: Record<string, [string, string]> = {}) {
  const pages: Record<string, [string, string]> = {
    "https://simonwillison.net/": [`<html><head><link rel="alternate" type="application/atom+xml" title="Atom" href="/atom/everything/"></head><body>Blog</body></html>`, "text/html"],
    "https://simonwillison.net/atom/everything/": [ATOM, "application/atom+xml"],
    "https://howiai.example.com/": [`<html><body>No feed link here</body></html>`, "text/html"],
    "https://howiai.example.com/feed": [RSS, "application/rss+xml"],
    "https://nofeed.example.com/": ["<html><body>Just a page</body></html>", "text/html"],
    // A Wikipedia article names the wiki's feed of recent edits, which answers.
    "https://en.wikipedia.org/wiki/Spaced_repetition": [readFileSync(join(import.meta.dir, "fixtures/intake/web/wikipedia.html"), "utf8"), "text/html"],
    "https://en.wikipedia.org/w/index.php?title=Special:RecentChanges&feed=atom": [ATOM, "application/atom+xml"],
    ...swap,
  };
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = String(input);
    if (down.has(new URL(url).host)) throw new TypeError("fetch failed");
    const hit = pages[url];
    if (hit) return new Response(hit[0], { headers: { "content-type": hit[1] } });
    if (/\/(p|20\d\d)\//.test(url)) return new Response(ARTICLE(url.split("/").filter(Boolean).pop()!), { headers: { "content-type": "text/html" } });
    return new Response("not found", { status: 404 });
  }) as typeof fetch;
}

describe("reading feeds", () => {
  test("Atom: title, site, posts newest first with link, author, date and an image from the content", async () => {
    const f = await parseFeed(ATOM, "https://simonwillison.net/atom/everything/");
    expect(f.title).toBe("Simon Willison's Weblog");
    expect(f.site).toBe("https://simonwillison.net/");
    expect(f.posts.map((p) => p.title)).toEqual(["Prompt injection & you", "Older"]);
    expect(f.posts[0]).toMatchObject({ url: "https://simonwillison.net/2026/Nov/1/injection/", author: "Simon Willison", image: "https://simonwillison.net/static/a.png" });
  });

  test("RSS 2.0: CDATA titles, dc:creator, enclosure images, sorted by date", async () => {
    const f = await parseFeed(RSS, "https://howiai.example.com/feed");
    expect(f.posts.map((p) => p.title)).toEqual(["Newest", "Claire on agents"]);
    expect(f.posts[1]).toMatchObject({ author: "Claire Vo", image: "https://cdn.example.com/cover.jpg" });
  });

  test("a YouTube channel's feed gives each video's link and thumbnail", async () => {
    const f = await parseFeed(YOUTUBE, "https://www.youtube.com/feeds/videos.xml?channel_id=UC123");
    expect(f.posts[0]).toMatchObject({ url: "https://www.youtube.com/watch?v=abc123", title: "Episode 40", image: "https://i1.ytimg.com/vi/abc123/hqdefault.jpg" });
  });

  test("finds the feed a page names, then the usual places; none says what to do for email-only newsletters", async () => {
    serve();
    expect((await findFeed("https://simonwillison.net/")).url).toBe("https://simonwillison.net/atom/everything/");
    expect((await findFeed("https://simonwillison.net/atom/everything/")).title).toBe("Simon Willison's Weblog");
    expect((await findFeed("https://howiai.example.com/")).url).toBe("https://howiai.example.com/feed");
    expect(findFeed("https://nofeed.example.com/")).rejects.toThrow(/kill-the-newsletter/);
  });

  test("a wiki article has nothing to follow: the feed it names lists the wiki's edits, not posts", async () => {
    serve();
    await expect(findFeed("https://en.wikipedia.org/wiki/Spaced_repetition")).rejects.toThrow("a wiki's feeds list its edits");
  });

  test("a book's page has nothing to follow: the catalog entry it names lists the book's files, not posts (month rehearsal, course M39)", async () => {
    serve(new Set(), {
      "https://books.example.com/ebooks/7": [`<html><head><link rel="alternate nofollow" type="application/atom+xml;profile=opds-catalog" title="OPDS feed" href="/ebooks/7.opds"></head><body>How We Think</body></html>`, "text/html"],
      "https://books.example.com/ebooks/7.opds": [ATOM, "application/atom+xml"],
    });
    await expect(findFeed("https://books.example.com/ebooks/7")).rejects.toThrow("Found no feed");
  });
});

describe("which feed a site's address follows", () => {
  const PAGE = (body: string, head = "") => [`<html><head>${head}</head><body>${body}</body></html>`, "text/html"] as [string, string];
  const LINK = (href: string) => `<link rel="alternate" type="application/rss+xml" href="${href}">`;
  const ago = (days: number) => new Date(Date.now() - days * 86400_000).toUTCString();
  const FEED = (title: string, days = 3, item = "<link>https://a.example.com/p/one</link>") => [`<rss version="2.0"><channel><title>${title}</title><link>https://a.example.com</link><item><title>One</title>${item}<pubDate>${ago(days)}</pubDate></item></channel></rss>`, "application/rss+xml"] as [string, string];

  test("the posts, not the comments or a feed left behind years ago, when the page names several", async () => {
    serve(new Set(), {
      "https://a.example.com/": PAGE("", LINK("/comments/feed") + LINK("/old.xml") + LINK("/posts.xml") + LINK("/jobs.xml")),
      "https://a.example.com/comments/feed": FEED("Comments on: A"),
      "https://a.example.com/old.xml": FEED("A", 4000),
      "https://a.example.com/posts.xml": FEED("A"),
    });
    expect((await findFeed("https://a.example.com/")).url).toBe("https://a.example.com/posts.xml");
  });

  test("a blog gone quiet for some months is followed, not the news of the site it is on", async () => {
    serve(new Set(), {
      "https://uni.example.com/~ada/blog": PAGE("", LINK("/~ada/blog.xml")),
      "https://uni.example.com/~ada/blog.xml": FEED("Ada's blog", 240),
      "https://uni.example.com/feed": FEED("University news"),
    });
    expect((await findFeed("https://uni.example.com/~ada/blog")).title).toBe("Ada's blog");
  });

  test("the RSS link a page shows its readers, and the place under the page he gave", async () => {
    serve(new Set(), {
      "https://a.example.com/": PAGE(`<a href="/essays/rss.xml">RSS</a>`),
      "https://a.example.com/essays/rss.xml": FEED("A"),
      "https://b.example.com/blog": PAGE("No link"),
      "https://b.example.com/blog/rss.xml": FEED("B"),
      "https://b.example.com/feed": FEED("The shop"),
    });
    expect((await findFeed("https://a.example.com/")).url).toBe("https://a.example.com/essays/rss.xml");
    expect((await findFeed("https://b.example.com/blog")).url).toBe("https://b.example.com/blog/rss.xml");
  });

  test("a podcast from its Apple Podcasts page, or from its own site that only links one", async () => {
    serve(new Set(), {
      "https://itunes.apple.com/lookup?id=42": [JSON.stringify({ results: [{ feedUrl: "https://host.example.com/show" }] }), "application/json"],
      "https://host.example.com/show": FEED("The Show", 3, `<enclosure url="https://host.example.com/one.mp3" type="audio/mpeg" length="1"/>`),
      "https://show.example.com/": PAGE(`<a href="https://podcasts.apple.com/us/podcast/the-show/id42">Apple</a>`),
    });
    expect(await findFeed("https://podcasts.apple.com/us/podcast/the-show/id42")).toMatchObject({ url: "https://host.example.com/show", title: "The Show", posts: 1 });
    expect((await findFeed("https://show.example.com/")).url).toBe("https://host.example.com/show");
  });

  test("a feed is named as its site is, without the tagline or the word RSS", () => {
    expect(feedName("Articles on Smashing Magazine — For Web Designers And Developers", "https://www.smashingmagazine.com")).toBe("Smashing Magazine");
    expect(feedName("Aeon | a world of ideas", "https://aeon.co")).toBe("Aeon");
    expect(feedName("Simon Willison's Weblog", "https://simonwillison.net")).toBe("Simon Willison's Weblog");
  });

  test("a post's picture address and summary come unescaped, and an empty summary is dropped", async () => {
    const f = await parseFeed(FEED("A", 3, `<link>https://a.example.com/p/one</link><description><![CDATA[<img src="https://a.example.com/i.png?w=1&#038;h=2">...]]></description>`)[0], "https://a.example.com/feed");
    expect(f.posts[0]!.image).toBe("https://a.example.com/i.png?w=1&h=2");
    expect(f.posts[0]!.summary).toBeUndefined();
  });
});

test("a YouTube channel's feed is tried again when YouTube's feed server stumbles, and says how many posts it has", async () => {
  let n = 0;
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = String(input);
    if (url === "https://www.youtube.com/@howiai") return new Response(`<html><head><link rel="alternate" type="application/rss+xml" title="RSS" href="https://www.youtube.com/feeds/videos.xml?channel_id=UC123"></head></html>`, { headers: { "content-type": "text/html" } });
    if (url.startsWith("https://www.youtube.com/feeds/")) return ++n < 2 ? new Response("nope", { status: 404 }) : new Response(YOUTUBE, { headers: { "content-type": "application/atom+xml" } });
    return new Response("not found", { status: 404 });
  }) as typeof fetch;
  const f = await findFeed("https://www.youtube.com/@howiai");
  expect(f).toMatchObject({ title: "How I AI", posts: 1 });
  expect(f.newest).toBe(YOUTUBE.match(/<published>(.*?)</)![1]!);
  expect(n).toBe(2);
});

test("keep.md's X feeds are tried a third time: its lookup of a real account answers 404 at random (F1221)", async () => {
  let n = 0;
  globalThis.fetch = (async () => (++n < 3 ? new Response("X profile not found.", { status: 404 }) : new Response(RSS, { headers: { "content-type": "application/rss+xml" } }))) as unknown as typeof fetch;
  const lib = await tempLibrary();
  await followFeed(lib, "https://keep.md/api/x-rss/someone.xml?content=articles");
  expect(n).toBe(3);
});

test("a feed that read fine and then fails keeps quiet for a day; one that never read says so at once (F1221)", async () => {
  const lib = await tempLibrary();
  const url = "https://blog.example.com/feed.xml";
  globalThis.fetch = (async () => new Response(RSS, { headers: { "content-type": "application/rss+xml" } })) as unknown as typeof fetch;
  await followFeed(lib, url);
  await refreshFeeds(lib);
  const posts = feedView(lib).posts.length;
  globalThis.fetch = (async () => new Response("no", { status: 404 })) as unknown as typeof fetch;
  const r = await refreshFeeds(lib);
  // The check itself still says what failed (`ore feed`), and the posts stay.
  expect(r.failed).toHaveLength(1);
  expect(feedView(lib).feeds[0]!.error).toBeUndefined();
  expect(feedView(lib).posts).toHaveLength(posts);
  // Still failing on a later check: the day counts from the first failure.
  await refreshFeeds(lib);
  expect(feedView(lib).feeds[0]!.error).toBeUndefined();
  expect(feedView(lib, new Date(Date.now() + 25 * 3600_000)).feeds[0]!.error).toContain("HTTP 404");
  // It reads again, then fails again: a new day.
  globalThis.fetch = (async () => new Response(RSS, { headers: { "content-type": "application/rss+xml" } })) as unknown as typeof fetch;
  await refreshFeeds(lib);
  expect(feedView(lib, new Date(Date.now() + 25 * 3600_000)).feeds[0]!.error).toBeUndefined();
});

describe("the Feed", () => {
  test("follow, order, unfollow and Undo; following twice keeps one", async () => {
    serve();
    const lib = await tempLibrary();
    await followFeed(lib, "https://simonwillison.net/", { skills: ["ai"] });
    await followFeed(lib, "https://howiai.example.com/");
    expect((await followFeed(lib, "https://simonwillison.net/atom/everything/")).already).toBe(true);
    expect(listFeeds(lib).map((f) => f.title)).toEqual(["Simon Willison's Weblog", "How I AI"]);
    await arrangeFeeds(lib, ["https://howiai.example.com/feed", "https://simonwillison.net/atom/everything/"]);
    expect(listFeeds(lib)[0]!.title).toBe("How I AI");
    const gone = await unfollowFeed(lib, "How I AI");
    expect(listFeeds(lib).length).toBe(1);
    await restoreFeed(lib, gone.feed, gone.at);
    expect(listFeeds(lib).map((f) => f.title)).toEqual(["How I AI", "Simon Willison's Weblog"]);
  });

  test("posts of the last 14 days, newest first; read marks hold across views and can be undone", async () => {
    serve();
    const lib = await tempLibrary();
    await followFeed(lib, "https://simonwillison.net/");
    await followFeed(lib, "https://howiai.example.com/");
    settled(lib);
    await refreshFeeds(lib);
    const v = feedView(lib);
    expect(v.posts.map((p) => p.title)).toEqual(["Newest", "Prompt injection & you", "Claire on agents"]);
    expect(v.posts.every((p) => !p.read)).toBe(true);
    expect(v.kept).toBe(0);
    markRead(lib, ["https://howiai.example.com/p/newest"]);
    expect(feedView(lib).posts[0]!.read).toBe(true);
    markRead(lib, ["https://howiai.example.com/p/newest"], false);
    expect(feedView(lib).posts[0]!.read).toBe(false);
  });

  test("a feed that stops answering keeps its posts and says why", async () => {
    serve();
    const lib = await tempLibrary();
    await followFeed(lib, "https://simonwillison.net/");
    settled(lib);
    await refreshFeeds(lib);
    serve(new Set(["simonwillison.net"]));
    const r = await refreshFeeds(lib);
    expect(r.failed[0]!.error).toMatch(/Couldn’t reach simonwillison.net/);
    // Quiet for a day (it read fine before), then said.
    expect(feedView(lib).feeds[0]!.error).toBeUndefined();
    const v = feedView(lib, new Date(Date.now() + 25 * 3600_000));
    expect(v.feeds[0]!.error).toMatch(/Couldn’t reach/);
    expect(v.posts.length).toBe(1);
  });

  // Codex sweep 10, OFF-1: a download cut off partway parsed as a feed with no posts, and refresh put that in place of them.
  test("a feed cut off partway keeps its last posts and says why (F366)", async () => {
    serve();
    const lib = await tempLibrary();
    await followFeed(lib, "https://howiai.example.com/");
    await refreshFeeds(lib);
    expect(feedView(lib).posts.length).toBe(2);
    const cut = readFileSync(join(import.meta.dir, "fixtures/feeds/truncated.xml"), "utf8");
    serve(new Set(), { "https://howiai.example.com/feed": [cut, "application/rss+xml"] });
    const r = await refreshFeeds(lib);
    expect(r.failed[0]?.error).toMatch(/howiai.example.com sent a feed that stops partway/);
    const v = feedView(lib, new Date(Date.now() + 25 * 3600_000));
    expect(v.feeds[0]!.error).toMatch(/stops partway/);
    expect(v.posts.map((p) => p.title)).toEqual(["Newest", "Claire on agents"]);
    // Cut off mid-tag, or with the channel closed and the feed not: the same.
    for (const body of [RSS.slice(0, -20), RSS.replace("</rss>", "")]) {
      serve(new Set(), { "https://howiai.example.com/feed": [body, "application/rss+xml"] });
      expect((await refreshFeeds(lib)).failed.length).toBe(1);
    }
    // A whole feed with no posts in it is no error: the feed has none.
    serve(new Set(), { "https://howiai.example.com/feed": [`<?xml version="1.0"?><rss version="2.0"><channel><title>How I AI</title></channel></rss>\n<!-- cached -->\n`, "application/rss+xml"] });
    expect((await refreshFeeds(lib)).failed).toEqual([]);
    expect(feedView(lib).posts).toEqual([]);
  });

  test("a whole feed with something after its end, a script or NULs, is read, not called cut off (review of #443)", async () => {
    const whole = await parseFeed(RSS, "https://howiai.example.com/feed");
    for (const tail of ["\n<script>track('feed')</script>\n", "\0\0\0\0", "<br />\n<b>Notice</b>: Undefined index in feed.php"])
      expect(await parseFeed(RSS + tail, "https://howiai.example.com/feed")).toEqual(whole);
  });

  // Codex sweep 10, OFF-2: 30 copies of one post used up the 30 a feed keeps, so the next post never showed.
  test("repeated items don't use up a feed's posts (F367)", async () => {
    const xml = readFileSync(join(import.meta.dir, "fixtures/feeds/duplicates.xml"), "utf8").replaceAll("__DATE__", ago(1));
    serve(new Set(), { "https://howiai.example.com/feed": [xml, "application/rss+xml"] });
    expect((await findFeed("https://howiai.example.com/feed")).posts).toBe(2);
    const lib = await tempLibrary();
    await followFeed(lib, "https://howiai.example.com/");
    await refreshFeeds(lib);
    expect(feedView(lib).posts.map((p) => p.url).sort()).toEqual(["https://offline.example/post-1", "https://offline.example/post-2"]);
  });
});

describe("Later: a post he wants to read when he has the time (D385)", () => {
  const POST = "https://simonwillison.net/2026/Nov/1/injection/";
  const GONE = `<?xml version="1.0" encoding="utf-8"?><feed xmlns="http://www.w3.org/2005/Atom"><title>Simon Willison's Weblog</title><link href="https://simonwillison.net/" rel="alternate"/></feed>`;
  const followed = async () => {
    serve();
    const lib = await tempLibrary();
    await followFeed(lib, "https://simonwillison.net/", { skills: ["ai"] });
    settled(lib);
    await refreshFeeds(lib);
    return lib;
  };
  const later = (lib: Parameters<typeof feedView>[0], now?: Date) => feedView(lib, now).posts.filter((p) => p.later).map((p) => p.url);

  test("cached Feed reuses saved links and previews while an archived article is unavailable", async () => {
    const lib = await followed();
    const extra = await createItem(lib, { type: "markdown", title: "Other", body: "A different subject." });
    const preview = await openPost(lib, POST);
    const feed = (cached = false) => readProbe(lib, `
      const { feedCommands } = await import(core + "../../cli/src/cmd-feed.ts");
      active = true;
      const result = (await feedCommands.feed.run([], { cached: ${cached} })).data;
    `);
    expect(feed().result.posts).toMatchObject([{ preview: preview.meta.id }]);
    const cached = feed(true);
    expect(cached.result.posts).toMatchObject([{ preview: preview.meta.id }]);
    expect(cached.reads).not.toContain(extra.docPath);
    expect(cached.checks.filter((p) => p.startsWith(paths.items(lib)))).toEqual([]);
    await keepPreview(lib, preview.meta.id);
    await updateItemMeta(lib, preview.meta.id, (m) => ({ ...m, archived_at: iso(0) }));
    const kept = feed();
    expect(kept.result.posts).toEqual([]);
    expect(kept.reads.filter((p) => p.endsWith("/doc.md"))).toEqual([preview.docPath]);
    renameSync(preview.docPath, join(preview.dir, ".doc.md.icloud"));
    expect(feed().result.kept).toBe(1);
    expect(feed(true).result.posts).toEqual([]);
  });

  // F2102
  for (const scope of ["folder", "document"]) test(`offline Feed keeps a saved Finder copy ahead of its preview during a download (${scope})`, async () => {
    const lib = await followed();
    serve(new Set(["simonwillison.net"]));
    const item = await createItem(lib, { type: "article", title: "Learn", body: "A thought.", url: POST });
    const mark = addHighlight(item, { exact: item.body, intent: "question" });
    const id = item.meta.id, saved = item.dir + " copy";
    cpSync(item.dir, saved, { recursive: true });
    await updateItemMeta(lib, id, m => ({ ...m, preview: m.captured_at }));
    const marker = join(saved, ".doc.md.icloud");
    writeFileSync(marker, "");
    const warning = `Download “${basename(saved)}” in Finder`;
    expect(sourceCatalog(lib)[0]?.unavailable).toContain(warning);
    expect(cachedCatalog(lib)?.[0]?.unavailable).toContain(warning);
    rmSync(marker);
    const path = scope === "folder" ? saved : join(saved, "doc.md");
    const offline = join(dirname(path), "." + basename(path) + ".icloud");
    renameSync(path, offline);
    for (let run = 0; run < 2; run++) {
      expect(feedView(lib)).toMatchObject({ kept: 1, posts: [] });
      expect(feedView(lib, new Date(), false, cachedCatalog(lib)!)).toMatchObject({ kept: 1, posts: [] });
      expect(() => listedItem(lib, id)).toThrow(warning);
      expect(() => findItem(lib, id)).toThrow(warning);
      expect(() => findAnnotation(lib, mark.id)).toThrow(warning);
    }
    renameSync(offline, path);
    expect(findAnnotation(lib, mark.id).item.dir).toBe(saved);
    expect(sourceCatalog(lib)[0]?.unavailable).toBeUndefined();
  });

  // F2089
  test("a pending duplicate keeps its warning while cached Feed and other titles update", async () => {
    const lib = await followed();
    const preview = await openPost(lib, POST);
    const map = await createItem(lib, { type: "article", title: "Map", body: "Read the key." });
    const roads = await createItem(lib, { type: "article", title: "Roads", body: "A journey." });
    cpSync(map.dir, map.dir + " copy", { recursive: true });
    expect(feedView(lib).posts).toMatchObject([{ preview: preview.meta.id }]);
    const pending = join(map.dir, ".doc.md.icloud");
    writeFileSync(pending, "");
    await keepPreview(lib, preview.meta.id);
    await updateItemMeta(lib, roads.meta.id, m => ({ ...m, title: "Lanes" }));
    const cached = () => readProbe(lib, `
      const { feedCommands } = await import(core + "../../cli/src/cmd-feed.ts");
      const { itemCommands } = await import(core + "../../cli/src/cmd-items.ts");
      active = true;
      const { data: feed } = await feedCommands.feed.run([], { cached: true });
      const { data: list } = await itemCommands.ls.run([], { all: true, cached: true });
      const result = { feed, byId: Object.fromEntries(list.items.map(i => [i.id, i])) };
    `);
    for (const archived of [false, true]) {
      if (archived) await updateItemMeta(lib, preview.meta.id, m => ({ ...m, archived_at: iso(0), title: "Saved" }));
      expect(feedView(lib)).toMatchObject({ kept: 1, posts: [] });
      const { result, reads, checks } = cached();
      expect(result.feed).toMatchObject({ kept: 1, posts: [] });
      expect(result.byId[map.meta.id].unavailable).toMatch(/Download.*map-.*Finder/);
      expect(result.byId[roads.meta.id].title).toBe("Lanes");
      expect(result.byId[preview.meta.id].title).toBe(archived ? "Saved" : preview.meta.title);
      expect(!!result.byId[preview.meta.id].archived_at).toBe(archived);
      expect([...reads, ...checks].filter(p => p.startsWith(paths.items(lib)))).toEqual([]);
    }
    rmSync(pending);
    expect(feedView(lib).posts).toEqual([]);
    expect(cached().result.byId[map.meta.id].unavailable).toBeUndefined();
  });

  test("a cold Feed excludes an archived source with its highlight log still downloading (F1725)", async () => {
    const lib = await followed();
    const item = await createItem(lib, { type: "article", title: "Saved post", body: "Keep this.", url: POST });
    await updateItemMeta(lib, item.meta.id, (m) => ({ ...m, archived_at: iso(0) }));
    const waiting = join(item.dir, ".annotations.mac.jsonl.icloud");
    writeFileSync(waiting, "");
    rmSync(paths.index(lib), { force: true });
    expect(feedView(lib)).toMatchObject({ kept: 1, posts: [] });
    expect(cachedCatalog(lib)).toMatchObject([{ meta: { id: item.meta.id, url: POST }, unavailable: expect.stringMatching(/iCloud/) }]);
    await updateItemMeta(lib, item.meta.id, (m) => ({ ...m, title: "Renamed while waiting", archived_at: undefined }));
    expect(sourceCatalog(lib)[0]?.meta).toMatchObject({ title: "Renamed while waiting" });
    expect(cachedCatalog(lib)?.[0]?.meta.archived_at).toBeUndefined();
    renameSync(waiting, join(item.dir, "annotations.mac.jsonl"));
    expect(sourceCatalog(lib)[0]?.unavailable).toBeUndefined();
    expect(feedView(lib).posts).toEqual([]);
  });

  test("a post is put on Later and taken off; a link that is no post is refused", async () => {
    const lib = await followed();
    expect(later(lib)).toEqual([]);
    markLater(lib, [POST]);
    expect(later(lib)).toEqual([POST]);
    markLater(lib, [POST], false);
    expect(later(lib)).toEqual([]);
    expect(feedView(lib).posts.map((p) => p.url)).toEqual([POST]);
    expect(() => markLater(lib, [POST, "https://example.com/not-a-post"])).toThrow(/not a post/);
    expect(later(lib)).toEqual([]); // nothing marked when one link is refused
  });

  test("a Later post stays past the 14 days and after its feed stops listing it; the others leave", async () => {
    const lib = await followed();
    markLater(lib, [POST]);
    const inAMonth = new Date(Date.now() + 30 * day);
    expect(feedView(lib, inAMonth).posts.map((p) => [p.url, p.later, p.feed_title])).toEqual([[POST, true, "Simon Willison's Weblog"]]);
    serve(new Set(), { "https://simonwillison.net/atom/everything/": [GONE, "application/atom+xml"] });
    await refreshFeeds(lib);
    expect(feedView(lib).posts).toMatchObject([{ url: POST, title: "Prompt injection & you", author: "Simon Willison", later: true, read: false }]);
    // Taken off and put back (Undo) once the feed no longer lists it: the post is still known.
    markLater(lib, [POST], false);
    expect(feedView(lib).posts).toEqual([]);
    markLater(lib, [POST]);
    expect(later(lib)).toEqual([POST]);
    // It still opens to read, filed under its feed's skills if he keeps it.
    expect((await openPost(lib, POST)).meta.skills).toEqual(["ai"]);
  });

  test("a post opened from the Feed keeps the date its feed gave, when its page names none (real-use round 6)", async () => {
    const lib = await followed();
    const post = feedView(lib).posts.find((p) => p.url === POST)!;
    expect(post.published).toBeTruthy();
    expect((await openPost(lib, POST)).meta.published).toBe(cleanDate(post.published)!);
  });

  test("the latest mark wins across devices, as read marks do", async () => {
    const lib = await followed();
    markLater(lib, [POST]);
    const at = (ms: number) => new Date(Date.now() + ms).toISOString();
    appendFileSync(join(lib.root, "feeds", "later.iphone.jsonl"), `${JSON.stringify({ url: POST, at: at(1000), off: true })}\n`);
    expect(later(lib)).toEqual([]);
    // The same post written another way, marked on the phone later still.
    appendFileSync(join(lib.root, "feeds", "later.iphone.jsonl"), `${JSON.stringify({ url: POST.replace("https://", "http://www."), at: at(2000) })}\n`);
    expect(later(lib)).toEqual([POST]);
  });

  test("keeping a Later post as a source clears its mark: it does not come back if the source is deleted", async () => {
    const lib = await followed();
    markLater(lib, [POST]);
    const item = await openPost(lib, POST);
    expect(later(lib)).toEqual([POST]); // opened, not kept: still on Later
    addHighlight(item, { exact: "enough words", intent: "keep" });
    expect(await closePost(lib, item.meta.id)).toBe("kept");
    expect(feedView(lib).posts).toEqual([]);
    rmSync(findItem(lib, item.meta.id).dir, { recursive: true, force: true });
    expect(feedView(lib).posts.map((p) => [p.url, p.later])).toEqual([[POST, undefined]]);
  });

  test("a post kept by a highlight he then cancelled goes back to an unsaved preview; one with a note, or one that was never a post, stays", async () => {
    // Real-use round 10: Esc on a fresh selection removed the highlight but left the post a source, being enriched.
    const lib = await followed();
    const item = await openPost(lib, POST);
    const a = addHighlight(item, { exact: "enough words", intent: "keep" });
    await keepPreview(lib, item.meta.id);
    expect(findItem(lib, item.meta.id).meta.preview).toBeUndefined();
    // Still highlighted: it stays a source.
    expect(await unkeepPost(lib, item.meta.id)).toBe(false);
    reviseAnnotation(findItem(lib, item.meta.id), a, { status: "deleted" });
    expect(await unkeepPost(lib, item.meta.id)).toBe(true);
    expect(findItem(lib, item.meta.id).meta.preview).toBeTruthy();
    expect(await closePost(lib, item.meta.id)).toBe("dropped");
    // A source he added himself is never made a preview, with nothing of his in it either.
    const own = await createItem(lib, { type: "article", title: "Mine", url: "https://example.com/mine", body: "Words of a source he added." });
    expect(await unkeepPost(lib, own.meta.id)).toBe(false);
    expect(findItem(lib, own.meta.id).meta.preview).toBeUndefined();
  });

  test("the mark is cleared the moment the post is kept, before he leaves it or the feeds are checked again", async () => {
    const lib = await followed();
    markLater(lib, [POST]);
    const item = await openPost(lib, POST);
    addHighlight(item, { exact: "enough words", intent: "keep" });
    expect(await keepPreview(lib, item.meta.id)).toBe(true); // what his first highlight does, with the post still open
    rmSync(findItem(lib, item.meta.id).dir, { recursive: true, force: true });
    expect(feedView(lib).posts.map((p) => [p.url, p.later])).toEqual([[POST, undefined]]);
  });

  // F1748
  test("a refused filing leaves an open post on Later and retry owns the preview change", async () => {
    const lib = await followed();
    markLater(lib, [POST]);
    const item = await openPost(lib, POST);
    await archiveSkill(lib, "learning", true);
    const blocked = join(lib.root, ".skills.yaml.icloud");
    writeFileSync(blocked, "unavailable");
    await expect(addSource(lib, POST, { skills: ["learning"] })).rejects.toThrow(/iCloud/);
    expect(findItem(lib, item.meta.id).meta.preview).toBe(item.meta.preview);
    expect(later(lib)).toEqual([POST]);
    rmSync(blocked);
    const result = await addSource(lib, POST, { skills: ["learning"] });
    expect(result).toMatchObject({ fromFeed: true, filed: ["learning"] });
    expect(await unkeepPost(lib, item.meta.id)).toBe(true);
    expect(later(lib)).toEqual([]);
  });

  // F1749
  test("only the add that saves a Feed preview can undo it", async () => {
    const lib = await followed();
    await openPost(lib, POST);
    const adds = await withLock(paths.lock(lib), () => [addSource(lib, POST), addSource(lib, POST)]);
    const receipts = await Promise.all(adds);
    expect(receipts.map((r) => r.fromFeed).sort()).toEqual([false, true]);
  });

  test("Keep as source and an overlapping add share one preview change", async () => {
    const lib = await followed();
    const { meta } = await openPost(lib, POST);
    const saves = await withLock(paths.lock(lib), () => [addSource(lib, POST).then((r) => r.fromFeed), keepPreview(lib, meta.id)]);
    expect((await Promise.all(saves)).sort()).toEqual([false, true]);
  });

  test("an opened Later post that he leaves without keeping anything stays on Later", async () => {
    const lib = await followed();
    markLater(lib, [POST]);
    const item = await openPost(lib, POST);
    expect(await closePost(lib, item.meta.id)).toBe("dropped");
    expect(feedView(lib).posts).toMatchObject([{ url: POST, later: true, read: true }]);
  });
});

describe("mute words: a feed's posts that won't teach him anything are left out (D383)", () => {
  const item = (title: string, n: number) => `<item><title>${title}</title><link>https://mixed.example.com/p/${n}</link><pubDate>${ago(n)}</pubDate></item>`;
  const MIXED = `<?xml version="1.0"?><rss version="2.0"><channel><title>Mixed</title><link>https://mixed.example.com</link>
    ${["Pricing a newsletter", "SPONSORED: a mattress", "Our sponsors this month", "Weekly Roundup #12", "A roundup-free week", "C++ in ten lines", "C in ten lines"].map((t, i) => item(t, i + 1)).join("")}
  </channel></rss>`;
  const followed = async () => {
    serve(undefined, { "https://mixed.example.com/feed": [MIXED, "application/rss+xml"], "https://mixed.example.com/": ["<html><body>Mixed</body></html>", "text/html"] });
    const lib = await tempLibrary();
    await followFeed(lib, "https://mixed.example.com/");
    await followFeed(lib, "https://howiai.example.com/");
    settled(lib);
    await refreshFeeds(lib);
    return lib;
  };
  const titles = (lib: Parameters<typeof feedView>[0]) => feedView(lib).posts.filter((p) => p.feed_title === "Mixed").map((p) => p.title);

  test("a post whose title holds a muted word or phrase leaves the Feed: any case, whole words only, that feed only", async () => {
    const lib = await followed();
    const feed = await setFeed(lib, "Mixed", { mute: ["sponsored", "Weekly roundup", "c++"] });
    expect(feed.mute).toEqual(["sponsored", "Weekly roundup", "c++"]);
    // "sponsors" and "roundup-free" are other words; "C" is not "C++".
    expect(titles(lib)).toEqual(["Pricing a newsletter", "Our sponsors this month", "A roundup-free week", "C in ten lines"]);
    await setFeed(lib, "How I AI", { mute: ["newsletter"] });
    expect(titles(lib)).toContain("Pricing a newsletter");
    expect(feedView(lib).feeds.find((f) => f.title === "Mixed")!.mute).toEqual(["sponsored", "Weekly roundup", "c++"]);
  });

  test("the list is tidied on the way in, cleared by an empty one, and a feed with none is written as before", async () => {
    const lib = await followed();
    expect((await setFeed(lib, "Mixed", { mute: ["  Sponsored  post ", "sponsored post", "", "roundup"] })).mute).toEqual(["Sponsored post", "roundup"]);
    await expect(setFeed(lib, "Mixed", { mute: ["x".repeat(81)] })).rejects.toThrow(/80/);
    // Renaming or refiling leaves the words alone.
    expect((await setFeed(lib, "Mixed", { title: "Mixed bag" })).mute).toEqual(["Sponsored post", "roundup"]);
    expect((await setFeed(lib, "Mixed bag", { mute: [] })).mute).toBeUndefined();
    expect(readFileSync(join(lib.root, "feeds.yaml"), "utf8")).not.toContain("mute");
    expect(feedView(lib).posts.filter((p) => p.feed_title === "Mixed bag").length).toBe(7);
  });

  test("unfollow and Undo bring the words back; a post he put on Later stays though its title is muted", async () => {
    const lib = await followed();
    markLater(lib, ["https://mixed.example.com/p/2"]);
    await setFeed(lib, "Mixed", { mute: ["sponsored"] });
    expect(titles(lib)).toContain("SPONSORED: a mattress");
    markLater(lib, ["https://mixed.example.com/p/2"], false);
    expect(titles(lib)).not.toContain("SPONSORED: a mattress");
    const gone = await unfollowFeed(lib, "Mixed");
    await restoreFeed(lib, gone.feed, gone.at);
    expect(listFeeds(lib).find((f) => f.title === "Mixed")!.mute).toEqual(["sponsored"]);
  });
});

describe("previews: a post is saved only once he keeps something from it", () => {
  test("opening reads it without listing it; closing with nothing kept deletes it", async () => {
    serve();
    const lib = await tempLibrary();
    await followFeed(lib, "https://simonwillison.net/", { skills: ["ai"] });
    await refreshFeeds(lib);
    const url = "https://simonwillison.net/2026/Nov/1/injection/";
    const item = await openPost(lib, url);
    expect(item.meta.preview).toBeTruthy();
    expect(listItems(lib)).toEqual([]);
    expect(allItems(lib)).toEqual([]); // a preview is not a source until he keeps something
    expect(allItems(lib, { preview: true }).map((i) => i.meta.id)).toEqual([item.meta.id]);
    expect(findItem(lib, item.meta.id).meta.title).toBe("injection");
    expect(feedView(lib).posts[0]).toMatchObject({ read: true, preview: item.meta.id });
    // Opening it again reads the same preview.
    expect((await openPost(lib, url)).meta.id).toBe(item.meta.id);
    expect(await closePost(lib, item.meta.id)).toBe("dropped");
    expect(() => findItem(lib, item.meta.id)).toThrow();
    expect(feedView(lib).posts[0]).toMatchObject({ read: true });
  });

  test("a highlight keeps it as a source, filed under the feed's skills, and it leaves the Feed", async () => {
    serve();
    const lib = await tempLibrary();
    await followFeed(lib, "https://simonwillison.net/", { skills: ["ai"] });
    settled(lib);
    await refreshFeeds(lib);
    const item = await openPost(lib, "https://simonwillison.net/2026/Nov/1/injection/");
    addHighlight(item, { exact: "enough words", intent: "keep" });
    expect(await closePost(lib, item.meta.id)).toBe("kept");
    const kept = listItems(lib);
    expect(kept.map((i) => [i.meta.title, i.meta.skills])).toEqual([["injection", ["ai"]]]);
    expect(feedView(lib).posts).toEqual([]);
    // The Feed says where it went: an empty Feed whose posts he kept is not "no posts" (real-use round 18).
    expect(feedView(lib).kept).toBe(1);
  });

  test("a line in its source note keeps it too; adding the link on purpose keeps it", async () => {
    serve();
    const lib = await tempLibrary();
    await followFeed(lib, "https://howiai.example.com/");
    await refreshFeeds(lib);
    const a = await openPost(lib, "https://howiai.example.com/p/agents");
    await setNotes(lib, a.meta.id, "Agents need a loop");
    expect(await closePost(lib, a.meta.id)).toBe("kept");
    const b = await openPost(lib, "https://howiai.example.com/p/newest");
    const added = await addSource(lib, "https://howiai.example.com/p/newest");
    expect(added).toMatchObject({ kept: true, fromFeed: true });
    expect(findItem(lib, b.meta.id).meta.preview).toBeUndefined();
  });

  test("a preview left behind is cleared after a day, unless it holds his work", async () => {
    serve();
    const lib = await tempLibrary();
    await followFeed(lib, "https://howiai.example.com/");
    await refreshFeeds(lib);
    const a = await openPost(lib, "https://howiai.example.com/p/agents");
    const b = await openPost(lib, "https://howiai.example.com/p/newest");
    addHighlight(b, { exact: "enough words", intent: "card" });
    for (const id of [a.meta.id, b.meta.id]) await updateItemMeta(lib, id, (m) => ({ ...m, preview: iso(2) }));
    await clearPreviews(lib);
    expect(() => findItem(lib, a.meta.id)).toThrow();
    expect(listItems(lib).map((i) => i.meta.id)).toEqual([b.meta.id]);
  });
});

describe("the Feed and what he saved meanwhile", () => {
  test("closing a preview keeps it when his first note saved while the close waited (F603)", async () => {
    serve();
    const lib = await tempLibrary();
    await followFeed(lib, "https://howiai.example.com/");
    await refreshFeeds(lib);
    const item = await openPost(lib, "https://howiai.example.com/p/agents");
    let release!: () => void;
    const held = withLock(paths.lock(lib), () => new Promise<void>((r) => (release = r)));
    const save = setNotes(lib, item.meta.id, "My saved thought.");
    const close = closePost(lib, item.meta.id);
    release();
    const [, , closed] = await Promise.all([held, save, close]);
    expect(closed).toBe("kept");
    expect(findItem(lib, item.meta.id).meta.preview).toBeUndefined();
  });

  test("a post saved under the same link written another way (http, www) leaves the Feed (F610)", async () => {
    serve();
    const lib = await tempLibrary();
    await followFeed(lib, "https://howiai.example.com/");
    await refreshFeeds(lib);
    await addSource(lib, "http://www.howiai.example.com/p/agents");
    expect(feedView(lib).posts.map((p) => p.url)).toEqual(["https://howiai.example.com/p/newest"]);
  });

  test("a kept YouTube Short leaves the Feed and reopens with its saved note (F610)", async () => {
    const id = "0IZcjWtWmDA";
    const watch = `https://www.youtube.com/watch?v=${id}`;
    const short = `https://www.youtube.com/shorts/${id}`;
    const feed = "https://www.youtube.com/feeds/videos.xml?channel_id=UC123";
    serve(new Set(), { [feed]: [YOUTUBE.replace("https://www.youtube.com/watch?v=abc123", short), "application/atom+xml"] });
    const lib = await tempLibrary();
    await followFeed(lib, feed);
    await refreshFeeds(lib);
    expect(feedView(lib).posts.map((p) => p.url)).toEqual([short]);

    // The video importer stores the watch URL, regardless of the link the Feed presented.
    const saved = await createItem(lib, { type: "youtube", url: watch, title: "A short lesson", body: "[00:00] A short lesson." });
    await setNotes(lib, saved.meta.id, "My saved thought.");
    expect(feedView(lib).posts).toEqual([]);
    const reopened = await openPost(lib, short);
    expect(reopened.meta.id).toBe(saved.meta.id);
    expect(reopened.meta.preview).toBeUndefined();
    expect(readNotes(reopened)).toBe("My saved thought.");
    expect(allItems(lib, { preview: true }).map((i) => i.meta.id)).toEqual([saved.meta.id]);

    for (const alias of [
      `https://m.youtube.com/watch?list=PL123&v=${id}&t=42#clip`,
      `https://youtu.be/${id}?si=share`,
      `https://www.youtube.com/embed/${id}`,
      `https://www.youtube-nocookie.com/embed/${id}`,
      `https://www.youtube.com/live/${id}`,
    ]) expect(linkKey(alias)).toBe(linkKey(watch));
    for (const other of [
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      `https://www.youtube.com/watch?v=${id}0`,
      `https://example.org/watch?v=${id}`,
      `https://www.youtube.com/redirect?v=${id}`,
    ]) expect(linkKey(other)).not.toBe(linkKey(watch));
  });

  test("one post listed by two feeds under links written two ways shows once, read in both (F610)", async () => {
    const other = RSS.replace("<title>How I AI</title>", "<title>Mirror</title>").replaceAll("https://howiai.example.com/p/", "http://www.howiai.example.com/p/");
    serve(new Set(), { "https://mirror.example.com/": ["<html><body>Mirror</body></html>", "text/html"], "https://mirror.example.com/feed": [other, "application/rss+xml"] });
    const lib = await tempLibrary();
    await followFeed(lib, "https://howiai.example.com/");
    await followFeed(lib, "https://mirror.example.com/");
    await refreshFeeds(lib);
    expect(feedView(lib).posts.map((p) => p.url).sort()).toEqual(["https://howiai.example.com/p/agents", "https://howiai.example.com/p/newest"]);
    markRead(lib, ["http://www.howiai.example.com/p/agents"]);
    const item = await openPost(lib, "http://www.howiai.example.com/p/newest");
    const posts = feedView(lib).posts;
    expect(posts.every((p) => p.read)).toBe(true);
    expect(posts.find((p) => p.url.endsWith("/newest"))!.preview).toBe(item.meta.id);
  });
});

test("a reorder rejects duplicate resolved subscriptions without changing feeds.yaml (feeds-02)", async () => {
  serve();
  const lib = await tempLibrary();
  const a = (await followFeed(lib, "https://simonwillison.net/")).feed;
  const b = (await followFeed(lib, "https://howiai.example.com/")).feed;
  const before = readFileSync(join(lib.root, "feeds.yaml"), "utf8");
  await expect(arrangeFeeds(lib, [a.url, a.title])).rejects.toThrow("give every followed feed once");
  expect(readFileSync(join(lib.root, "feeds.yaml"), "utf8")).toBe(before);
  await expect(arrangeFeeds(lib, [a.title, a.title.toUpperCase()])).rejects.toThrow("give every followed feed once");
  expect(readFileSync(join(lib.root, "feeds.yaml"), "utf8")).toBe(before);
  expect((await arrangeFeeds(lib, [b.title, a.url])).map((f) => f.url)).toEqual([b.url, a.url]);
});

function heldResponse() {
  let resolve!: (r: Response) => void;
  const promise = new Promise<Response>((r) => { resolve = r; });
  let started!: () => void;
  const entered = new Promise<void>((r) => { started = r; });
  return { resolve, promise, started, entered };
}

for (const scenario of ["follow", "newer refresh", "unfollow"] as const) {
  test(`an older refresh preserves current subscriptions and results after ${scenario} (feeds-03)`, async () => {
    serve();
    const lib = await tempLibrary();
    const a = (await followFeed(lib, "https://howiai.example.com/")).feed;
    await refreshFeeds(lib);
    const hold = heldResponse();
    const previousFetch = globalThis.fetch;
    let first = true;
    globalThis.fetch = (async (...args: Parameters<typeof fetch>) => {
      if (first) { first = false; hold.started(); return hold.promise; }
      return previousFetch(...args);
    }) as typeof fetch;
    const older = refreshFeeds(lib);
    await hold.entered;
    if (scenario === "follow") {
      const b = (await followFeed(lib, "https://simonwillison.net/")).feed;
      await refreshFeeds(lib, [b.url]);
    } else if (scenario === "newer refresh") {
      await refreshFeeds(lib);
    } else {
      await unfollowFeed(lib, a.url);
    }
    hold.resolve(new Response(RSS.replace(/<item>[\s\S]*?<\/item>/g, "")));
    await older;
    const view = feedView(lib);
    if (scenario === "follow") expect(view.posts.some((p) => p.title === "Prompt injection & you")).toBe(true);
    if (scenario === "newer refresh") expect(view.posts.map((p) => p.title)).toEqual(["Newest", "Claire on agents"]);
    if (scenario === "unfollow") expect(JSON.parse(readFileSync(join(lib.root, ".index/feeds.json"), "utf8")).feeds[a.url]).toBeUndefined();
  });
}

test("future dates cannot consume the last-two-weeks cache or hide today's post (feeds-10)", async () => {
  const { writeFileSync } = await import("node:fs");
  const now = new Date();
  const future = new Date(now.getTime() + 365 * day).toISOString();
  const item = (name: string, date?: string) => `<item><title>${name}</title><link>https://example.test/${name}</link>${date ? `<pubDate>${date}</pubDate>` : ""}</item>`;
  const xml = `<rss><channel><title>Dates</title>${Array.from({ length: 30 }, (_, i) => item(`future-${i}`, future)).join("")}${item("today", now.toISOString())}${item("undated")}${item("old", new Date(now.getTime() - 15 * day).toISOString())}</channel></rss>`;
  const url = "https://example.test/feed";
  serve(new Set(), { [url]: [xml, "application/rss+xml"] });
  const lib = await tempLibrary();
  await followFeed(lib, url);
  settled(lib);
  await refreshFeeds(lib);
  expect(feedView(lib, now).posts.map((p) => p.title)).toEqual(["today", "undated"]);
  const path = join(lib.root, ".index/feeds.json");
  const cache = JSON.parse(readFileSync(path, "utf8"));
  expect(cache.feeds[url].posts.map((p: { title: string }) => p.title)).toEqual(["today", "undated"]);
  // Old caches are read without rewriting them, but use the same date window.
  cache.feeds[url].posts.unshift({ feed: url, title: "future", url: "https://example.test/future", published: future });
  writeFileSync(path, JSON.stringify(cache));
  const before = readFileSync(path, "utf8");
  expect(feedView(lib, now).posts.map((p) => p.title)).toEqual(["today", "undated"]);
  expect(readFileSync(path, "utf8")).toBe(before);
});

test("an RSS feed's site is its own <link>, not the <atom:link rel=\"self\"> WordPress puts above it", async () => {
  const f = await parseFeed(`<rss xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>Blog</title><atom:link href="https://blog.example/feed/" rel="self" type="application/rss+xml"/><link>https://blog.example</link><item><title>One</title><link>https://blog.example/one</link></item></channel></rss>`, "https://blog.example/feed/");
  expect(f.site).toBe("https://blog.example/");
});

test("a post dated two minutes ahead waits in the cache and shows when its time comes, without another refresh", async () => {
  const now = new Date();
  const soon = new Date(now.getTime() + 120_000).toISOString();
  const url = "https://example.test/soon";
  serve(new Set(), { [url]: [`<rss><channel><title>Soon</title><item><title>scheduled</title><link>https://example.test/scheduled</link><pubDate>${soon}</pubDate></item></channel></rss>`, "application/rss+xml"] });
  const lib = await tempLibrary();
  await followFeed(lib, url);
  await refreshFeeds(lib);
  expect(feedView(lib, now).posts.map((p) => p.title)).toEqual([]);
  expect(feedView(lib, new Date(now.getTime() + 180_000)).posts.map((p) => p.title)).toEqual(["scheduled"]);
});

// An export shaped like Folo's (2026-11-30): a view folder (Articles, Videos) holding his folders, the same feed
// twice with a tracking query, RSSHub routes, empty folders, entities in names.
const OPML = `<?xml version="1.0" encoding="UTF-8"?>
<opml version="2.0"><head><title>Folo</title></head><body><outline text="Articles"><outline text="AI Builders">
<outline text="Simon&apos;s blog" title="Simon&apos;s blog" xmlUrl="https://simonwillison.net/atom/everything/" htmlUrl="https://simonwillison.net/" type="rss"></outline>
<outline text="How I AI" xmlUrl="https://howiai.example.com/feed" htmlUrl="https://howiai.example.com/" type="rss"/>
<outline text="How I AI" xmlUrl="https://howiai.example.com/feed?folo=20260820" htmlUrl="https://howiai.example.com/" type="rss"/>
<outline text="Engineering" xmlUrl="https://rsshub.app/example/engineering" htmlUrl="https://simonwillison.net/" type="rss"/>
<outline text="Gone &amp; dead" xmlUrl="https://gone.example.com/feed" htmlUrl="https://gone.example.com/" type="rss"/>
</outline></outline><outline text="SocialMedia"><outline text="Twitter @someone" xmlUrl="https://rsshub.app/twitter/user/someone" htmlUrl="https://x.com/someone" type="rss"/></outline>
<outline text="Pictures"></outline><outline text="Videos"><outline text="A channel - YouTube" xmlUrl="https://rsshub.app/youtube/user/%40chan" htmlUrl="https://www.youtube.com/channel/UC123" type="rss"/></outline>
</body></opml>`;

describe("importing an OPML file", () => {
  test("reads every feed in the file once, under his names; RSSHub routes go to the site's own feed or are skipped with why", async () => {
    serve(new Set(["gone.example.com"]), { "https://www.youtube.com/feeds/videos.xml?channel_id=UC123": [YOUTUBE, "application/atom+xml"] });
    const lib = await tempLibrary();
    const r = await importOpml(lib, OPML);
    expect(r.followed.map((f) => [f.title, f.url])).toEqual([
      ["Simon's blog", "https://simonwillison.net/atom/everything/"],
      ["How I AI", "https://howiai.example.com/feed"],
      ["A channel - YouTube", "https://www.youtube.com/feeds/videos.xml?channel_id=UC123"],
    ]);
    // The RSSHub route's site is Simon's blog, already in the file: one feed, not two.
    expect(r.already).toEqual([]);
    expect(r.skipped.map((s) => s.title)).toEqual(["Gone & dead", "Twitter @someone"]);
    expect(r.skipped[0]!.reason).toMatch(/Couldn’t reach gone\.example\.com/);
    expect(r.skipped[1]!.reason).toMatch(/X/);
    expect(listFeeds(lib).map((f) => f.title)).toEqual(["Simon's blog", "How I AI", "A channel - YouTube"]);
    // Importing again follows nothing twice.
    const again = await importOpml(lib, OPML);
    expect(again.followed).toEqual([]);
    expect(again.already.map((f) => f.title)).toEqual(["Simon's blog", "How I AI", "A channel - YouTube"]);
    expect(listFeeds(lib)).toHaveLength(3);
  });

  test("a route listed before the feed it stands for gives way to it; a query names another feed; odd entries say why", async () => {
    serve(undefined, {
      "https://howiai.example.com/feed?topic=agents&utm_source=folo": [RSS, "application/rss+xml"],
    });
    const lib = await tempLibrary();
    const r = await importOpml(lib, `<opml version="2.0"><body>
<outline text="Engineering -> AI &#99999999;" xmlUrl="https://rsshub.app/example/engineering" htmlUrl="https://simonwillison.net/"/>
<outline text="Simon's blog" xmlUrl="https://simonwillison.net/atom/everything/"/>
<outline text="How I AI" xmlUrl="https://howiai.example.com/feed"/>
<outline text="How I AI on agents" xmlUrl="https://howiai.example.com/feed?topic=agents&amp;utm_source=folo"/>
<outline text="Inside Folo" xmlUrl="rsshub://twitter/user/someone"/>
</body></opml>`);
    expect(r.followed.map((f) => f.title)).toEqual(["Simon's blog", "How I AI", "How I AI on agents"]);
    expect(r.skipped).toEqual([{ title: "Inside Folo", url: "rsshub://twitter/user/someone", reason: "It is an RSSHub route, which Ore doesn’t use." }]);
  });

  test("a file that isn't OPML, or holds no feeds, is refused with what to do", async () => {
    const lib = await tempLibrary();
    expect(importOpml(lib, "<html><body>hi</body></html>")).rejects.toThrow(/OPML/);
    expect(importOpml(lib, `<opml version="2.0"><body><outline text="Empty"/></body></opml>`)).rejects.toThrow(/no feeds/);
  });
});

describe("the Feed on the iPhone (D387)", () => {
  const POSTS = ["https://simonwillison.net/2026/Nov/1/injection/", "https://howiai.example.com/p/newest"];
  const asPhone = <T>(run: () => T): T => {
    // The phone cannot find the Mac's yt-dlp. The no-tools flag alone still lets Bun.which find it (F1293).
    const { ORE_DEVICE, ORE_NO_TOOLS, PATH } = process.env;
    Object.assign(process.env, { ORE_DEVICE: "iphone", ORE_NO_TOOLS: "1", PATH: "/nonexistent" });
    const back = () => {
      for (const [k, v] of Object.entries({ ORE_DEVICE, ORE_NO_TOOLS, PATH })) v === undefined ? delete process.env[k] : (process.env[k] = v);
    };
    try {
      const r = run();
      if (r instanceof Promise) return r.finally(back) as T;
      back();
      return r;
    } catch (e) {
      back();
      throw e;
    }
  };

  test("a post marked read, and one put on Later, on the iPhone show so in the Mac's Feed", async () => {
    serve();
    const lib = await tempLibrary();
    await followFeed(lib, "https://simonwillison.net/");
    await followFeed(lib, "https://howiai.example.com/feed");
    await refreshFeeds(lib);
    asPhone(() => (markRead(lib, [POSTS[0]!]), markLater(lib, [POSTS[1]!])));
    // Written to the phone's own logs, which iCloud brings to the Mac beside its own.
    expect(readFileSync(join(lib.root, "feeds", "read.iphone.jsonl"), "utf8")).toContain(POSTS[0]!);
    expect(readFileSync(join(lib.root, "feeds", "later.iphone.jsonl"), "utf8")).toContain(POSTS[1]!);
    const posts = feedView(lib).posts;
    expect(posts.find((p) => p.url === POSTS[0])).toMatchObject({ read: true });
    expect(posts.find((p) => p.url === POSTS[1])).toMatchObject({ later: true, read: false });
    // And a word muted there is the feed's own, in feeds.yaml.
    await asPhone(() => setFeed(lib, "https://howiai.example.com/feed", { mute: ["agents"] }));
    expect(feedView(lib).posts.map((p) => p.title)).not.toContain("Claire on agents");
  });

  test("a YouTube channel whose feed server fails says so on the iPhone, never to install yt-dlp in Terminal", async () => {
    const lib = await tempLibrary();
    const channel = "https://www.youtube.com/feeds/videos.xml?channel_id=UC123";
    globalThis.fetch = (async () => new Response(YOUTUBE, { headers: { "content-type": "application/atom+xml" } })) as unknown as typeof fetch;
    await followFeed(lib, channel);
    await refreshFeeds(lib);
    globalThis.fetch = (async () => new Response("no", { status: 500 })) as unknown as typeof fetch;
    const r = await asPhone(() => refreshFeeds(lib));
    expect(r.failed).toHaveLength(1);
    expect(r.failed[0]!.error).toContain("HTTP 500");
    expect(r.failed[0]!.error).not.toMatch(/brew|Terminal|yt-dlp/);
    expect(r.failed[0]!.error).toContain("try again in a moment");
    // Its last posts stay.
    expect(feedView(lib).posts.map((p) => p.title)).toEqual(["Episode 40"]);
  });
  test("following a YouTube channel whose feed server fails, on the phone, says to try again, never that a Mac reads it (F975)", async () => {
    globalThis.fetch = (async () => new Response("nope", { status: 500 })) as unknown as typeof fetch;
    const lib = await tempLibrary();
    const err = await asPhone(() => followFeed(lib, "https://www.youtube.com/feeds/videos.xml?channel_id=UC123")).catch((e: Error) => e);
    expect(String(err)).toContain("try again in a moment");
    expect(String(err)).not.toMatch(/Mac|yt-dlp/);
  });
});

// D391 (Tyler, 2026-11-30): he followed a blog whose newest post was a month old, and the Feed said
// "No posts in the last two weeks", as if the follow had done nothing.
test("a feed just followed lists its five newest posts whatever their age, for two weeks; then only the last two weeks'", async () => {
  const item = (n: number) => `<item><title>post ${n}</title><link>https://quiet.example.com/p/${n}</link><pubDate>${ago(20 + n)}</pubDate></item>`;
  const url = "https://quiet.example.com/feed";
  serve(new Set(), { [url]: [`<?xml version="1.0"?><rss version="2.0"><channel><title>Quiet</title><link>https://quiet.example.com</link>${[3, 1, 7, 2, 6, 4, 5].map(item).join("")}</channel></rss>`, "application/rss+xml"] });
  const lib = await tempLibrary();
  await followFeed(lib, url);
  await refreshFeeds(lib);
  expect(feedView(lib).posts.map((p) => p.title)).toEqual(["post 1", "post 2", "post 3", "post 4", "post 5"]);
  // Thirteen days on they are still there; a day later they have left, as any old post does.
  expect(feedView(lib, new Date(Date.now() + 13 * day)).posts.length).toBe(5);
  expect(feedView(lib, new Date(Date.now() + 15 * day)).posts).toEqual([]);
  settled(lib);
  await refreshFeeds(lib);
  expect(feedView(lib).posts).toEqual([]);
});

// F1686
test("Feed survives a damaged cache and still shows intact subscriptions offline", async () => {
  serve();
  const lib = await tempLibrary();
  await followFeed(lib, "https://simonwillison.net/");
  await followFeed(lib, "https://howiai.example.com/feed");
  await refreshFeeds(lib);
  const path = join(lib.root, ".index", "feeds.json");
  const cache = JSON.parse(readFileSync(path, "utf8"));
  const intact = "https://howiai.example.com/feed";
  const damaged = listFeeds(lib).find((f) => f.url !== intact)!.url;
  cache.feeds[damaged].posts = [{ title: null, url: 42 }];
  writeFileSync(path, JSON.stringify(cache));
  expect(feedView(lib).posts.map((p) => p.feed)).toEqual([intact, intact]);
  writeFileSync(path, JSON.stringify({ feeds: null, generation: "stale" }));
  expect(feedView(lib).posts).toEqual([]);
  expect(listFeeds(lib)).toHaveLength(2);
  await refreshFeeds(lib);
  expect(feedView(lib).posts.length).toBeGreaterThan(2);
});

for (const file of [".notes.md.icloud", ".annotations.jsonl.icloud", ".annotations.another-device.jsonl.icloud", ".annotations 2.jsonl.icloud"]) {
  // F1687
  test(`Feed cleanup leaves a preview alone until its ${file} arrives`, async () => {
    serve();
    const lib = await tempLibrary();
    await followFeed(lib, "https://simonwillison.net/");
    await refreshFeeds(lib);
    const item = await openPost(lib, "https://simonwillison.net/2026/Nov/1/injection/");
    await updateItemMeta(lib, item.meta.id, (m) => ({ ...m, preview: iso(2) }));
    const placeholder = join(item.dir, file);
    writeFileSync(placeholder, "stored elsewhere");
    await clearPreviews(lib);
    expect(readFileSync(placeholder, "utf8")).toBe("stored elsewhere");
    expect(findItem(lib, item.meta.id).meta.preview).toBeTruthy();
    await expect(closePost(lib, item.meta.id)).rejects.toThrow(/iCloud/);
    expect(readFileSync(placeholder, "utf8")).toBe("stored elsewhere");
    rmSync(placeholder);
    writeFileSync(join(item.dir, "notes.md"), "My note");
    expect(await closePost(lib, item.meta.id)).toBe("kept");
    expect(readNotes(findItem(lib, item.meta.id))).toBe("My note");
  });
}

// F1688
test("refresh cleanup verifies only expired previews and saved Later candidates, never every article", async () => {
  serve();
  const lib = await tempLibrary();
  await followFeed(lib, "https://simonwillison.net/");
  await refreshFeeds(lib);
  const other = await createItem(lib, { type: "markdown", title: "Other", body: "Unrelated." });
  const post = "https://simonwillison.net/2026/Nov/1/injection/";
  markLater(lib, [post]);
  const item = await openPost(lib, post);
  await updateItemMeta(lib, item.meta.id, (m) => ({ ...m, preview: iso(2) }));
  feedView(lib);
  const cleanup = readProbe(lib, `
    const { clearPreviews, clearKeptLater } = await import(core + "feeds.ts");
    active = true;
    await clearPreviews(lib);
    clearKeptLater(lib);
    const result = true;
  `);
  expect(cleanup.reads).not.toContain(other.docPath);
  expect(cleanup.reads).toContain(item.docPath);
  expect(feedView(lib).posts.find((p) => p.url === post)?.later).toBe(true);
  expect(listItems(lib, { preview: true })).toEqual([]);
});
