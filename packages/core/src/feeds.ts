import { feedAddress, isFeedText } from "./feed-link.ts";
import { existsSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { sourceCatalog, waitingForDetails, type SourceRow } from "./catalog.ts";
import { readAnnotations } from "./annotations.ts";
import { loadYaml, parseYaml, stringifyFrontmatter } from "./frontmatter.ts";
import { forgetPreview, redoVersion, releaseForRedo, sameKeptPost } from "./feed-undo.ts";
import { appendJsonl, deviceLog, readLog, sha256, writeAtomic } from "./fsutil.ts";
import { nowIso } from "./ids.ts";
import { unreachable } from "./ingest/check.ts";
import { addSource, linkKey, type Turn } from "./ingest/index.ts";
import { findItem, keepPreview, type AiStamp, type Item } from "./items.ts";
import { paths, type Library } from "./library.ts";
import { withLock } from "./lock.ts";
import { readNotes } from "./notes.ts";

// Feeds he follows (blogs, newsletters with a feed, YouTube channels). Posts are never saved to the
// library on their own: opening one reads it as a preview, and only a highlight or a line in its
// source note keeps it (`keepPreview`). `feeds.yaml` holds the feeds in his order; which posts he has
// read is a per-device log; the fetched posts are a cache in `.index/`, rebuilt by `refreshFeeds`.
// A post he put on Later is a per-device log too, each mark with the post itself, so it outlives the cache.

export const FeedSchema = z.object({
  url: z.string(),
  title: z.string(),
  site: z.string().optional(),
  skills: z.array(z.string()).default([]),
  /** Words and phrases whose posts are left out of the Feed (D383): a sponsor post, a series off his subject. */
  mute: z.array(z.string()).optional(),
  followed_at: z.string(),
});
export type Feed = z.infer<typeof FeedSchema>;
const FeedsFile = z.object({ feeds: z.array(FeedSchema).default([]) });

/** `summary`: the feed's own first words about the post, as text, cut short. Only the AI's line on what the post
 *  would teach reads it (D384); the Feed is never sent it. */
const PostSchema = z.object({
  feed: z.string(), url: z.string(), title: z.string(), author: z.string().optional(), published: z.string().optional(),
  image: z.string().optional(), summary: z.string().optional(),
});
export type Post = z.infer<typeof PostSchema>;
/** `failing_since`: the first of the failed checks in a row, set when the feed had read fine before them. */
const CachedFeed = z.object({
  generation: z.number().int().nonnegative().optional(), checked_at: z.string(), error: z.string().optional(),
  failing_since: z.string().optional(), posts: z.array(PostSchema),
});
type Cache = { generation?: number; feeds: Record<string, z.infer<typeof CachedFeed>> };
/** A feed that read fine and now fails is given a day before the Feed says so (2026-12-04, F1221): most
 *  failures are the feed's server stumbling, his posts stay, and a red line he can do nothing about is noise. One
 *  that never read says so at once. Reopen if he misses a feed that died because the line came a day late. */
const QUIET_MS = 86400_000;

/** Posts older than this leave the Feed, read or not: it never becomes a pile. */
export const FEED_DAYS = 14;
/** At most this many posts kept per feed. */
const PER_FEED = 30;
// D107: a dated post belongs to the preceding fourteen days, never a future day.
// Undated posts stay eligible while the publisher lists them.
// `ahead`: a refresh keeps a post due within the day (a clock a minute fast, a post scheduled for 09:00
// listed at 08:58), so the Feed shows it when its time comes instead of after the next refresh.
const inFeedWindow = (post: Pick<Post, "published">, now: number, ahead = 0) => !post.published
  || (Date.parse(post.published) >= now - FEED_DAYS * 86400_000 && Date.parse(post.published) <= now + ahead);
/** A feed he just followed shows this many of its newest posts whatever their age, for its first FEED_DAYS: a blog
 *  that last posted a month ago would otherwise follow to an empty Feed, as if nothing happened (D391). */
const WELCOME = 5;
/** The posts of `feed` the Feed lists: the last two weeks', and a new follow's newest few. A post dated ahead is
 *  never one of the few: the window's `ahead` keeps it, and counted here it would take a place and then stay hidden. */
function listed<P extends Pick<Post, "published">>(feed: Pick<Feed, "followed_at">, posts: P[], now: number, ahead = 0): P[] {
  const fresh = now - Date.parse(feed.followed_at) < FEED_DAYS * 86400_000;
  const at = (p: P) => Date.parse(p.published!);
  const newest = new Set(fresh ? posts.filter((p) => p.published && at(p) <= now).sort((a, b) => at(b) - at(a)).slice(0, WELCOME) : []);
  return posts.filter((p) => newest.has(p) || inFeedWindow(p, now, ahead));
}
/** A preview left behind (the app quit while it was open) is cleared after a day. */
const PREVIEW_MS = 24 * 3600_000;

const feedsPath = (lib: Library) => join(lib.root, "feeds.yaml");
const cachePath = (lib: Library) => join(lib.root, ".index", "feeds.json");
const readPath = (lib: Library) => join(lib.root, "feeds", "read.jsonl");
const laterPath = (lib: Library) => join(lib.root, "feeds", "later.jsonl");
const teachPath = (lib: Library) => join(lib.root, ".index", "feed-teach.json");
/** The longest summary kept for a post. */
const SUMMARY_MAX = 300;

export function listFeeds(lib: Library): Feed[] {
  const p = feedsPath(lib);
  if (!existsSync(p)) return [];
  return FeedsFile.parse(parseYaml(readFileSync(p, "utf8")) ?? {}).feeds;
}

const writeFeeds = (lib: Library, feeds: Feed[]) => writeAtomic(feedsPath(lib), loadYaml().stringify({ feeds }));

function readCache(lib: Library): Cache {
  try {
    const { feeds, generation } = JSON.parse(readFileSync(cachePath(lib), "utf8"));
    // The cache is disposable per subscription. One bad entry should not clear other offline posts.
    const valid = Object.entries(feeds).flatMap(([url, value]) => {
      const entry = CachedFeed.safeParse(value);
      return entry.success ? [[url, entry.data] as const] : [];
    });
    return { feeds: Object.fromEntries(valid), generation: Number.isSafeInteger(generation) && generation >= 0 ? generation : 0 };
  } catch {
    return { feeds: {} };
  }
}

// ---- Reading feeds

const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";
const host = (url: string) => new URL(url).host.replace(/^www\./, "");

/** YouTube's feed server answers 404 or 500 about half the time (2026-11): its feeds get a second try,
 *  then are read through yt-dlp from the channel's Videos tab (`channelVideos`). */
const YT_FEED = /^https:\/\/www\.youtube\.com\/feeds\/videos\.xml\?channel_id=([\w-]+)/;

/** keep.md's feed of an X account answers 404 "X profile not found." at random for an account that is there
 *  (2026-12-04: 1 to 4 of 5 asks, half a second apart): its feeds get three tries. */
const KEEP_FEED = /^https:\/\/keep\.md\/api\/x-rss\//;

async function fetchText(url: string, tries = KEEP_FEED.test(url) ? 3 : YT_FEED.test(url) ? 2 : 1): Promise<{ text: string; url: string; type: string }> {
  for (let i = 1; ; i++) {
    try {
      return await fetchOnce(url);
    } catch (e) {
      if (i >= tries) throw e;
      await Bun.sleep(400 * i);
    }
  }
}

async function fetchOnce(url: string): Promise<{ text: string; url: string; type: string }> {
  const res = await fetch(url, { headers: { "user-agent": UA, accept: "application/rss+xml, application/atom+xml, text/xml, text/html;q=0.9, */*;q=0.8" }, redirect: "follow", signal: AbortSignal.timeout(20_000) }).catch(unreachable(host(url)));
  if (!res.ok) throw new Error(`${host(url)} answered HTTP ${res.status}.`);
  const type = res.headers.get("content-type") ?? "";
  const bytes = new Uint8Array(await res.arrayBuffer());
  const bom = bytes[0] === 0xff && bytes[1] === 0xfe ? "utf-16le"
    : bytes[0] === 0xfe && bytes[1] === 0xff ? "utf-16be"
    : bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? "utf-8" : undefined;
  const charset = /charset\s*=\s*["']?([^\s;"']+)/i.exec(type)?.[1];
  const head = new TextDecoder("latin1").decode(bytes.subarray(0, 512));
  const declared = /^\s*<\?xml\s[^>]*encoding\s*=\s*["']([^"']+)["']/i.exec(head)?.[1];
  // A label the decoder doesn't know ("unicode", a typo) reads as UTF-8, as before, never a failed feed.
  const decoder = [bom, charset, declared].flatMap((label) => {
    try {
      return label ? [new TextDecoder(label)] : [];
    } catch {
      return [];
    }
  })[0] ?? new TextDecoder();
  const text = decoder.decode(bytes);
  return { text, url: res.url || url, type };
}

const decode = (s: string) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").trim();
const oneLine = (s: string) => s.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();

/** A feed's title and its posts, newest first. RSS 2.0, RSS 1.0 and Atom (YouTube's included). */
export async function parseFeed(xml: string, base: string): Promise<{ title: string; site?: string; posts: Omit<Post, "feed">[] }> {
  // The forgiving parser reads a download cut off partway as a feed with fewer posts, or none: one whose root
  // never closes is refused, so a refresh keeps the last posts and says why (F366). What comes
  // after a closed root (a site's script, a PHP notice, NULs) is not the feed's and is left out.
  const top = /<((?:[\w.-]+:)?(?:rss|feed|RDF))\b/.exec(xml)?.[1];
  const close = top ? [...xml.matchAll(new RegExp(`</${top.replaceAll(".", "\\.")}\\s*>`, "g"))].at(-1) : undefined;
  if (!close) throw new Error(`${host(base)} sent a feed that stops partway.`);
  xml = xml.slice(0, close.index + close[0].length);
  const { DOMParser } = await import("linkedom");
  const doc = new DOMParser().parseFromString(xml, "text/xml") as unknown as Document;
  type El = Element;
  // linkedom retains qualified names but does not expose XML namespace lookup.
  const namespace = (el: El) => {
    const prefix = el.tagName.includes(":") ? el.tagName.split(":")[0] : undefined;
    const attr = prefix ? `xmlns:${prefix}` : "xmlns";
    for (let node: El | null = el; node; node = node.parentElement) {
      if (node.hasAttribute(attr)) return node.getAttribute(attr);
    }
    return undefined;
  };
  const kids = (el: El, name: string) => [...el.children].filter((c) => {
    const qualified = c.tagName.toLowerCase();
    if (qualified === name) return true;
    return !name.includes(":") && qualified.split(":").at(-1) === name && namespace(c) === "http://www.w3.org/2005/Atom";
  });
  const text = (el: El, ...names: string[]) => {
    for (const n of names) {
      const t = kids(el, n)[0]?.textContent;
      if (t?.trim()) return decode(t);
    }
    return undefined;
  };
  const abs = (u: string | undefined | null, el: El) => {
    if (!u) return undefined;
    try {
      const ancestors: El[] = [];
      for (let node: El | null = el; node; node = node.parentElement) ancestors.unshift(node);
      let inherited = base;
      for (const node of ancestors) {
        const declared = node.getAttribute("xml:base");
        if (declared) inherited = new URL(declared, inherited).href;
      }
      return new URL(u.trim(), inherited).href;
    } catch {
      return undefined;
    }
  };
  const date = (s?: string) => {
    const t = s ? Date.parse(s) : NaN;
    return Number.isNaN(t) ? undefined : new Date(t).toISOString();
  };
  const root = doc.documentElement as El;
  const atom = root.tagName.toLowerCase().split(":").at(-1) === "feed";
  const channel = atom ? root : (kids(root, "channel")[0] ?? root);
  const entries = atom ? kids(root, "entry") : [...doc.getElementsByTagName("item")];
  const link = (el: El) => {
    if (!atom) {
      const target = kids(el, "link").find((l) => l.textContent?.trim()) ?? kids(el, "guid").find((g) => (g.getAttribute("isPermaLink") ?? g.getAttribute("ispermalink")) !== "false");
      return abs(target?.textContent, target ?? el);
    }
    const links = kids(el, "link");
    const target = links.find((l) => (l.getAttribute("rel") ?? "alternate") === "alternate") ?? links[0];
    return abs(target?.getAttribute("href"), target ?? el);
  };
  const image = (el: El) => {
    const media = [...el.getElementsByTagName("media:thumbnail"), ...el.getElementsByTagName("media:content")].find((m) => m.getAttribute("url") && (m.tagName.toLowerCase() === "media:thumbnail" || /image/.test(m.getAttribute("medium") ?? m.getAttribute("type") ?? "")));
    if (media) return abs(media.getAttribute("url"), media);
    const enc = kids(el, "enclosure").find((e) => /^image\//.test(e.getAttribute("type") ?? ""));
    if (enc) return abs(enc.getAttribute("url"), enc);
    const content = ["content:encoded", "content", "description", "summary"].flatMap((name) => kids(el, name)).find((c) => c.textContent?.trim());
    const html = content?.textContent ?? "";
    const src = /<img[^>]+src=["']([^"']+)["']/i.exec(html)?.[1];
    return abs(src && unescape(src), content ?? el);
  };
  const author = (el: El) => {
    const a = kids(el, "author")[0];
    const name = a && (kids(a, "name")[0]?.textContent ?? a.textContent);
    return oneLine(decode(name ?? text(el, "dc:creator") ?? "")) || undefined;
  };
  const title = (el: El) => {
    const element = kids(el, "title")[0];
    const value = text(el, "title") ?? "";
    if (!atom) return oneLine(value);
    // Atom's default text construct is literal text. Only type=html contains
    // escaped markup; XHTML already has XML elements and textContent removes them.
    const plain = element?.getAttribute("type") === "html"
      ? new DOMParser().parseFromString(`<html><body>${value}</body></html>`, "text/html").body.textContent ?? ""
      : value;
    return plain.replace(/\s+/g, " ").trim();
  };
  const summary = (el: El) => {
    const html = text(el, "description", "summary", "content:encoded", "content");
    if (!html) return undefined;
    // A script or style goes with what is in it; then the tags; then the entities, once, so markup the post wrote
    // out as text (&lt;details&gt;) stays text.
    const plain = unescape(oneLine(html.replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, " "))).replace(/\s+/g, " ").trim();
    // Three dots alone say nothing (Substack's, for a post with no line of its own).
    if (!/[\p{L}\p{N}]/u.test(plain)) return undefined;
    return (plain.length > SUMMARY_MAX ? plain.slice(0, SUMMARY_MAX).replace(/\s+\S*$/, "") : plain) || undefined;
  };
  const seen = new Set<string>();
  const posts = entries
    .flatMap((e): Omit<Post, "feed">[] => {
      // An episode may have no page of its own: its recording is what it links.
      const sound = kids(e, "enclosure").find((x) => /^audio\//.test(x.getAttribute("type") ?? ""));
      const url = link(e) ?? abs(sound?.getAttribute("url"), e);
      if (!url || !/^https?:/.test(url)) return [];
      return [{ url, title: title(e) || host(url), author: author(e), published: date(text(e, "published", "pubdate", "dc:date", "updated")), image: image(e), summary: summary(e) }];
    })
    .sort((a, b) => (b.published ?? "").localeCompare(a.published ?? ""))
    // A post listed twice is one post, so copies never use up the posts a feed keeps (F367).
    .filter((p) => !seen.has(p.url) && !!seen.add(p.url));
  const siteElement = atom ? kids(channel, "link").find((l) => (l.getAttribute("rel") ?? "alternate") === "alternate") : kids(channel, "link").find((l) => l.textContent?.trim()); // not WordPress's <atom:link rel="self"/> above it
  const siteLink = abs(atom ? siteElement?.getAttribute("href") : siteElement?.textContent, siteElement ?? channel);
  return { title: feedName(title(channel), siteLink ?? base) || host(base), site: siteLink, posts };
}

/** A feed's own name, without the line that sells it or says it is a feed ("Aeon | a world of ideas", "Articles on Smashing
 *  Magazine — For Web Designers And Developers", "Works in Progress RSS Feed"): the part that is the site's address, else all of it. */
export function feedName(title: string, site: string): string {
  const t = title.replace(/^Articles on (?=\p{Lu})/u, "").replace(/(?<=\S)[\s:–—|-]+(?:(?:the )?(?:full )?(?:RSS|Atom)(?: feed)?|the full feed|feed)$/i, "").trim();
  const squash = (s: string) => s.toLowerCase().replace(/^the /, "").replace(/[^\p{L}\p{N}]/gu, "");
  const at = URL.canParse(site) ? new URL(site).hostname.replace(/^(?:www|blog|feeds?)\./, "") : "";
  const label = squash(at.split(".")[0]!), parts = t.split(/ [|–—-] |: /);
  const own = parts.find((p) => squash(p).length > 3 && (squash(p) === label || (label.length > 3 && squash(p).startsWith(label))));
  return parts.length > 1 && own && !/^youtube/.test(label) ? own.trim() : t;
}

type Read = { url: string; title: string; site?: string; posts: Omit<Post, "feed">[] };

/** A YouTube channel's newest videos through yt-dlp, with the dates YouTube shows ("2 days ago"). */
async function channelVideos(feedUrl: string, why: string): Promise<Read> {
  const { ytDlp } = await import("./ingest/youtube.ts");
  const bin = ytDlp();
  const channel = YT_FEED.exec(feedUrl)![1]!;
  // Where Ore runs no tools (`ORE_NO_TOOLS`: the iPhone) installing one is no step he can take; a channel he follows keeps the videos it last read.
  if (!bin && process.env.ORE_NO_TOOLS) throw new Error(`${why} YouTube’s feeds often fail for a while: try again in a moment.`);
  if (!bin) throw new Error(`${why} Installing yt-dlp lets Ore read the channel another way: run \`brew install yt-dlp\` in Terminal, then try again.`);
  const page = `https://www.youtube.com/channel/${channel}/videos`;
  const proc = Bun.spawn([bin, "-J", "--flat-playlist", "--playlist-end", "15", "--no-warnings", "--extractor-args", "youtubetab:approximate_date", page], { stdout: "pipe", stderr: "pipe" });
  const [stdout, , code] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text(), proc.exited]);
  if (code !== 0) throw new Error(`${why} Reading the channel through yt-dlp failed too.`);
  const info = JSON.parse(stdout) as { channel?: string; uploader?: string; entries?: { id?: string; title?: string; timestamp?: number; thumbnails?: { url: string; width?: number }[] }[] };
  const posts = (info.entries ?? [])
    .filter((e) => e.id && e.title && !/^\[(private|deleted) video\]$/i.test(e.title))
    .map((e) => ({
      url: `https://www.youtube.com/watch?v=${e.id}`,
      title: e.title!,
      author: info.channel ?? info.uploader,
      published: e.timestamp ? new Date(e.timestamp * 1000).toISOString() : undefined,
      image: `https://i.ytimg.com/vi/${e.id}/mqdefault.jpg`,
    }));
  return { url: feedUrl, title: info.channel ?? info.uploader ?? "YouTube channel", site: `https://www.youtube.com/channel/${channel}`, posts };
}

/** A feed's title and posts, from its link; a YouTube channel whose feed server fails is read through yt-dlp. */
export async function readFeed(url: string): Promise<Read> {
  try {
    const got = await fetchText(url);
    if (!isFeedText(got.text)) throw new Error(`${host(url)} no longer serves a feed there.`);
    return { url: got.url, ...(await parseFeed(got.text, got.url)) };
  } catch (e) {
    if (YT_FEED.test(url)) return channelVideos(url, (e as Error).message);
    throw e;
  }
}

/** What he is about to follow, so he can tell it's a real feed: how many posts, and when the newest is from. */
export type Found = { url: string; title: string; site?: string; posts: number; newest?: string };
const found = (r: Read, site?: string): Found => ({ url: r.url, title: r.title, site: r.site ?? site, posts: r.posts.length, newest: r.posts.find((p) => p.published)?.published });

/** Where podcasts keep their feeds: a show's page links its own, and often has no other. */
const PODCAST_FEED = /^https?:\/\/(?:feeds\.(?:megaphone\.fm|transistor\.fm|simplecast\.com|acast\.com|buzzsprout\.com|libsyn\.com|captivate\.fm|fireside\.fm|npr\.org|soundcloud\.com|redcircle\.com)|anchor\.fm\/s\/\w+\/podcast\/rss|rss\.(?:art19|com)|\w+\.libsyn\.com\/rss)/i;

/** The feed behind a link: the link itself when it is one, else the feed its page names, else the
 *  usual places (`/feed`, `/rss.xml`, …). A newsletter that only comes by email says what to do. */
export async function findFeed(url: string): Promise<Found> {
  if (!/^https?:\/\//i.test(url) || !URL.canParse(url)) throw new Error("Follow takes a web link (http or https) to a blog, newsletter or YouTube channel.");
  if (YT_FEED.test(url)) return found(await readFeed(url));
  const { showFeed } = await import("./ingest/audio.ts");
  const show = await showFeed(url);
  if (show) return found(await readFeed(show), url);
  const got = await fetchText(url);
  if (isFeedText(got.text)) return found({ url: got.url, ...(await parseFeed(got.text, got.url)) });
  // A wiki (Wikipedia, any MediaWiki) names feeds of its edits, in every language: nothing to follow.
  if (/<meta\b(?=[^>]*\bname=["']generator["'])(?=[^>]*\bcontent=["']MediaWiki)/i.test(got.text))
    throw new Error(`Found no feed on ${host(got.url)}: a wiki's feeds list its edits, not articles to read.`);
  const tried = new Set<string>();
  // A library's catalog entry (OPDS, a Project Gutenberg book's page) is Atom too: it lists a book's files, not posts.
  const named = [...got.text.matchAll(/<link\b[^>]*>/gi)]
    .map((m) => m[0])
    .filter((tag) => /rel=["']?alternate/i.test(tag) && /type=["']?application\/(rss|atom)\+xml/i.test(tag) && !/opds/i.test(tag))
    .map((tag) => /href=["']([^"']+)["']/i.exec(tag)?.[1])
    .filter((h): h is string => !!h && !/\bjobs?\b/i.test(h))
    // Comment feeds come after the posts' own.
    .sort((a, b) => Number(/comment/i.test(a)) - Number(/comment/i.test(b)));
  const origin = new URL(got.url).origin;
  // Under the page he gave first ("…/blog" + "/rss.xml"), then under the site.
  const under = new URL(got.url).pathname.replace(/\/$/, ""), spots = ["/feed", "/rss.xml", "/feed.xml", "/rss", "/index.xml", "/atom.xml", "/feed.atom", "/feed/rss/", "/feeds/all.xml"];
  const guesses = [...(under.split("/").length === 2 && !/\.\w+$/.test(under) ? [...spots.map((p) => origin + under + p), `${origin}${under}?format=rss`, `${origin}${under}.rss`] : []), ...spots.map((p) => origin + p), ...(under ? [] : ["/blog/feed", "/blog/rss.xml", "/blog.rss", "/blog?format=rss"].map((p) => origin + p))];
  const own = named.map((h) => new URL(h.replace(/&amp;/g, "&"), got.url).href);
  /** Why the feed the page names didn't answer, if it didn't: said instead of "no feed". */
  let namedError: string | undefined;
  /** The best so far. A feed with nothing in it, of comments or jobs, or long left behind by another of the site's (Quanta's
   *  first is from 2013) is only taken when there is no better one. */
  let best: Found | undefined;
  const live = (f: Found) => f.posts > 0 && !/^comments (?:on|for)\b/i.test(f.title) && (!f.newest || Date.now() - Date.parse(f.newest) < 180 * 86400_000);
  const better = (f: Found) => !best || (f.posts > 0 && (best.posts === 0 || Date.parse(f.newest ?? "") > Date.parse(best.newest ?? "") + 3 * 365 * 86400_000) && !/^comments (?:on|for)\b/i.test(f.title));
  for (const candidate of own.slice(0, 6)) {
    if (tried.has(candidate)) continue;
    tried.add(candidate);
    try {
      const f = found(await readFeed(candidate), origin);
      if (better(f)) best = f;
      if (live(f)) return f;
    } catch (e) {
      namedError ??= (e as Error).message;
    }
  }
  // A blog gone quiet is still the one he asked for: the site's own /feed may be another publication. One left behind for
  // years is not (Quanta's, James Clear's).
  if (best && best.posts > 0 && best.newest && Date.now() - Date.parse(best.newest) < 2 * 365 * 86400_000 && !/^comments (?:on|for)\b/i.test(best.title)) return best;
  // The link a page shows its readers ("RSS" in its foot), then the usual places, asked a few at a time: the first that answers.
  const domain = host(got.url).split(".").slice(-2).join(".");
  const shown = [...got.text.matchAll(/<a\b[^>]*\bhref=["']?([^"'\s>]+)/gi)].map((m) => m[1]!.replace(/&amp;/g, "&")).filter((h) => URL.canParse(h, got.url)).map((h) => new URL(h, got.url).href)
    .filter((h) => /^https?:/.test(h) && ((feedAddress(h) && new URL(h).host.endsWith(domain)) || PODCAST_FEED.test(h)) && !/comment|\b(?:jobs?|careers)\b/i.test(h) && !/(?:feedly|inoreader|wikipedia|facebook|linkedin|twitter|x)\.(?:com|org)/i.test(new URL(h).host));
  // Its writing before its podcast, kept on another host.
  const mine = shown.filter((h) => !PODCAST_FEED.test(h)), rest = [...new Set([...mine.slice(0, 6), ...guesses, ...shown.filter((h) => PODCAST_FEED.test(h)).slice(0, 3)])].filter((c) => !tried.has(c));
  for (let i = 0; i < rest.length; i += 6) {
    const answers = await Promise.all(rest.slice(i, i + 6).map(async (c) => {
      try {
        const f = await fetchText(c);
        if (!isFeedText(f.text) && !/(rss|atom)\+xml/.test(f.type)) return undefined;
        return found({ url: f.url, ...(await parseFeed(f.text, f.url)) }, origin);
      } catch {
        return undefined;
      }
    }));
    for (const f of answers) if (f && f.posts > 0 && better(f)) best = f;
    const first = answers.find((f) => f && live(f));
    if (first) return first;
  }
  if (best && best.posts > 0 && !(Date.now() - Date.parse(best.newest ?? "") > 2 * 365 * 86400_000)) return best;
  // A podcast's own site may name its feed nowhere, and link the show on Apple Podcasts.
  const listed = /\bhref=["'](https?:\/\/podcasts\.apple\.com\/[^"']*?\/id\d+)(?![^"']*[?&;]i=)/i.exec(got.text)?.[1];
  const behind = listed && (await showFeed(listed).catch(() => undefined));
  if (behind) {
    const f = await readFeed(behind).then((r) => found(r, origin), () => undefined);
    if (f && better(f)) return f;
  }
  if (best && (best.posts > 0 || !namedError)) return best;
  if (namedError) throw new Error(`${host(got.url)} has a feed, but it didn’t answer: ${namedError} Try again in a while.`);
  throw new Error(`Found no feed on ${host(got.url)}. If it only comes by email, sign up with an address from kill-the-newsletter.com and follow the feed it gives you.`);
}

// ---- Following

export async function followFeed(lib: Library, url: string, opts: { skills?: string[] } = {}): Promise<{ feed: Feed; already: boolean; found: Found }> {
  const f = await findFeed(url);
  return withLock(paths.lock(lib), () => {
    const feeds = listFeeds(lib);
    const had = feeds.find((x) => x.url === f.url);
    if (had) return { feed: had, already: true, found: f };
    const feed: Feed = { url: f.url, title: f.title, site: f.site, skills: opts.skills ?? [], followed_at: nowIso() };
    writeFeeds(lib, [...feeds, feed]);
    return { feed, already: false, found: f };
  });
}

// ---- Importing from another reader (OPML)

type Outline = { title: string; xmlUrl: string; htmlUrl?: string };

const unescape = (s: string) => s.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp|rsquo|lsquo|rdquo|ldquo|hellip|mdash|ndash);/gi, (_, e: string) =>
  e[0] === "#" ? ((n) => (n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ""))(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", hellip: "…", mdash: "—", ndash: "–" } as Record<string, string>)[e.toLowerCase()]!);

/** Every feed an OPML file lists, in its order, at any depth (Folo nests his folders in Articles, Videos…).
 *  An entry that isn't a web link (`rsshub://…`, `feed://…`) comes with why it can't be read. */
export function parseOpml(xml: string): (Outline & { refused?: string })[] {
  if (!/<opml\b/i.test(xml)) throw new Error("That file isn’t OPML. Export your subscriptions from your other reader as an OPML file and drop that.");
  // A quoted value may hold a ">" (XML allows it): the tag runs to the first one outside quotes.
  return [...xml.matchAll(/<outline\b((?:[^>"']|"[^"]*"|'[^']*')*)>/gi)].flatMap((m): (Outline & { refused?: string })[] => {
    const attr = (name: string) => {
      const v = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i").exec(m[1]!);
      return v ? unescape(v[1] ?? v[2] ?? "").trim() : undefined;
    };
    const xmlUrl = attr("xmlUrl");
    if (!xmlUrl) return [];
    const title = attr("title") || attr("text") || xmlUrl;
    if (!/^https?:\/\//i.test(xmlUrl) || !URL.canParse(xmlUrl))
      return [{ title, xmlUrl, refused: /^rsshub:/i.test(xmlUrl) ? "It is an RSSHub route, which Ore doesn’t use." : "It isn’t a web link Ore can read." }];
    return [{ title: attr("title") || attr("text") || host(xmlUrl), xmlUrl, htmlUrl: attr("htmlUrl") }];
  });
}

/** The same feed listed twice (Folo adds `?folo=…` to a second copy) is one: a tracking parameter and a closing
 *  slash don't make another feed; the rest of the query does (`?feed=rss2`, a search's `?q=`). */
const sameFeed = (url: string) => {
  if (!URL.canParse(url)) return url;
  const u = new URL(url);
  for (const k of [...u.searchParams.keys()]) if (k === "folo" || k.startsWith("utm_")) u.searchParams.delete(k);
  u.hash = "";
  return u.origin + u.pathname.replace(/\/$/, "") + u.search;
};

/** Where Ore reads an OPML entry from. An RSSHub route is never read (D107: unreliable, and it sees what he
 *  follows): a YouTube channel's own feed stands in, else the feed on its site. Known by its host's name
 *  (rsshub.app and the mirrors named for it); a self-hosted one under another name is read like any feed. */
async function opmlFeed(o: Outline): Promise<Found> {
  if (!/(^|\.)rsshub\./i.test(new URL(o.xmlUrl).host)) {
    try {
      return await findFeed(o.xmlUrl);
    } catch (e) {
      if (!o.htmlUrl || sameFeed(o.htmlUrl) === sameFeed(o.xmlUrl)) throw e;
      return await findFeed(o.htmlUrl).catch(() => {
        throw e;
      });
    }
  }
  const channel = o.htmlUrl && /^https:\/\/(?:www\.)?youtube\.com\/channel\/(UC[\w-]+)/.exec(o.htmlUrl)?.[1];
  if (channel) return findFeed(`https://www.youtube.com/feeds/videos.xml?channel_id=${channel}`);
  if (o.htmlUrl && /^https?:\/\/(?:www\.)?(?:x|twitter)\.com\//i.test(o.htmlUrl)) throw new Error("X has no feed Ore can read; it came through RSSHub, which Ore doesn’t use.");
  if (!o.htmlUrl) throw new Error("It came through RSSHub, which Ore doesn’t use, and names no site to look on.");
  return findFeed(o.htmlUrl).catch((e: Error) => {
    throw new Error(`It came through RSSHub, which Ore doesn’t use, and its site has no feed of its own: ${e.message}`);
  });
}

/** Follows every feed an OPML file lists (another reader's export), under the names he gave them there.
 *  What can't be followed says why; what he follows already is left as it is. */
export async function importOpml(lib: Library, xml: string, opts: { skills?: string[] } = {}): Promise<{ followed: Feed[]; already: Feed[]; skipped: { title: string; url: string; reason: string }[] }> {
  const seen = new Set<string>();
  const outlines = parseOpml(xml).filter((o) => !seen.has(sameFeed(o.xmlUrl)) && !!seen.add(sameFeed(o.xmlUrl)));
  if (!outlines.length) throw new Error("That OPML file lists no feeds.");
  // A few at a time: a whole reader's worth at once would look like an attack to the sites it shares a host with.
  const results: ({ found: Found } | { error: string })[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(6, outlines.length) }, async () => {
    for (let i = next++; i < outlines.length; i = next++) {
      const o = outlines[i]!;
      results[i] = o.refused ? { error: o.refused } : await opmlFeed(o).then((found) => ({ found }), (e: Error) => ({ error: e.message }));
    }
  }));
  return withLock(paths.lock(lib), () => {
    const feeds = listFeeds(lib);
    const followed: Feed[] = [];
    const already: Feed[] = [];
    const skipped: { title: string; url: string; reason: string }[] = [];
    const byFeed = new Map<Feed, Outline>();
    const direct = (o: Outline, f: { url: string }) => sameFeed(o.xmlUrl) === sameFeed(f.url);
    for (const [i, o] of outlines.entries()) {
      const r = results[i]!;
      if ("error" in r) {
        skipped.push({ title: o.title, url: o.xmlUrl, reason: r.error });
        continue;
      }
      const had = feeds.find((f) => sameFeed(f.url) === sameFeed(r.found.url));
      if (had) {
        // Two entries of this file reached the same feed: the one that names it directly gives its name, not one
        // found through its site (an RSSHub route).
        const at = followed.indexOf(had);
        if (at >= 0 && direct(o, r.found) && !direct(byFeed.get(had)!, had)) {
          const renamed = { ...had, title: o.title };
          feeds[feeds.indexOf(had)] = renamed;
          followed[at] = renamed;
          byFeed.set(renamed, o);
        } else if (at < 0 && !already.includes(had)) already.push(had);
        continue;
      }
      const feed: Feed = { url: r.found.url, title: o.title, site: r.found.site, skills: opts.skills ?? [], followed_at: nowIso() };
      feeds.push(feed);
      followed.push(feed);
      byFeed.set(feed, o);
    }
    if (followed.length) writeFeeds(lib, feeds);
    return { followed, already, skipped };
  });
}

function feedOf(feeds: Feed[], ref: string): Feed {
  const f = feeds.find((x) => x.url === ref) ?? feeds.find((x) => x.title.toLowerCase() === ref.toLowerCase());
  if (!f) throw new Error(`not following "${ref}" (\`ore feed\` lists them)`);
  return f;
}

/** Stops following; returns the feed so the app's Undo can follow it again where it was. */
export async function unfollowFeed(lib: Library, ref: string): Promise<{ feed: Feed; at: number }> {
  return withLock(paths.lock(lib), () => {
    const feeds = listFeeds(lib);
    const feed = feedOf(feeds, ref);
    const at = feeds.indexOf(feed);
    writeFeeds(lib, feeds.filter((f) => f !== feed));
    return { feed, at };
  });
}

/** Puts a feed back (Undo of unfollow) at its old place. */
export async function restoreFeed(lib: Library, feed: Feed, at: number): Promise<Feed[]> {
  return withLock(paths.lock(lib), () => {
    const feeds = listFeeds(lib).filter((f) => f.url !== feed.url);
    feeds.splice(Math.max(0, Math.min(at, feeds.length)), 0, FeedSchema.parse(feed));
    writeFeeds(lib, feeds);
    return feeds;
  });
}

/** His order for the By feed view: every followed feed once. */
export async function arrangeFeeds(lib: Library, order: string[]): Promise<Feed[]> {
  return withLock(paths.lock(lib), () => {
    const feeds = listFeeds(lib);
    if (order.length !== feeds.length || new Set(order).size !== order.length) throw new Error("give every followed feed once");
    const next = order.map((u) => feedOf(feeds, u));
    if (new Set(next).size !== feeds.length) throw new Error("give every followed feed once");
    writeFeeds(lib, next);
    return next;
  });
}

/** The longest word or phrase a feed mutes: longer is a sentence, which no title repeats. */
const MUTE_MAX = 80;

/** A feed's muted words as kept: spaces tidied, each once whatever its case, in his order. */
function muteList(words: string[]): string[] {
  const seen = new Set<string>();
  return words.map((w) => w.replace(/\s+/g, " ").trim()).filter((w) => {
    if (w.length > MUTE_MAX) throw new Error(`a muted word or phrase is at most ${MUTE_MAX} characters`);
    return w && !seen.has(w.toLowerCase()) && !!seen.add(w.toLowerCase());
  });
}

/** Whether a title holds one of the words: any case, as a whole word or phrase ("sponsor" is not "sponsors",
 *  "C" is not "C++"), so a short word never hides posts he wants. */
export function mutes(words: readonly string[] | undefined, title: string): boolean {
  if (!words?.length) return false;
  const text = title.replace(/\s+/g, " ");
  return words.some((w) => new RegExp(`(?<![\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}+#])`, "iu").test(text));
}

export async function setFeed(lib: Library, ref: string, patch: { title?: string; skills?: string[]; mute?: string[] }): Promise<Feed> {
  return withLock(paths.lock(lib), () => {
    const feeds = listFeeds(lib);
    const feed = feedOf(feeds, ref);
    const title = patch.title?.replace(/\s+/g, " ").trim();
    if (patch.title !== undefined && !title) throw new Error("a feed needs a name");
    const next: Feed = { ...feed, ...(title ? { title } : {}), ...(patch.skills ? { skills: patch.skills } : {}) };
    if (patch.mute) {
      const mute = muteList(patch.mute);
      if (mute.length) next.mute = mute;
      else delete next.mute;
    }
    writeFeeds(lib, feeds.map((f) => (f === feed ? next : f)));
    return next;
  });
}

// ---- Posts

/** Fetches every feed (or the named ones) and caches their posts; a feed that fails keeps its last
 *  posts and says why. Also clears previews left behind. */
export async function refreshFeeds(lib: Library, only?: string[], turn: Turn = (f) => f()): Promise<{ checked: number; failed: { feed: string; error: string }[] }> {
  // Reserve an order on disk, shared by separate CLI processes. Never hold the
  // library lock over the network; later refreshes and Follow can still finish.
  const { feeds, generation } = await turn(() => withLock(paths.lock(lib), () => {
    const feeds = listFeeds(lib).filter((f) => !only?.length || only.includes(f.url));
    const cache = readCache(lib);
    const generation = (cache.generation ?? 0) + 1;
    cache.generation = generation;
    writeAtomic(cachePath(lib), JSON.stringify(cache));
    return { feeds, generation };
  }));
  const results = await Promise.all(
    feeds.map(async (f) => {
      try {
        const parsed = await readFeed(f.url);
        return { f, posts: listed(f, parsed.posts, Date.now(), 86400_000).slice(0, PER_FEED).map((p) => ({ ...p, feed: f.url })) };
      } catch (e) {
        return { f, error: (e as Error).message };
      }
    }),
  );
  await turn(async () => {
    await withLock(paths.lock(lib), () => {
      const all = listFeeds(lib);
      const cache = readCache(lib);
      const now = nowIso();
      for (const r of results) {
        if (!all.some((f) => f.url === r.f.url && f.followed_at === r.f.followed_at)) continue;
        const prev = cache.feeds[r.f.url];
        if ((prev?.generation ?? 0) > generation) continue;
        cache.feeds[r.f.url] = "error" in r
          ? { generation, checked_at: now, error: r.error, ...(prev && !prev.error ? { failing_since: now } : prev?.failing_since ? { failing_since: prev.failing_since } : {}), posts: prev?.posts ?? [] }
          : { generation, checked_at: now, posts: r.posts };
      }
      for (const url of Object.keys(cache.feeds)) if (!all.some((f) => f.url === url)) delete cache.feeds[url];
      writeAtomic(cachePath(lib), JSON.stringify(cache));
    });
    await clearPreviews(lib);
    clearKeptLater(lib);
  });
  return { checked: feeds.length, failed: results.flatMap((r) => ("error" in r ? [{ feed: r.f.url, error: r.error! }] : [])) };
}

type ReadMark = { url: string; at: string; unread?: boolean };

/** Which posts he has read: the latest mark per post wins, across devices. */
function readSet(lib: Library): Set<string> {
  const last = new Map<string, ReadMark>();
  for (const m of readLog<ReadMark>(readPath(lib))) {
    const key = linkKey(m.url);
    const prev = last.get(key);
    if (!prev || m.at >= prev.at) last.set(key, m);
  }
  return new Set([...last.entries()].filter(([, m]) => !m.unread).map(([key]) => key));
}

export function markRead(lib: Library, urls: string[], read = true): void {
  const at = nowIso();
  for (const url of urls) appendJsonl(deviceLog(readPath(lib)), read ? { url, at } : { url, at, unread: true });
}

// ---- Later: a post worth learning from that he has no time for today. It stays in the Feed past the
// fourteen days, until he keeps it as a source or takes it off. The mark carries the post, since the
// cache drops a post once its feed stops listing it or it turns two weeks old.

type LaterPost = Post & { feed_title: string };
type LaterMark = { url: string; at: string; off?: boolean; post?: LaterPost };

/** Each post ever put on Later: whether it is on now (the latest mark wins, across devices) and the post as last saved. */
function laterMarks(lib: Library): Map<string, { on: boolean; post?: LaterPost }> {
  const last = new Map<string, LaterMark>();
  const posts = new Map<string, LaterMark>();
  for (const m of readLog<LaterMark>(laterPath(lib))) {
    const key = linkKey(m.url);
    const prev = last.get(key);
    if (!prev || m.at >= prev.at) last.set(key, m);
    if (m.post && (!posts.has(key) || m.at >= posts.get(key)!.at)) posts.set(key, m);
  }
  return new Map([...last].map(([key, m]) => [key, { on: !m.off, post: posts.get(key)?.post }]));
}

/** Puts posts on Later, or takes them off. A link that is no post of the Feed is refused, and then none is marked. */
export function markLater(lib: Library, urls: string[], on = true): void {
  const at = nowIso();
  if (!on) return urls.forEach((url) => appendJsonl(deviceLog(laterPath(lib)), { url, at, off: true }));
  const titles = new Map(listFeeds(lib).map((f) => [f.url, f.title]));
  const cached = new Map(Object.values(readCache(lib).feeds).flatMap((c) => c.posts).filter((p) => titles.has(p.feed)).map(({ summary: _, ...p }) => [linkKey(p.url), { ...p, feed_title: titles.get(p.feed)! }]));
  const marks = laterMarks(lib);
  const posts = urls.map((url) => {
    const post = cached.get(linkKey(url)) ?? marks.get(linkKey(url))?.post;
    if (!post) throw new Error(`"${url}" is not a post in the Feed (\`ore feed\` lists them)`);
    return post;
  });
  for (const post of posts) appendJsonl(deviceLog(laterPath(lib)), { url: post.url, at, post } satisfies LaterMark);
}

/** A Later post he kept as a source is done with Later: its mark is cleared, so it never returns if the source goes. */
export function clearKeptLater(lib: Library): void {
  const on = [...laterMarks(lib)].filter(([, m]) => m.on);
  if (!on.length) return;
  const kept = new Set<string>();
  const links = new Set(on.map(([key]) => key));
  for (const { meta, unavailable } of sourceCatalog(lib)) {
    if (unavailable || meta.preview || !meta.url || !links.has(linkKey(meta.url))) continue;
    // Clearing a mark is a write. Check the file, even when the catalog matched.
    const item = findItem(lib, meta.id);
    if (!item.meta.preview && item.meta.url) kept.add(linkKey(item.meta.url));
  }
  const done = on.filter(([key]) => kept.has(key)).map(([key, m]) => m.post?.url ?? key);
  if (done.length) markLater(lib, done, false);
}

/** `teach`: the AI's one line on what the post would teach him, when it has one (D384). */
export type FeedPost = Post & { read: boolean; feed_title: string; preview?: string; later?: true; teach?: string };
/** `kept`: how many posts of the last two weeks he kept as sources, so an empty Feed can say where they went. */
export type FeedView = { feeds: (Feed & { checked_at?: string; error?: string })[]; posts: FeedPost[]; kept: number };

/** The Feed: posts from the last two weeks and the ones he put on Later (`later`), newest first, without the ones he kept as sources. */
export function feedView(lib: Library, now = new Date(), withSummary = false, catalog?: Pick<SourceRow, "meta">[]): FeedView {
  const feeds = listFeeds(lib);
  const cache = readCache(lib);
  const read = readSet(lib);
  const later = new Map([...laterMarks(lib)].filter(([, m]) => m.on));
  const teach = readTeach(lib).lines;
  const seen = new Set<string>();
  const all = feeds
    // A muted post is left out, unless he put it on Later himself.
    .flatMap((f) => {
      const posts = cache.feeds[f.url]?.posts ?? [];
      const shown = new Set(listed(f, posts, now.getTime()));
      return posts.filter((p) => later.has(linkKey(p.url)) || !mutes(f.mute, p.title)).map((p) => ({ ...p, feed_title: f.title, listed: shown.has(p) }));
    })
    // After the feeds' own posts, so a Later post still listed shows as its feed has it now.
    .concat([...later.values()].flatMap((m) => (m.post ? [{ ...m.post, feed_title: feeds.find((f) => f.url === m.post!.feed)?.title ?? m.post.feed_title, listed: false }] : [])));
  // Active and archived sources both count. A preview is still a post. An empty
  // Feed needs neither a catalog nor a file walk, even on a brand new library.
  const kept = new Set<string>();
  const previews = new Map<string, string>();
  if (all.length) for (const { meta } of catalog ?? sourceCatalog(lib)) {
    if (!meta.url) continue;
    const key = linkKey(meta.url);
    if (meta.preview) previews.set(key, meta.id);
    else kept.add(key);
  }
  // The recent posts he kept as sources: they leave the Feed, and an empty Feed says where they went.
  const saved = new Set(all.filter((p) => p.listed && kept.has(linkKey(p.url))).map((p) => linkKey(p.url)));
  const posts = all
    // A post with no date counts as new until the feed stops listing it.
    .filter((p) => !kept.has(linkKey(p.url)) && (later.has(linkKey(p.url)) || p.listed) && !seen.has(linkKey(p.url)) && seen.add(linkKey(p.url)))
    .map(({ summary, listed: _, ...p }): FeedPost => ({ ...p, ...(withSummary && summary ? { summary } : {}), ...(teach[p.url]?.line ? { teach: teach[p.url]!.line } : {}), read: read.has(linkKey(p.url)), ...(previews.has(linkKey(p.url)) ? { preview: previews.get(linkKey(p.url)) } : {}), ...(later.has(linkKey(p.url)) ? { later: true } : {}) }))
    .sort((a, b) => (b.published ?? "").localeCompare(a.published ?? ""));
  const errorOf = (c: Cache["feeds"][string] | undefined) => (c?.error && !(c.failing_since && now.getTime() - Date.parse(c.failing_since) < QUIET_MS) ? c.error : undefined);
  return { feeds: feeds.map((f) => ({ ...f, checked_at: cache.feeds[f.url]?.checked_at, error: errorOf(cache.feeds[f.url]) })), posts, kept: saved.size };
}

// ---- What a post would teach him: one AI line per post (`ai/teach.ts`), kept here in the disposable index.

/** `started`: when a run began, while it is in flight. `lines`: by post link; an empty line is a post asked about
 *  that had nothing true to say. */
export type TeachCache = { started?: string; lines: Record<string, { line: string; ai: AiStamp; at: string }> };

export function readTeach(lib: Library): TeachCache {
  try {
    const c = JSON.parse(readFileSync(teachPath(lib), "utf8")) as Partial<TeachCache>;
    return { ...(typeof c.started === "string" ? { started: c.started } : {}), lines: c.lines && typeof c.lines === "object" ? c.lines : {} };
  } catch {
    return { lines: {} };
  }
}

export const saveTeach = (lib: Library, update: (c: TeachCache) => TeachCache): Promise<void> =>
  withLock(paths.lock(lib), () => writeAtomic(teachPath(lib), JSON.stringify(update(readTeach(lib)))));

/** Opens a post to read: marks it read and returns the source to show, a preview unless he already
 *  kept it. Filed under its feed's skills if he keeps it. */
export async function openPost(lib: Library, url: string): Promise<Item> {
  const post = Object.values(readCache(lib).feeds).flatMap((c) => c.posts).find((p) => p.url === url) ?? laterMarks(lib).get(linkKey(url))?.post;
  const feed = post && listFeeds(lib).find((f) => f.url === post.feed);
  const item = await addSource(lib, url, { preview: true, skills: feed?.skills, published: post?.published });
  markRead(lib, [url]);
  return item;
}

/** The Undo receipt stays on one device. The captured text digest travels
 *  with the post, so a Finder edit still counts as his work on another. */
function hasHisWork(item: Item) {
  const waiting = readdirSync(item.dir).some(waitingForDetails);
  if (waiting) throw new Error("This post’s notes or highlights are in iCloud. Download them and try again.");
  return sha256(item.body) !== item.meta.text_sha256 || readAnnotations(item).some((a) => a.status !== "deleted") || readNotes(item).trim() !== "";
}

/** Leaving a previewed post keeps his work and drops an untouched preview.
 *  A guarded Undo leaves the preview available for Redo until normal cleanup.
 *  Decide under the lock so a note or highlight saved while this waited keeps it. */
export async function closePost(lib: Library, id: string): Promise<"kept" | "dropped" | "source" | "preview"> {
  return (await closePreview(lib, id))!;
}

async function closePreview(lib: Library, id: string, expiredBefore?: number) {
  const r = await withLock(paths.lock(lib), () => {
    const item = findItem(lib, id);
    if (!item.meta.preview) return "source";
    // Even a damaged catalog cannot authorize deletion. Check age and contents under the lock.
    if (expiredBefore !== undefined && !(Date.parse(item.meta.preview) <= expiredBefore)) return;
    if (hasHisWork(item)) return "kept";
    const redo = redoVersion(lib, item);
    if (redo === "changed") return "kept";
    if (redo && expiredBefore === undefined) return "preview";
    rmSync(item.dir, { recursive: true, force: true });
    if (redo) forgetPreview(lib, item);
    return "dropped";
  });
  if (r === "kept") await keepPreview(lib, id);
  if (r === "kept" || r === "source") clearKeptLater(lib);
  return r;
}

/** Return an open post to a preview when he cancels its only highlight (D15)
 *  or undoes an import. Only while the feed or Later still lists it, before
 *  he finishes it and with none of his work left in it (D107). */
export async function unkeepPost(lib: Library, id: string, expectedVersion?: string): Promise<boolean> {
  return withLock(paths.lock(lib), () => {
    const item = findItem(lib, id);
    const m = item.meta;
    if (m.preview || m.status === "done" || !m.url) return false;
    // Ask what Feed would list without the saved source. An old cache or a cleared Later mark offers no way back.
    const key = linkKey(m.url);
    if (!feedView(lib, new Date(), false, []).posts.some((p) => linkKey(p.url) === key)) return false;
    // The receipt covers the entire document, including hand edits to its body.
    if (expectedVersion !== undefined && !sameKeptPost(lib, item, expectedVersion)) return false;
    if (hasHisWork(item)) return false;
    const saved = stringifyFrontmatter({ ...m, preview: nowIso() }, item.body);
    if (expectedVersion) releaseForRedo(lib, item, expectedVersion, saved);
    else writeAtomic(item.docPath, saved);
    return true;
  });
}

/** Previews the app left behind (it quit with one open): kept if they hold his work, else deleted. */
export async function clearPreviews(lib: Library, now = Date.now()): Promise<void> {
  const before = now - PREVIEW_MS;
  for (const { meta, unavailable } of sourceCatalog(lib)) {
    if (unavailable || !meta.preview || !(Date.parse(meta.preview) <= before)) continue;
    try {
      await closePreview(lib, meta.id, before);
    } catch {
      // Cleanup is best effort. A missing or unreadable post must not hold up other subscriptions.
    }
  }
}
