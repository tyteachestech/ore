import { pageNodes } from "./json-ld.ts";
import { parseHTML } from "linkedom";
import { cleanDate, unreachable } from "./check.ts";
import { AUDIO_TYPES } from "./hear.ts";
import { languageTag } from "./language.ts";
import { episodeHeading } from "./web.ts";

// Audio and podcast episodes (D96 phase 3): their pages and feeds. Hearing the speech itself is hear.ts.

export * from "./hear.ts";

export interface Episode {
  audio: string;
  title?: string;
  show?: string;
  published?: string;
  /** The speech's language as its feed or episode names it ("es-419"), so it is heard in it. */
  language?: string;
  /** The episode's or show's own picture, where the directory or page names one. */
  artwork?: string;
  /** The episode's show notes, as Apple's directory gives them. */
  description?: string;
}

const feedLanguage = (xml: string) => {
  const tag = xml.match(/<(language|itunes:language)>([\s\S]*?)<\/\1>/i)?.[2];
  return languageTag(tag && decodeXml(tag.trim()));
};

/** The language a show's feed names, read only as far as its channel's own tags: a long-running
 *  show's feed can be many megabytes of episodes. */
async function showLanguage(feed: string, fetcher: typeof fetch): Promise<string | undefined> {
  const res = await fetcher(feed).catch(() => null);
  if (!res?.ok || !res.body) return undefined;
  const reader = res.body.getReader();
  const text = new TextDecoder();
  let head = "";
  while (!/<\/(?:itunes:)?language>|<item\b/i.test(head) && head.length < 1_000_000) {
    const { done, value } = await reader.read().catch(() => ({ done: true, value: undefined }));
    if (done || !value) break;
    head += text.decode(value, { stream: true });
  }
  void reader.cancel().catch(() => {});
  return feedLanguage(head);
}

const APPLE = /^https?:\/\/podcasts\.apple\.com\/.*\/id(\d+)\b.*[?&]i=(\d+)/;
const SPOTIFY = /^https?:\/\/open\.spotify\.com\/episode\//;

/** An episode link's audio file and what the page says about it: Apple Podcasts through Apple's
 *  lookup, other players (Overcast, Pocket Casts, a show's own page) through the audio the page links. */
export async function episode(url: string, fetcher: typeof fetch = fetch): Promise<Episode> {
  if (SPOTIFY.test(url)) return spotify(url, fetcher);
  const apple = url.match(APPLE);
  if (apple) {
    // Apple's lookup finds episodes by their show (the path's id), not by the episode's own id.
    const res = await fetcher(`https://itunes.apple.com/lookup?id=${apple[1]}&entity=podcastEpisode&limit=200`).catch(() => null);
    const results = res?.ok ? (((await res.json()) as { results?: Record<string, string>[] }).results ?? []) : [];
    const hit = results.find((r) => String(r.trackId) === apple[2] && r.episodeUrl);
    // The show's own feed names the language it speaks.
    const feed = results.find((r) => r.feedUrl)?.feedUrl;
    if (!hit) return older(url, results.find((r) => r.feedUrl), fetcher);
    return { audio: hit.episodeUrl!, title: hit.trackName, show: hit.collectionName, published: hit.releaseDate, artwork: hit.artworkUrl600 ?? hit.artworkUrl160, language: feed ? await showLanguage(feed, fetcher) : undefined, description: hit.description ?? hit.shortDescription };
  }
  const res = await fetcher(url, { headers: { "user-agent": "Mozilla/5.0 (Macintosh)" } }).catch(() => null);
  const pocket = POCKET.test(url) ? await pocketCasts(res?.url || url, fetcher) : undefined;
  if (pocket) {
    await res?.body?.cancel().catch(() => {});
    return pocket;
  }
  if (!res) return unreachable(new URL(url).host)(undefined);
  const html = res.ok ? await res.text() : "";
  const meta = metaOf(html);
  const audio = pageAudio(html, url, true);
  // A page that wouldn't open was never read, so it doesn't say the audio is missing from it.
  if (!audio && !res.ok) throw new Error(`${new URL(url).host} wouldn’t open that page for Ore (it answered ${res.status}). Add the episode’s Apple Podcasts link, or its audio file, instead.`);
  if (!audio) throw new Error("Couldn’t find the episode’s audio on that page. Add the Apple Podcasts link to the episode, or its audio file, instead.");
  return { audio, title: meta("og:title"), show: meta("og:site_name"), published: cleanDate(meta("article:published_time")), artwork: meta("og:image"), language: pageAudioLanguage(html) };
}

const POCKET = /^https?:\/\/(?:pca\.st|(?:play\.)?pocketcasts\.com)\//;
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

/** A Pocket Casts episode (F2193). Its page answers anything but a browser with 403, but the address it lands on
 *  names the show and the episode, and Pocket Casts' public list of the show's episodes has the audio. */
async function pocketCasts(landed: string, fetcher: typeof fetch): Promise<Episode | undefined> {
  const m = landed.match(new RegExp(`/(${UUID})/(?:[^/]+/)?(${UUID})(?:[/?#]|$)`));
  if (!m) return undefined;
  const res = await fetcher(`https://podcast-api.pocketcasts.com/podcast/full/${m[1]}`).catch(() => null);
  type Show = { podcast?: { title?: string; author?: string; episodes?: { uuid?: string; title?: string; url?: string; published?: string }[] } };
  const show = res?.ok ? ((await res.json().catch(() => ({}))) as Show).podcast : undefined;
  const ep = show?.episodes?.find((e) => e.uuid === m[2]);
  if (!ep?.url) return undefined;
  // Its list names no language; the show's public feed does.
  const feed = show?.title ? await publicFeed(show.title, fetcher) : undefined;
  return { audio: ep.url, title: ep.title, show: show?.title, published: cleanDate(ep.published), language: feed ? await showLanguage(feed, fetcher) : undefined };
}

/** An Apple Podcasts episode the lookup no longer lists (it gives a show's newest 200; a daily show
 *  passes that in a year): Apple's page names the episode and its day, and the show's public feed, which
 *  keeps every episode, has its audio (F62). */
async function older(url: string, show: Record<string, string> | undefined, fetcher: typeof fetch): Promise<Episode> {
  const gone = "Couldn’t find that episode’s audio on Apple Podcasts. Add the episode from the show’s own site instead.";
  if (!show?.feedUrl) throw new Error(gone);
  const res = await fetcher(url, { headers: { "user-agent": "Mozilla/5.0 (Macintosh)" } }).catch(() => null);
  const html = res?.ok ? await res.text() : "";
  // Only the episode's own page: a link Apple no longer knows answers with the show's.
  let ld: { "@type"?: string; name?: string; datePublished?: string } = {};
  try {
    ld = JSON.parse(html.match(/<script[^>]*type=["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/i)?.[1] ?? "{}");
  } catch {}
  const title = ld["@type"] === "PodcastEpisode" ? ld.name : undefined;
  if (!title) throw new Error(gone);
  const found = await inFeed(show.feedUrl, title, ld.datePublished, fetcher);
  if (!found.audio) throw new Error(`Couldn’t find “${title}” in ${show.collectionName ?? "the show"}’s feed. Add the episode from the show’s own site instead.`);
  return { audio: found.audio, title, show: show.collectionName, published: ld.datePublished, artwork: show.artworkUrl600 ?? show.artworkUrl160, language: found.language };
}

/** An episode's audio in its show's public feed: the item with that title (of that day, when the show
 *  reused the title), or the only one of that day when the title was edited since. */
async function inFeed(feed: string, title: string, published: string | undefined, fetcher: typeof fetch): Promise<{ audio?: string; language?: string }> {
  const xml = await (await fetcher(feed).catch(() => null))?.text().catch(() => "") ?? "";
  const items = [...xml.matchAll(/<item\b[\s\S]*?<\/item>/g)].map((m) => ({
    title: decodeXml(m[0].match(/<title\b[^>]*>([\s\S]*?)<\/title>/)?.[1] ?? ""),
    audio: m[0].match(/<enclosure\b[^>]*\burl\s*=\s*(?:"([^"]+)"|'([^']+)')/)?.slice(1).find(Boolean),
    day: (() => {
      const t = Date.parse(m[0].match(/<pubDate>([^<]+)<\/pubDate>/)?.[1] ?? "");
      return Number.isNaN(t) ? undefined : new Date(t).toISOString().slice(0, 10);
    })(),
  }));
  const want = words(title);
  const sameDay = published ? items.filter((i) => i.audio && i.day === published.slice(0, 10)) : [];
  const named = items.filter((i) => i.audio && words(i.title) === want);
  const hit = named.find((i) => sameDay.includes(i)) ?? named[0] ?? (sameDay.length === 1 ? sameDay[0] : undefined);
  return { audio: hit?.audio && decodeXml(hit.audio), language: feedLanguage(xml) };
}

/** What an episode's page leaves out but the show's feed it links says (F987): the day the item with this
 *  recording came out, and that item's own author (never the show's, which is its publisher). The item is
 *  found by its recording, so a feed of other episodes gives nothing. At most three feeds are read. */
export async function feedFacts(html: string, base: string, audio: string, fetcher: typeof fetch = fetch): Promise<{ published?: string; author?: string }> {
  const hrefs = [...html.matchAll(/<(?:link|a)\b[^>]*>/gi)].flatMap((m) => {
    const href = m[0].match(/\bhref\s*=\s*["']([^"']+)["']/i)?.[1];
    return href && (/(rss|atom)\+xml/i.test(m[0]) || /(?:\.xml|\.rss|\/(?:feed|rss)\/?)(?:[?#]|$)/i.test(href)) ? [href] : [];
  });
  const feeds = [...new Set(hrefs.flatMap((h) => { try { return [new URL(decodeXml(h), base).href]; } catch { return []; } }))].slice(0, 3);
  const same = (a: string) => { try { const u = new URL(decodeXml(a)), v = new URL(audio); return u.host + u.pathname === v.host + v.pathname; } catch { return false; } };
  for (const feed of feeds) {
    const res = await fetcher(feed, { signal: AbortSignal.timeout(8000) }).catch(() => null);
    const xml = res?.ok ? await res.text().catch(() => "") : "";
    const item = [...xml.matchAll(/<item\b[\s\S]*?<\/item>/g)].map((m) => m[0]).find((i) => same(i.match(/<enclosure\b[^>]*\burl\s*=\s*(?:"([^"]+)"|'([^']+)')/)?.slice(1).find(Boolean) ?? ""));
    if (!item) continue;
    const t = Date.parse(item.match(/<pubDate>([^<]+)<\/pubDate>/)?.[1] ?? "");
    const author = decodeXml(item.match(/<(?:itunes:author|dc:creator)\b[^>]*>([\s\S]*?)<\/(?:itunes:author|dc:creator)>/)?.[1] ?? "").trim();
    return { published: Number.isNaN(t) ? undefined : new Date(t).toISOString().slice(0, 10), author: author || undefined };
  }
  return {};
}

/** A page's `<meta>` values by property or name, in either attribute order: pages write `content`
 *  before `property` as often as after it. */
function metaOf(html: string): (p: string) => string | undefined {
  const tags = html.match(/<meta\b[^>]*>/gi) ?? [];
  const attr = (tag: string, name: string) => tag.match(new RegExp(`\\b${name}\\s*=\\s*["']([^"']*)["']`, "i"))?.[1];
  return (p) => tags.map((t) => ((attr(t, "property") ?? attr(t, "name"))?.toLowerCase() === p ? attr(t, "content") : undefined)).find(Boolean);
}

/** An audio file by its address: the types the Mac hears (AUDIO_TYPES), never a video. A player's own
 *  page (Overcast, Pocket Casts) may name the type mid-path (`/ep13.mp3/stream`). */
const AUDIO_FILE = new RegExp(`\\.(?:${AUDIO_TYPES.join("|")})(?:[?#]|$)`, "i");
const AUDIO_ANYWHERE = new RegExp(`\\.(?:${AUDIO_TYPES.join("|")})(?:[/?#]|$)`, "i");
/** A section on its own can be the show's index. Compound sections can also be news categories. */
const EPISODE_PATH = /\/(?:podcasts?|episodes?)\/[^/]+/i;
const COMPOUND_EPISODE_PATH = /\/(?:podcasts?|episodes?)[_-][\p{L}\p{N}][^/]*\/[^/]+/iu;
const PODCAST_HOST = /^podcasts?\./i;
/** A Megaphone episode id (SAM9228418236): letters, then digits. A playlist or show path is not one. */
const MEGAPHONE_ID = /^[A-Z]{2,}\d{6,}$/;

/** The audio a web page is the episode of, or undefined when the page is only an article (D92,
 *  D122, D167). The page is an episode when its JSON-LD's page-level node (or one in its @graph) is a
 *  PodcastEpisode or RadioEpisode whose media is audio, or its `og:type` says episode and `og:audio`
 *  names the file, or its share card is a player whose stream is audio (`twitter:player:stream`);
 *  otherwise only when an episode path or a page on a podcast host offers one audio.
 *  Compound paths also need a named episode and a single native audio player as the page's only media.
 *  Look for `og:audio`, an `<audio>` file or a Megaphone player first, then for audio download links.
 *  So a news story that plays a clip, or offers a read-aloud of itself (a bare `og:audio`, an
 *  AudioObject beside its Article), stays the article, as does a show's index with a featured player.
 *  One file counts once (see `add`). `player` is an episode link's own page (Overcast, Pocket Casts):
 *  any audio it plays is the episode, at any address, its first one if it plays several. */
export function pageAudio(html: string, url: string, player = false): string | undefined {
  const abs = (u: string | undefined) => {
    try {
      return u ? new URL(u.replace(/&amp;/g, "&"), url).href : undefined;
    } catch {
      return undefined;
    }
  };
  const meta = metaOf(html);
  const og = abs(meta("og:audio") ?? meta("og:audio:url") ?? meta("og:audio:secure_url"));
  const episode = ldEpisode(html);
  // A share card that is a player for one sound file (Buzzsprout's and Transistor's episode pages) says the same.
  const stream = /^audio\//i.test(meta("twitter:player:stream:content_type") ?? "") ? abs(meta("twitter:player:stream")) : undefined;
  // So does the one download button on an episode's page of a show's site on Transistor (its transcript has a page of its own).
  const button = /\/transcript\/?$/.test(new URL(url).pathname) ? null : html.match(/<a\b[^>]*\bclass="site-episode-download"[^>]*>/gi);
  const download = button?.length === 1 ? abs(button[0].match(/\bhref="([^"]+)"/)?.[1]) : undefined;
  const declared = episode?.audio ?? (og && /episode/i.test(meta("og:type") ?? "") && AUDIO_FILE.test(og) ? og : undefined) ?? stream ?? download;
  if (declared) return abs(declared);
  // A player's own og:audio is its episode, whatever its address looks like (as before D215).
  if (player && og) return og;
  // WordPress's podcast plugin draws its player on an episode's own page, at any address (Lex Fridman's). One beside
  // an article, on the show's About page or in a list is the show's latest: WordPress names those on its body.
  const drawn = () => /\bpowerpress_player\b/.test(html) && [...parseHTML(html).document.querySelectorAll(".powerpress_player")].some((p) => !p.closest("aside, nav, footer, .sidebar, #sidebar, .widget-area, .widget"));
  const other = /<body\b[^>]*\bclass="(?:[^"]*\s)?(?:page|archive|blog|home|search)[\s"]/i.test(html);
  if (!player && !(new URL(url).pathname !== "/" && !other && drawn())) {
    const { hostname, pathname } = new URL(url);
    if (!EPISODE_PATH.test(pathname) && !(PODCAST_HOST.test(hostname) && pathname !== "/")) {
      if (!COMPOUND_EPISODE_PATH.test(pathname)) return undefined;
      const { document } = parseHTML(html);
      const media = document.querySelectorAll("audio, video, iframe, embed, object");
      if (media.length !== 1 || !media[0]?.matches("audio")) return undefined;
      const title = document.title;
      // Some shows put their name in the browser title and the episode's title above the player.
      if (!episode?.title && !/\b(?:episode|episodio)(?:\s+\d|\s*[:#]\s*\S)/i.test(title) &&
          !(/\bpodcasts?\b/i.test(title) && episodeHeading(html, url, title) !== title)) return undefined;
    }
  }
  const isAudio = (u: string) => (player ? AUDIO_ANYWHERE : AUDIO_FILE).test(new URL(u).pathname);
  // One episode under two addresses counts once: the same file in another format or under another
  // query string, or behind a redirector (`…/redirect.mp3/traffic.megaphone.fm/ID.mp3`), is known by
  // its own name, the last part of its address without the type.
  const found = new Map<string, string>();
  const add = (u: string | undefined) => {
    if (!u || !/^https?:/.test(u) || !isAudio(u)) return;
    const key = (new URL(u).pathname.split("/").filter(Boolean).pop() ?? u).replace(/\.\w+$/, "").toLowerCase();
    if (!found.has(key)) found.set(key, u);
  };
  add(og);
  const src = (tag: string) => tag.match(/\bsrc\s*=\s*["']([^"']+)["']/i)?.[1];
  for (const m of html.matchAll(/<audio\b([^>]*)>([\s\S]*?)<\/audio>/gi)) {
    // A clip that asks for money (99% Invisible's thank-you) is not the episode.
    if (/\b(?:id|class)\s*=\s*["'][^"']*donat/i.test(m[1]!)) continue;
    // One player: its own file, else the first of its sources the Mac hears.
    const own = abs(src(m[1]!));
    add(own && isAudio(own) ? own : (m[2]!.match(/<source\b[^>]*>/gi) ?? []).map((t) => abs(src(t))).find((u) => u && isAudio(u)));
  }
  // A player's page may hold its file in a bare <source>, outside an <audio>.
  if (player) for (const m of html.matchAll(/<source\b[^>]*>/gi)) add(abs(src(m[0])));
  for (const m of html.matchAll(/<iframe\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi)) {
    const u = abs(m[1]!);
    if (!u || !/^(?:playlist|player)\.megaphone\.fm$/.test(new URL(u).host)) continue;
    const id = new URL(u).searchParams.get("e") ?? new URL(u).pathname.split("/").filter(Boolean).join("/");
    if (MEGAPHONE_ID.test(id)) add(`https://traffic.megaphone.fm/${id}.mp3`);
  }
  if (player) return [...found.values()][0];
  // A player drawn by script holds its recording on its own element (Oxford's `<div class="…-audio" data-url="….mp3">`).
  // Only on an element named for a player or audio: a card for another episode can carry one too. Two naming two
  // recordings is a list, not an episode: the count below refuses it.
  if (found.size === 0) for (const m of html.matchAll(/<[a-z][^>]*\sdata-url\s*=\s*(?:"([^"]+)"|'([^']+)')[^>]*>/gi)) if (/\bclass\s*=\s*["'][^"']*(?:audio|player)/i.test(m[0])) add(abs(m[1] ?? m[2]));
  // A page can offer the recording as a download beside a video of the same episode, both under one name
  // (Oxford's `…/talk.mp3` and `…/talk.mp4`). A lone audio link (a series page's latest, a story's clip) is not
  // enough: only one with its video twin is the episode.
  if (found.size === 0) {
    const links = [...html.matchAll(/<a(?=\s)[^>]*?\shref\s*=\s*(?:"([^"]+)"|'([^']+)')/gi)].map((m) => abs(m[1] ?? m[2])).filter((u): u is string => !!u && /^https?:/.test(u));
    const stem = (u: string) => new URL(u).pathname.replace(/\.\w+$/, "").toLowerCase();
    const videos = new Set(links.filter((u) => /\.(?:mp4|m4v|mov|webm)$/i.test(new URL(u).pathname)).map(stem));
    for (const u of links) if (videos.has(stem(u))) add(u);
    // Or as the page's own address with "/download" after it, which leads to the file.
    const own = links.find((u) => stem(u).replace(/\/$/, "") === `${new URL(url).pathname.replace(/\/$/, "").toLowerCase()}/download`);
    if (!found.size && own) return own;
  }
  return found.size === 1 ? [...found.values()][0] : undefined;
}

/** The spoken language of the episode whose audio pageAudio chooses. A site's UI language is not
 *  evidence of what its recording speaks; only the episode's own inLanguage is used. */
export function pageAudioLanguage(html: string): string | undefined {
  return ldEpisode(html)?.language;
}

/** The audio a page's JSON-LD names as the page's own: a page-level (or @graph) PodcastEpisode's or
 *  RadioEpisode's `associatedMedia` or `audio`, when it is audio by its address or `encodingFormat`,
 *  and the spoken language declared on that same episode. An episode with no media metadata can
 *  still name the recording in its own player. */
function ldEpisode(html: string): Partial<Pick<Episode, "audio" | "language" | "title">> | undefined {
  const media = (v: unknown): string | undefined =>
    [v].flat().flatMap((m) => {
      const o = m && typeof m === "object" ? (m as Record<string, unknown>) : {};
      const u = typeof o.contentUrl === "string" ? o.contentUrl : undefined;
      return u && (AUDIO_FILE.test(u) || /^audio\//i.test(String(o.encodingFormat ?? ""))) ? [u] : [];
    })[0];
  let title: string | undefined;
  for (const n of pageNodes(html)) {
    if (![n["@type"]].flat().some((t) => /^(?:PodcastEpisode|RadioEpisode)$/.test(String(t)))) continue;
    const u = media(n.associatedMedia) ?? media(n.audio);
    if (u) return { audio: u, language: languageTag(typeof n.inLanguage === "string" ? n.inLanguage : undefined) };
    if (!n.associatedMedia && !n.audio && !n.video && typeof n.name === "string") title ??= n.name.trim() || undefined;
  }
  return title ? { title } : undefined;
}

/** A show's public feed, found by its name in Apple's directory. */
async function publicFeed(show: string, fetcher: typeof fetch): Promise<string | undefined> {
  const search = await fetcher(`https://itunes.apple.com/search?media=podcast&entity=podcast&limit=10&term=${encodeURIComponent(show)}`).catch(() => null);
  const shows = search?.ok ? (((await search.json().catch(() => ({}))) as { results?: { collectionName?: string; feedUrl?: string }[] }).results ?? []) : [];
  return shows.find((r) => r.feedUrl && words(r.collectionName ?? "") === words(show))?.feedUrl;
}

const APPLE_SHOW = /^https?:\/\/podcasts\.apple\.com\/(?!.*[?&]i=)(?:.+\/)?id(\d+)/;
/** A whole show's public feed, from its page on Apple Podcasts or Spotify: what following the show reads. */
export async function showFeed(url: string, fetcher: typeof fetch = fetch): Promise<string | undefined> {
  const apple = APPLE_SHOW.exec(url)?.[1];
  if (apple) {
    const res = await fetcher(`https://itunes.apple.com/lookup?id=${apple}`).catch(() => null);
    return res?.ok ? ((await res.json().catch(() => ({}))) as { results?: { feedUrl?: string }[] }).results?.find((r) => r.feedUrl)?.feedUrl : undefined;
  }
  if (!/^https?:\/\/open\.spotify\.com\/(?:intl-\w+\/)?show\//.test(url)) return undefined;
  const res = await fetcher(url, { headers: { "user-agent": "Mozilla/5.0 (Macintosh)" } }).catch(() => null);
  const name = res?.ok ? /<meta[^>]+property="og:title"[^>]+content="([^"]*)"/i.exec(await res.text())?.[1] : undefined;
  return name ? publicFeed(decodeXml(name), fetcher) : undefined;
}

/** Titles compared as words: case, punctuation and "&" vs "and" aside. */
const words = (s: string) => decodeXml(s).toLowerCase().replace(/&/g, " and ").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const decodeXml = (s: string) =>
  s.replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, "$1").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

/** A Spotify episode, heard from the same episode in its show's public feed (D122): Spotify's page
 *  names the episode and the show, Apple's podcast search finds the show's feed, and the feed's item
 *  with that title (or that day, when the title was edited) links its audio. A show only on Spotify
 *  has no public feed, so it says so. */
async function spotify(url: string, fetcher: typeof fetch): Promise<Episode> {
  const res = await fetcher(url, { headers: { "user-agent": "Mozilla/5.0 (Macintosh)" } }).catch(() => null);
  const html = res?.ok ? await res.text() : "";
  const meta = (p: string) => html.match(new RegExp(`<meta[^>]+(?:property|name)="${p}"[^>]+content="([^"]*)"`, "i"))?.[1];
  const title = meta("og:title") && decodeXml(meta("og:title")!);
  const show = decodeXml(meta("og:description") ?? "").match(/^(.+?)\s+·\s+Episode$/)?.[1];
  const published = meta("music:release_date");
  if (!title || !show) throw new Error("Couldn’t read that Spotify episode’s page. Check the link, or find the episode on Apple Podcasts and add that link instead.");
  const onlySpotify = `“${show}” has no public feed Ore can find, so it may be only on Spotify, which keeps its audio locked. If it has a transcript, copy it and paste it here instead.`;
  const feed = await publicFeed(show, fetcher);
  if (!feed) throw new Error(onlySpotify);
  const found = await inFeed(feed, title, published, fetcher);
  if (!found.audio) throw new Error(`Couldn’t find “${title}” in ${show}’s public feed: it may be only on Spotify. Find the episode on Apple Podcasts or the show’s site and add that link instead.`);
  return { audio: found.audio, title, show, published, language: found.language };
}
