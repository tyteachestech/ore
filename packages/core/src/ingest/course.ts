import { renameSync } from "node:fs";
import { join } from "node:path";
import { reanchorItem } from "../annotations.ts";
import { stringifyFrontmatter } from "../frontmatter.ts";
import { errorLine, writeAtomic } from "../fsutil.ts";
import { ulid } from "../ids.ts";
import { findItem, listItems, readItemDir, sourceFile, type CourseRef, type Item, type NewItem } from "../items.ts";
import { paths, type Library } from "../library.ts";
import { withLock } from "../lock.ts";
import { createFiledItem, fileItemSkills, type ImportFiling } from "../skills.ts";
import { withImages } from "./assets.ts";
import { refusal, unreachable } from "./check.ts";
import { dropTitle, hasText, pageDraft, withTranscript } from "./page.ts";
import { courseCoverFile, makeCourseCover, makeThumbnail } from "./thumbnail.ts";
import { pageNodes } from "./json-ld.ts";
import { fetchYoutube, youtubeId, ytDlp } from "./youtube.ts";

// A course is a list of lessons, each added as its own source (option B, docs/design/courses-and-live-links.md).
// Three kinds are read: a Claude Academy course (its page lists the lessons in order; a lesson's video ID
// lives in the script the page loads, not in its HTML), a YouTube playlist (through yt-dlp) and a TED playlist
// (its page's structured data lists the talks).

export interface CourseLesson {
  title: string;
  /** The lesson's page. */
  url: string;
  /** The lesson's video (YouTube's, or a TED talk's page), when it has one; it is then added as a video source with its transcript. */
  video?: string;
}

export interface CoursePlan {
  title: string;
  url: string;
  lessons: CourseLesson[];
}

const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";

const ACADEMY = /^https?:\/\/(?:www\.)?academy\.claude\.com\/courses\/([\w-]+)(?:\/[\w-]*)?\/?(?:[?#].*)?$/;
const PLAYLIST = /^https?:\/\/(?:www\.|m\.)?youtube\.com\/playlist\?(?:.*&)?list=([\w-]+)/;
const TED_PLAYLIST = /^https?:\/\/(?:www\.)?ted\.com\/playlists\/\d+/;
const TED_TALK = /^https?:\/\/(?:www\.)?ted\.com\/talks\//;

/** Whether a link is a course Ore can add lesson by lesson (a Claude Academy course or lesson, a YouTube or TED playlist). */
export const isCourseUrl = (url: string): boolean => ACADEMY.test(url) || isPlaylistUrl(url);
export const isPlaylistUrl = (url: string): boolean => PLAYLIST.test(url) || TED_PLAYLIST.test(url);

const decode = (s: string) =>
  s.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();

async function get(url: string): Promise<string> {
  const host = new URL(url).host;
  const res = await fetch(url, { headers: { "user-agent": UA }, redirect: "follow" }).catch(unreachable(host));
  if (!res.ok) throw new Error(`Couldn’t open ${url} (HTTP ${res.status} from ${host}). Check the link and try again.`);
  return res.text();
}

/** The lessons of a Claude Academy course, in order, from the course page's HTML (a lesson page's
 *  link leads to its course). The course quiz and badge pages are left out: they are not lessons. */
export function academyLessons(html: string, course: string, origin: string): { title: string; lessons: CourseLesson[] } {
  const title = decode(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1] ?? "") || decode(html.match(/<title>([^<]*)<\/title>/)?.[1] ?? "").replace(/ · Claude Academy$/, "");
  const lessons = new Map<string, CourseLesson>();
  const link = new RegExp(`<a[^>]*href="(/courses/${course}/([\\w-]+))"[^>]*>([\\s\\S]*?)</a>`, "g");
  for (const m of html.matchAll(link)) {
    const [, path, slug, inner] = m;
    // A card says the lesson's name first, after its number and icons, then its kind and length.
    const text = inner!.split(/<[^>]+>/).map(decode).find((t) => /\p{L}/u.test(t));
    if (!text || slug === "badge" || /\bquiz$/i.test(text) || /^(start|continue|resume)\b/i.test(text)) continue;
    // The lesson list is the last to link to a lesson: a "Start course" button and a card for each section come above it.
    lessons.delete(slug!);
    lessons.set(slug!, { title: text, url: origin + path });
  }
  return { title, lessons: [...lessons.values()] };
}

/** A Claude Academy lesson's YouTube video, as a watch link, or undefined for a lesson without one.
 *  The page shows only the player's frame: the video's ID is in the lesson's own script, which the
 *  page preloads, and its player gets it as `youtubeId:"…"`. A page that shows a video Ore can't find
 *  (the site changed how it loads one) is refused, never saved without it (D92, D122). */
export async function academyVideo(html: string, url: string): Promise<string | undefined> {
  const m = url.match(ACADEMY);
  const slug = url.replace(/[?#].*$/, "").replace(/\/$/, "").split("/").pop();
  if (!m || !slug || slug === m[1]) return undefined;
  const script = html.match(new RegExp(`/assets/[\\w/-]*content/courses/${m[1]}/lessons/\\d+-${slug}/index-[\\w-]+\\.js`))?.[0];
  const id = script && (await get(new URL(script, url).href).catch(() => "")).match(/youtubeId:"([\w-]{11})"/)?.[1];
  if (id) return `https://www.youtube.com/watch?v=${id}`;
  if (/\bdata-living-video\b/.test(html)) throw new Error("Couldn’t find this lesson’s video on its page, so Ore didn’t add the lesson without it. Claude Academy may have changed its pages: try again later, or add the video’s YouTube link on its own.");
  return undefined;
}

async function playlist(url: string): Promise<CoursePlan> {
  const bin = ytDlp();
  if (!bin) throw new Error("Playlists need yt-dlp, which isn’t installed. Run `brew install yt-dlp` in Terminal, then try again.");
  const proc = Bun.spawn([bin, "-J", "--flat-playlist", "--no-warnings", url], { stdout: "pipe", stderr: "pipe" });
  const [stdout, stderr, code] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text(), proc.exited]);
  if (code !== 0) throw new Error(`Couldn’t read that playlist: ${stderr.trim().split("\n").pop()?.replace(/^ERROR:\s*/, "")}. Check the link; if it opens in the browser, run \`brew upgrade yt-dlp\` and try again.`);
  const info = JSON.parse(stdout) as { title?: string; webpage_url?: string; entries?: { id: string; title?: string }[] };
  const lessons = (info.entries ?? [])
    .filter((e) => e.id && e.title && !/^\[(private|deleted) video\]$/i.test(e.title))
    .map((e) => {
      const video = `https://www.youtube.com/watch?v=${e.id}`;
      return { title: e.title!, url: video, video };
    });
  return { title: info.title || "Playlist", url: info.webpage_url ?? url, lessons };
}

/** A TED playlist's talks, in the page's order. */
async function tedPlaylist(url: string): Promise<CoursePlan> {
  const list = [...pageNodes(await get(url))].find((n) => n["@type"] === "ItemList");
  const talks = ([list?.itemListElement ?? []].flat() as { position?: number; item?: { name?: string; url?: string } }[])
    .filter((e) => e.item?.name && TED_TALK.test(e.item.url ?? ""))
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
  if (!talks.length) throw new Error(`Found no talks on ${url}. Open it in the browser to check it’s a playlist, or add each talk by its own link.`);
  const name = typeof list!.name === "string" ? list!.name.replace(/\s*\|\s*TED(?: Playlist)?$/, "") : "";
  return { title: name || "TED playlist", url: typeof list!.url === "string" ? list!.url : url, lessons: talks.map(({ item }) => ({ title: item!.name!, url: item!.url!, video: item!.url! })) };
}

/** Reads a course's title and lessons without adding anything. */
export async function planCourse(url: string): Promise<CoursePlan> {
  if (PLAYLIST.test(url)) return playlist(url);
  if (TED_PLAYLIST.test(url)) return tedPlaylist(url);
  const m = url.match(ACADEMY);
  if (!m) throw new Error("That link isn’t a course Ore can read (a Claude Academy course, or a YouTube or TED playlist).");
  const course = m[1]!;
  const origin = new URL(url).origin;
  const page = `${origin}/courses/${course}`;
  const html = await get(page);
  const { title, lessons } = academyLessons(html, course, origin);
  if (!lessons.length) throw new Error(`Found no lessons on ${page}. Open it in the browser to check it’s a course.`);
  // Each lesson's video is named on its own page; a page that won't open is read again as it is added.
  const videos = await Promise.all(lessons.map((l) => get(l.url).then((h) => academyVideo(h, l.url)).catch(() => undefined)));
  return { title, url: page, lessons: lessons.map((l, i) => (videos[i] ? { ...l, video: videos[i] } : l)) };
}

/** A lesson as a source: its page's text and its video's transcript in one source (D92), the video
 *  alone when the page has nothing to read, the page alone when there is no video. A playlist's
 *  lesson is only its video. */
export async function lessonDraft(l: Omit<CourseLesson, "title"> & { title?: string }, savedCaptions?: string): Promise<Omit<NewItem, "course" | "skills">> {
  // A TED talk is the source its own link makes: its transcript to read, played on ted.com.
  if (TED_TALK.test(l.url)) {
    const y = await fetchYoutube(l.url, { listen: true, savedCaptions });
    return { type: "article", title: l.title ?? y.title, url: l.url, author: y.author, published: y.published, body: y.body, source: { ext: "vtt", data: y.vtt } };
  }
  const html = l.url === l.video ? "" : await get(l.url).catch((e) => (l.video ? "" : Promise.reject(e)));
  // The course's name for the lesson, not the video's ("Lesson 2B: … | AI Fluency course"); a lesson
  // added by its own link is named by its page.
  const d = await pageDraft(html, l.url, { title: l.title, savedCaptions, video: l.video ?? (await academyVideo(html, l.url)) });
  // A lesson that is all exercise on its page (a quiz, something to try) holds only the site's footer (D96).
  const why = d.type === "article" && !d.video && refusal(d.title, d.body, new URL(l.url).host);
  if (why) throw new Error(why);
  // The author a course page yields is page furniture, not a person.
  return d.type === "article" ? { ...d, author: undefined } : d;
}

/** Whether a saved lesson's link is a plan's: the same link, or the same video however its link is
 *  written (yt-dlp names the page it landed on, which need not be the link the playlist listed). */
const sameLink = (saved: string | undefined, planned: string | undefined) =>
  !!saved && !!planned && (saved === planned || (!!youtubeId(saved) && youtubeId(saved) === youtubeId(planned)));

/** Whether a lesson added before D92 lacks its page's text: a video lesson with a page of its own. */
const lacksPage = (i: Item, l: CourseLesson | undefined) => !!l?.video && l.url !== l.video && i.meta.type === "youtube";

/** Gives a lesson added as a bare video its page's text (D92), when the page has some: the text goes
 *  above the transcript it had (the video isn't fetched again), its highlights re-anchor, and the
 *  lesson keeps its id, cards, notes and progress. Returns whether it changed. */
async function fillPage(lib: Library, item: Item, l: CourseLesson): Promise<boolean> {
  const html = await get(l.url);
  const w = await (await import("./web.ts")).htmlToDoc(html, l.url).catch(() => null);
  const vtt = sourceFile(item);
  if (!w || !hasText(w.markdown) || !vtt?.endsWith(".vtt")) return false;
  await withLock(paths.lock(lib), () => {
    writeAtomic(join(item.dir, "source.html"), html);
    // The page's charts, drawn as it was read (F744).
    for (const a of w.assets ?? []) writeAtomic(join(item.dir, "assets", a.name), a.data);
    renameSync(vtt, join(item.dir, "transcript.vtt"));
    const meta = { ...item.meta, type: "article" as const, url: l.url, video: item.meta.url };
    writeAtomic(item.docPath, stringifyFrontmatter(meta, withTranscript(dropTitle(w.markdown, item.meta.title), item.body)));
  });
  await reanchorItem(lib, readItemDir(item.dir));
  return true;
}

export interface CourseAdded {
  course: Omit<CourseRef, "part">;
  added: Item[];
  /** Lessons already in the library from an earlier add, skipped. */
  kept: number;
  /** Lessons already here that got their page's text this time (D92). */
  filled: Item[];
  failed: { part: number; title: string; error: string }[];
  /** Skills the course was filed under by this add that it didn't have. */
  filed: string[];
  /** The individual lessons filed or moved, including any with different skills before the add. */
  filings: (ImportFiling & { id: string })[];
  /** The archived lessons this add brought back, by id: its Undo archives these, not every lesson. */
  restored: string[];
  /** Skills brought back by a successful lesson, counted once per course. */
  revived: string[];
}

/** Adds every lesson of a course as its own source, in order. Adding a course already in the library
 *  (same course link) adds only the lessons it lacks, so a retry never repeats what already worked. */
/** `onLesson` runs as each lesson starts, with how many of the lessons this add fetches are done, so a
 *  retry that fetches 2 missing lessons counts 0 of 2, not 12 of 14. */
export async function addCourse(lib: Library, plan: CoursePlan, opts: { skills?: string[]; /** Only what it lacks: lessons he archived stay archived. */ update?: boolean; onLesson?: (done: number, of: number, title: string) => void } = {}): Promise<CourseAdded> {
  if (plan.lessons.some((l) => l.video) && !ytDlp()) throw new Error("This course’s videos need yt-dlp, which isn’t installed. Run `brew install yt-dlp` in Terminal, then try again.");
  const existing = listItems(lib).concat(listItems(lib, { archived: true })).filter((i) => i.meta.course?.url === plan.url);
  const first = existing[0]?.meta.course;
  const id = first?.id ?? ulid();
  const title = first?.title ?? plan.title;
  // Positions change when a playlist gains or loses a video. Match the saved source instead;
  // pre-D92 lessons kept only their video URL, so accept that identity too.
  const unmatched = new Set(existing);
  const planned = plan.lessons.map((l, index) => {
    const had = [...unmatched].find((i) => sameLink(i.meta.url, l.url))
      ?? [...unmatched].find((i) => i.meta.type === "youtube" && sameLink(i.meta.url, l.video));
    if (had) unmatched.delete(had);
    return { l, part: index + 1, had };
  });
  // Keep sources no longer in the remote plan, after its lessons, in their saved order.
  const positions = [
    ...planned.filter((x) => x.had).map((x) => ({ item: x.had!, part: x.part })),
    ...[...unmatched].sort((a, b) => a.meta.course!.part - b.meta.course!.part).map((item, i) => ({ item, part: plan.lessons.length + i + 1 })),
  ];
  // Skills belong to the course as a whole: new lessons join the ones it has, and skills picked when the
  // link is added again file every lesson already here too.
  const had = [...new Set(existing.flatMap((i) => i.meta.skills))];
  const filed = (opts.skills ?? []).filter((k) => !had.includes(k));
  const skills = [...had, ...filed];
  const filings: CourseAdded["filings"] = [];
  const restored: string[] = [];
  const revived = new Set<string>();
  const failed: CourseAdded["failed"] = [];
  const blocked = new Set<Item>();
  for (const { item, part } of positions) {
    if (item.meta.course!.part === part && !item.meta.archived_at && (opts.update || skills.every((k) => item.meta.skills.includes(k)))) continue;
    if (opts.update && item.meta.archived_at) continue;
    try {
      const change = await fileItemSkills(lib, item.meta.id, opts.update ? { filed: [], coursePart: part } : { filed: skills, restore: true, coursePart: part });
      const { filed, preserved, topicSkills, move } = change;
      if (filed.length || move) filings.push({ id: item.meta.id, filed, preserved, topicSkills, move });
      if (change.restored) restored.push(item.meta.id);
      for (const id of change.revived) revived.add(id);
    } catch (e) {
      failed.push({ part, title: item.meta.title, error: errorLine(e) });
      blocked.add(item);
    }
  }
  const added: Item[] = [];
  const filled: Item[] = [];
  // Lessons it lacks, and lessons added before D92 that lack their page's text.
  const todo = planned.filter(({ l, had }) => !had || (!blocked.has(had) && lacksPage(had, l)));
  for (const [done, { l, part, had }] of todo.entries()) {
    opts.onLesson?.(done, todo.length, l.title);
    try {
      if (had) {
        if (await fillPage(lib, findItem(lib, had.meta.id), l)) filled.push(findItem(lib, had.meta.id));
        continue;
      }
      const draft = await withImages(await lessonDraft(l));
      if (!draft.body.trim()) throw new Error("Found no text to read in it.");
      const item = await createFiledItem(lib, { ...draft, skills, course: { id, title, part, url: plan.url } });
      for (const skill of item.revived) revived.add(skill);
      await makeThumbnail(item);
      added.push(item);
      // An archived lesson still contributes its skills the next time the course is added.
      // A new lesson had no exercises. An empty map keeps later arrivals out of Undo.
      if (filed.length) filings.push({ id: item.meta.id, filed, preserved: {} });
    } catch (e) {
      failed.push({ part, title: l.title, error: (e as Error).message });
    }
  }
  // The course's own picture for its row, made once (a re-add makes it for a course added before it).
  const lessons = [...existing, ...added];
  if (lessons.length && !lessons.some(courseCoverFile)) await makeCourseCover(lessons[0]!, plan.url);
  return { course: { id, title, url: plan.url }, added, kept: existing.length, filled, failed, filed, filings, restored, revived: [...revived] };
}
