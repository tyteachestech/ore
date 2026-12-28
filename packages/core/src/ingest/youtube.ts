import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sourceFile, type Item } from "../items.ts";
import { decodeCharacterReferences } from "../text-map.ts";
import { scriptLanguage } from "./language.ts";

export interface YoutubeDoc {
  title: string;
  author?: string;
  published?: string;
  url: string;
  vtt: string;
  body: string;
}

export const isYoutubeUrl = (url: string): boolean =>
  /^https?:\/\/(www\.|m\.|music\.)?(youtube\.com\/(watch|shorts|live)|youtu\.be\/)/.test(url);

function seconds(ts: string): number {
  const parts = ts.split(":").map(Number);
  return parts.reduce((acc, p) => acc * 60 + p, 0);
}

export function stamp(sec: number): string {
  const s = Math.floor(sec);
  return `[${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}]`;
}

const decode = (s: string) =>
  s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&nbsp;/g, " ");

/** The video ID in a YouTube URL (watch, youtu.be, shorts, embed, live), or null. */
export function youtubeId(url: string | URL): string | null {
  // A saved link may lack its scheme (www.youtube.com/watch?v=…, youtu.be/…): read it as https.
  const bare = typeof url === "string" && !/^[a-z][a-z0-9+.-]*:/i.test(url) ? `https://${url.replace(/^\/\//, "")}` : url;
  const link = typeof bare === "string" ? URL.parse(bare) : bare;
  if (!link || (link.protocol !== "http:" && link.protocol !== "https:")) return null;
  const { hostname, pathname, searchParams } = link;
  const host = hostname.replace(/^(www|m|music)\./, "");
  let id: string | null | undefined;
  if (host === "youtube.com" && (pathname === "/watch" || pathname === "/watch/")) id = searchParams.get("v");
  else if (host === "youtube.com") id = pathname.match(/^\/(?:shorts|live|embed)\/([\w-]{11})\/?$/)?.[1];
  else if (host === "youtube-nocookie.com") id = pathname.match(/^\/embed\/([\w-]{11})\/?$/)?.[1];
  else if (host === "youtu.be") id = pathname.match(/^\/([\w-]{11})\/?$/)?.[1];
  return id && /^[\w-]{11}$/.test(id) ? id : null;
}

type Cue = { start: number; end: number; lines: string[] };

function cues(vtt: string, source: "file" | "download" = "file"): Cue[] {
  const out: Cue[] = [];
  // An HTML comment also ends in "-->". Only timestamps introduce spoken words. Some files write 00:05,000, as SRT does.
  const time = (s: string) => /^\d+:[0-5]\d(?::[0-5]\d)?(?:[.,]\d+)?$/.test(s) ? seconds(s.replace(",", ".")) : NaN;
  // Playing a saved file can still use its readable lines. A download may replace a whole transcript:
  // one broken cue rejects the track so the page's own captions get their turn.
  for (const block of vtt.replace(/\r\n?/g, "\n").split(/\n\n+/)) {
    const lines = block.split("\n");
    const timing = lines.findIndex((l) => l.includes("-->"));
    if (timing === -1) {
      if (source === "download" && block.trim() && !/^(?:WEBVTT|NOTE|STYLE|REGION)(?:\s|$)/.test(block.trim())) return [];
      continue;
    }
    const [from, to] = lines[timing]!.split("-->");
    const marks = [from!.trim(), to!.trim().split(/\s/)[0]!];
    let [start, end] = marks.map(time) as [number, number];
    if (!Number.isFinite(start) || !Number.isFinite(end)) {
      if (source === "download") return [];
      // A time that can't be read never takes the words with it: they go where the last ones were.
      if (!marks.some((m) => /^[\d:.,]*\d[\d:.,]*$/.test(m))) continue;
      if (!Number.isFinite(start)) start = out.at(-1)?.start ?? 0;
      if (!Number.isFinite(end)) end = start;
    }
    const payload = lines.slice(timing + 1);
    // YouTube uses a single space to roll a caption away. No payload at all can be a truncated download.
    if (source === "download" && (end < start || !payload.some(Boolean) || block.indexOf("-->") !== block.lastIndexOf("-->"))) return [];
    out.push({ start, end: Math.max(start, end), lines: payload });
  }
  // After a pause YouTube starts a cue with a space before the next line of speech. A download
  // ending there can lose the whole rest of the talk. Allow spacers between cues, never as the last one.
  if (source === "download" && !out.at(-1)?.lines.some(visible)) return [];
  return out;
}

const clean = (raw: string) => decode(raw.replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();

// An encoded space (&#160;) or a direction mark can be all that arrived. Check what shows
// without rewriting the saved caption text or changing the words used for playback.
const visible = (line: string) => /[^\s\p{Cc}\p{Default_Ignorable_Code_Point}]/u.test(decodeCharacterReferences(clean(line)));

export type Word = { t: number; w: string };

// Auto-captions time each word inline: `hello<00:00:00.480><c> everyone</c>`.
function taggedWords(raw: string, start: number): Word[] | null {
  const parts = raw.split(/<(\d+:\d{2}(?::\d{2})?\.\d+)>/);
  if (parts.length < 3) return null;
  const words: Word[] = [];
  for (let i = 0; i < parts.length; i += 2) {
    const t = i === 0 ? start : seconds(parts[i - 1]!);
    for (const w of clean(parts[i]!).split(" ")) if (w) words.push({ t, w });
  }
  return words;
}

// YouTube auto-captions roll: each cue repeats the previous line, so a line equal to the last
// emitted one is dropped when it is carried over: its cue follows straight on from the last one, or
// it tops a cue that goes on to new lines. The same words heard again later are speech and stay.
// Each kept line carries its words' start times: inline times when the captions have them,
// otherwise the cue's duration spread over its characters.
function captionLines(track: Cue[]): { t: number; text: string; words: Word[] }[] {
  const out: { t: number; text: string; words: Word[] }[] = [];
  let last = "";
  let lastEnd = -Infinity;
  // A cue streamed captions send again at a segment's edge (TED's HLS): the same start and lines (deep import pass),
  // and for a cue of one line the same end too, often after a cue that starts later.
  const sent = new Set<string>();
  for (const cue of track) {
    const fresh: { raw: string; text: string }[] = [];
    const texts = cue.lines.map(clean);
    const key = `${cue.start}${texts.length > 1 ? "" : `-${cue.end}`}\n${texts.join("\n")}`;
    if (sent.has(key)) continue;
    sent.add(key);
    texts.forEach((text, i) => {
      const rolls = cue.start <= lastEnd + 1 || texts.slice(i + 1).some((t) => t && t !== text);
      // A line with its own word times is being said now: the same words said twice in a row stay twice (F582).
      if (!text || (text === last && rolls && !taggedWords(cue.lines[i]!, cue.start))) return;
      fresh.push({ raw: cue.lines[i]!, text });
      last = text;
    });
    if (texts.some(Boolean)) lastEnd = cue.end;
    const total = fresh.reduce((n, l) => n + l.text.length + 1, 0);
    let done = 0;
    for (const { raw, text } of fresh) {
      let words = taggedWords(raw, cue.start);
      if (!words || words.map((w) => w.w).join(" ") !== text) {
        words = [];
        for (const w of text.split(" ")) {
          words.push({ t: cue.start + ((cue.end - cue.start) * done) / total, w });
          done += w.length + 1;
        }
      } else done += text.length + 1;
      out.push({ t: cue.start, text, words });
    }
  }
  return out;
}

/** Every word of the transcript in body order (D49), with its start time in seconds, never decreasing. */
export function vttWords(vtt: string): Word[] {
  let t = 0;
  return captionLines(cues(vtt)).flatMap((l) => l.words.map((w) => ({ t: (t = Math.max(t, w.t)), w: w.w })));
}

/** The words a track says, whatever their case and punctuation; each character where words have no space between them. */
const spoken = (text: string) => decodeCharacterReferences(text).replace(/\p{Default_Ignorable_Code_Point}/gu, "").toLowerCase()
  .match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]|[\p{L}\p{M}\p{N}]+/gu) ?? [];

const spokenIn = (track: Cue[]) => spoken(captionLines(track).map((l) => l.text).join(" "));

/** The most words in a row `part` leaves out of `all`, where it has none of its own. `cut`: its last word may be cut. */
function leftOut(all: string[], part: string[], cut = false): number | undefined {
  let at = 0, most = 0;
  for (const [i, w] of part.entries()) {
    const from = at;
    while (at < all.length && !(all[at] === w || (cut && i === part.length - 1 && all[at]!.startsWith(w)))) at++;
    if (at === all.length) return undefined;
    most = Math.max(most, at++ - from);
  }
  return Math.max(most, all.length - at);
}

/** A download can stop between complete cues, or lose one in the middle. Compare the spoken words, so changes
 *  to headers, timestamps, capitals or the way the captions roll don't hide what is missing. */
export function cutsOffCaptions(saved: string | undefined, incoming: string): boolean {
  if (!saved || saved === incoming) return false;
  const old = cues(saved), next = cues(incoming);
  const all = spokenIn(old), said = spokenIn(next);
  if (all.join(" ") === said.join(" ")) return false;
  // A word or two gone here and there is a tidied "um"; more in a row, or another last word, is a piece lost.
  const gap = leftOut(all, said, true);
  if (gap !== undefined && (gap > 2 || all.at(-1) !== said.at(-1))) return true;
  // Half a repeated line looks like new speech. Compare the lines before deduplication
  // too, without time tags, including one the download stopped in the middle of.
  const lines = (track: Cue[]) => track.flatMap((c) => c.lines).map((l) => l.replace(/<[^>]*(?:>|$)/g, ""))
    .join(" ").replace(/\s+/g, " ").trim().toLowerCase();
  const full = lines(old), part = lines(next);
  return full.startsWith(part) && (full !== part || /<[^>]*$/.test(incoming));
}

export type Chapter = { start_time: number; title: string };

/** Whether a track stops inside its last cue: no words after its times, or its times cut short. */
const stopsShort = (vtt: string) => {
  const last = vtt.replace(/\r\n?/g, "\n").replace(/\n+$/, "").split(/\n\n+/).at(-1)!.split("\n");
  return last.at(-1)!.includes("-->") || /^[\d:.\s>-]+$/.test(last.at(-1)!) && !last.some((l) => l.includes("-->"));
};

/** A downloaded track's text. On a first add a cue that can't be read is passed over (a track that stops short is
 *  refused); such a track never replaces a copy he has, which may hold more, and his highlights. Nor does `another`
 *  track than the video's first, in another language or misheard, unless it has every word of his. */
export function readCaptions(vtt: string, chapters: Chapter[] = [], saved = "", another = false): string | undefined {
  const strict = vttToBody(vtt, chapters, "download"), whole = strict.trim() !== "";
  // A video added on the iPhone has a track with no words until the Mac fills it in.
  const usable = vttWords(saved).length ? (whole || saved === vtt) && !cutsOffCaptions(saved, vtt) && (!another || leftOut(spokenIn(cues(vtt)), spokenIn(cues(saved))) !== undefined)
    : whole || (!stopsShort(vtt) && cues(vtt).some((c) => c.lines.some(visible)));
  return usable ? (whole ? strict : vttToBody(vtt, chapters)) : undefined;
}

// Paragraphs of roughly 30–60 s, each opening with [mm:ss]. A video's chapters become headings, so
// the reader's outline jumps through it; a paragraph never runs across one. A caption's line ends where the
// screen does, so both go where a sentence starts: a chapter to the start nearest its time, within 10 s. Captions
// with no full stops (YouTube's automatic ones) are cut at a line.
export function vttToBody(vtt: string, chapters: Chapter[] = [], source: "file" | "download" = "file"): string {
  const words = captionLines(cues(vtt, source)).flatMap((l) => l.words.map((w, i) => ({ ...w, line: i === 0 })));
  const starts = words.map((w, i) => i > 0 && (/[.!?♪]["'”’)\]]*$/.test(words[i - 1]!.w) && !/^\p{Ll}/u.test(w.w)));
  if (starts.includes(true)) starts[0] = true;
  const heads = new Map<number, string[]>();
  let from = 0;
  for (const c of [...chapters].sort((a, b) => a.start_time - b.start_time)) {
    let at = words.findIndex((w) => w.line && c.start_time <= w.t + 0.5);
    let off = 10;
    words.forEach((w, i) => {
      const away = Math.abs(w.t - c.start_time);
      if (starts[i] && away < off) [at, off] = [i, away];
    });
    if (at < 0) continue;
    from = Math.max(from, at);
    heads.set(from, [...(heads.get(from) ?? []), `### ${c.title.trim()}`]);
  }
  const paras: string[] = [];
  let start = 0;
  let text: string[] = [];
  const close = () => {
    if (text.length) paras.push(`${stamp(start)} ${text.join(" ")}`);
    text = [];
  };
  words.forEach((w, i) => {
    const elapsed = w.t - start;
    if (heads.has(i) || (elapsed >= 60 && w.line) || (elapsed >= 30 && starts[i])) close();
    paras.push(...(heads.get(i) ?? []));
    if (!text.length) start = w.t;
    text.push(w.w);
  });
  close();
  return paras.join("\n\n") + "\n";
}

interface Track { ext: string; url: string }
interface Info {
  title: string;
  uploader?: string;
  channel?: string;
  upload_date?: string;
  webpage_url?: string;
  description?: string;
  language?: string | null;
  chapters?: Chapter[] | null;
  subtitles?: Record<string, Track[]>;
  automatic_captions?: Record<string, Track[]>;
}

/** The captions to read: English written by people first, then the video's own language (a Spanish
 *  lecture's Spanish), people's before YouTube's automatic ones, then English translated by YouTube. A human track may carry more than its language
 *  ("en-GB", or "en-qlPKC2UN_YU" as MIT OpenCourseWare names its own). When yt-dlp names no language, the
 *  video's own is the one its automatic captions were made in ("es-orig"), else its only human track's. */
export function pickTracks(info: Pick<Info, "language" | "subtitles" | "automatic_captions">): Track[] {
  const manual = info.subtitles ?? {};
  const auto = info.automatic_captions ?? {};
  const langs = Object.keys(manual).filter((k) => manual[k]!.some((t) => t.ext === "vtt"));
  const own = (info.language ?? Object.keys(auto).find((k) => k.endsWith("-orig"))?.slice(0, -5) ?? (langs.length === 1 ? langs[0] : undefined))?.split("-")[0];
  const of = (lang: string) => [...langs.filter((k) => k === lang), ...langs.filter((k) => k.startsWith(lang + "-"))].map((k) => manual[k]);
  // For a video in another language, YouTube's automatic "en" is a machine translation: last, after its own captions.
  const other = own && own !== "en" ? [...of(own), auto[`${own}-orig`], auto[own]] : [];
  const keys = [...of("en"), auto["en-orig"], ...other, auto["en"]];
  return [...new Set(keys.flatMap((tracks) => tracks?.find((t) => t.ext === "vtt") ?? []))];
}

/** yt-dlp's path, looked up on the PATH as it is now (Bun.spawn alone sees the PATH the process began with). */
export const ytDlp = () => Bun.which("yt-dlp", { PATH: process.env.PATH });

/** The video's description under its own heading after the transcript: the links and resources its
 *  maker lists. Empty when there is none. */
export const description = (d: string | undefined) => (d?.trim() ? `\n${DESCRIPTION_HEADING}\n\n${d.trim().replace(/\n{3,}/g, "\n\n").replace(/\n(?!\n)/g, "  \n")}\n` : "");
export const DESCRIPTION_HEADING = "## From the description";

/** A caption track's WebVTT. Some sites (TED) serve it as an HLS playlist of short VTT segments,
 *  fetched and joined in order; a cue a segment repeats is dropped as the rolling-caption repeat. */
export async function captions(text: string, url: string): Promise<string> {
  if (!text.startsWith("#EXTM3U")) return text;
  const parts = text.split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  const segs = await Promise.all(parts.map(async (p) => {
    const r = await fetch(new URL(p, url));
    if (!r.ok) throw new Error(`Couldn’t download the captions (HTTP ${r.status}). Try again in a minute.`);
    return (await r.text()).replace(/^WEBVTT[^\n]*\n(?:[^\n]+\n)*/, "");
  }));
  return "WEBVTT\n\n" + segs.join("\n\n");
}

/** A YouTube video on a device that can't run yt-dlp (the iPhone, `ORE_NO_TOOLS`): its title and channel
 *  from YouTube's public oEmbed, so it is in the library and plays at once; its transcript is owed, and a
 *  device with yt-dlp fills it (D227, `fillOwed`). A video oEmbed won't describe waits for that device whole. */
export async function owedVideo(url: string): Promise<Pick<YoutubeDoc, "title" | "author" | "url">> {
  const link = `https://www.youtube.com/watch?v=${youtubeId(url)}`;
  const res = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(link)}`);
  if (!res.ok) throw new Error("Videos need yt-dlp, which only runs on the Mac.");
  const o = (await res.json()) as { title?: string; author_name?: string };
  if (!o.title) throw new Error("Videos need yt-dlp, which only runs on the Mac.");
  return { title: o.title, author: o.author_name, url: link };
}

export interface VideoOptions {
  /** A reimport can try the page's captions when this copy stops early. */
  savedCaptions?: string;
  /** Hear a video with no captions: download its sound and transcribe it on the Mac (D122). */
  listen?: boolean;
  /** The same video's other address, read when the first can't be. */
  or?: string;
  onProgress?: (done: number, label?: string) => void;
}

/** A video from yt-dlp, YouTube or any site it reads (Vimeo, TED, Loom…), with its transcript: its
 *  captions, or with `listen`, what the Mac hears in its sound. */
export async function fetchYoutube(url: string, opts: VideoOptions = {}): Promise<YoutubeDoc> {
  const bin = ytDlp();
  if (!bin) throw new Error("Videos need yt-dlp, which isn’t installed. Run `brew install yt-dlp` in Terminal, then try again.");
  const read = (u: string) => ytdlpRun(bin, ["-J", "--skip-download", "--no-warnings", "--no-playlist", u]);
  const info = JSON.parse(await read(url).catch((e) => (opts.or ? read(opts.or).catch(() => Promise.reject(e)) : Promise.reject(e)))) as Info;
  const tracks = pickTracks(info), chapters = info.chapters ?? [];
  let vtt = "", transcript: string | undefined;
  for (const track of tracks) {
    const res = await fetch(track.url);
    if (!res.ok) throw new Error(`Couldn’t download the captions (HTTP ${res.status}). Try again in a minute.`);
    vtt = await captions(await res.text(), track.url);
    transcript = readCaptions(vtt, chapters, opts.savedCaptions, track !== tracks[0]);
    if (transcript) break;
  }
  if (!tracks.length) {
    if (!opts.listen) throw new Error("This video has no captions, so there’s no transcript to read. If you have one, paste it here instead.");
    vtt = await listen(bin, info.webpage_url ?? url, info.language ?? scriptLanguage(info.title), opts.onProgress);
    transcript = readCaptions(vtt, chapters, opts.savedCaptions);
  }
  // A 200 response can be an empty track or a sign-in page. The description alone is no transcript.
  if (!transcript) throw new Error("The video’s transcript is empty or damaged. Try again later or paste the transcript instead.");
  const d = info.upload_date;
  return {
    title: info.title,
    author: info.channel ?? info.uploader,
    published: d ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` : undefined,
    url: info.webpage_url ?? url,
    vtt,
    body: transcript + description(info.description),
  };
}

async function ytdlpRun(bin: string, args: string[]): Promise<string> {
  const proc = Bun.spawn([bin, ...args], { stdout: "pipe", stderr: "pipe" });
  const [stdout, stderr, code] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text(), proc.exited]);
  if (code !== 0) throw new Error(videoError(stderr));
  return stdout;
}

/** What a failed yt-dlp run tells him (D96: the next step). A video behind a sign-in says that, never the
 *  downloader's own flags (--cookies, --netrc), which Add has no place for, nor an upgrade, which fixes no login. */
export function videoError(stderr: string): string {
  const why = stderr.trim().split("\n").pop()?.replace(/^ERROR:\s*/, "") ?? "";
  // YouTube's bot check words itself as a sign-in ("Sign in to confirm you're not a bot. Use --cookies…") on a video
  // anyone can watch: it passes with time, so it says that, not that the video is private.
  if (/not a bot/i.test(why)) return "YouTube is checking for bots and wouldn’t hand over that video just now. Try again in a few minutes; if it has a transcript, you can copy it and paste it here instead.";
  if (/logged[- ]in|log ?in|sign in|registered users|--cookies|account credentials|members[- ]only/i.test(why)) return "That video needs a sign-in to watch, so Ore can’t get it. If it has a transcript, copy it and paste it here instead.";
  const shut = why.match(/^(?!\[youtube)\[.*Unable to download webpage.*HTTP Error (40[13])/i)?.[1];
  if (shut) return `That video’s site wouldn’t let Ore in (HTTP ${shut}). If it plays in your browser and has a transcript, copy it and paste it here instead.`;
  return `Couldn’t get that video: ${why}. Check the link; if it plays in the browser, run \`brew upgrade yt-dlp\` and try again.`;
}

/** A video's sound, downloaded by yt-dlp (an m4a or mp4 the Mac can open) and transcribed. */
async function listen(bin: string, url: string, language: string | undefined, onProgress?: VideoOptions["onProgress"]): Promise<string> {
  const dir = mkdtempSync(join(tmpdir(), "ore-video-"));
  try {
    onProgress?.(0, "No captions, so listening to the video…");
    await ytdlpRun(bin, ["-f", "ba[ext=m4a]/b[ext=mp4]/ba/b", "--no-playlist", "--no-warnings", "--max-filesize", "2G", "-o", join(dir, "sound.%(ext)s"), url]);
    const file = readdirSync(dir).find((f) => f.startsWith("sound.") && !f.endsWith(".part"));
    if (!file) throw new Error("Couldn’t download the video’s sound. Try again in a minute; if it has a transcript, paste it here instead.");
    return await (await import("./audio.ts")).transcribeFile(join(dir, file), onProgress, language);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** What the reader's player needs (D48, D49): the video ID and the transcript's word times, or
 *  null when the item plays no video with captions: a YouTube source, or a page with its video (D92).
 *  Words are `[seconds, word]`. */
export function transcriptOf(item: Item): { video: string; words: [number, string][] } | null {
  const link = item.meta.video ?? (item.meta.type === "youtube" ? item.meta.url : undefined);
  const video = link ? youtubeId(link) : null;
  const vtt = item.meta.video ? join(item.dir, "transcript.vtt") : sourceFile(item);
  if (!video || !vtt?.endsWith(".vtt") || !existsSync(vtt)) return null;
  return { video, words: vttWords(readFileSync(vtt, "utf8")).map((w) => [Math.round(w.t * 100) / 100, w.w]) };
}

/** SubRip (.srt) as WebVTT: the same cues with `,` as the decimal mark and numbered blocks. */
export const srtToVtt = (srt: string) =>
  "WEBVTT\n\n" + srt.replace(/^﻿/, "").replace(/\r\n/g, "\n").replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, "$1.$2").trim() + "\n";
