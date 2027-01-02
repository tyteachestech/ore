import { hasMark } from "../marks.ts";
import { constants, copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, unlinkSync, utimesSync, writeFileSync } from "node:fs";
import { inlineMath } from "./inline-math.ts";
import type { Region } from "./paddle.ts";
import { paddlePath } from "./paddle-path.ts";
import { homedir } from "node:os";
import { basename, extname, join, resolve, sep } from "node:path";
import { addHighlight, annotationRevs, readAnnotations, reanchorAnnotations, reviseAnnotation, type Annotation, type Intent } from "../annotations.ts";
import { parseFrontmatter, stringifyFrontmatter } from "../frontmatter.ts";
import { deviceName, latestRevs, realNow, sha256, subdirs, writeAtomic } from "../fsutil.ts";
import { FEED_REFUSAL, isFeedText, showLink } from "../feed-link.ts";
import { isUlid, localDay, nowIso, ulid } from "../ids.ts";
import { THEIRS_FIRST_MS, importQueued } from "../inbox.ts";
import { allItems, clearLaterAfterKeep, findItem, ItemMetaSchema, readItemDir, sourceFile, updateItemMeta, wordCount as listedWords, writeSource, type Asset, type Item, type ItemMeta, type ItemType, type NewItem } from "../items.ts";
import { audiobookWords, type BookAudio } from "../audiobook.ts";
import { paths, type Library } from "../library.ts";
import { proseLines } from "../links.ts";
import { withLock } from "../lock.ts";
import { keepOriginalView, savedHtmlView, VIEW_HTML, VIEW_MANIFEST } from "../original-view.ts";
import { createFiledItem, fileItemSkills, type ImportFiling } from "../skills.ts";
import { localImageSaves, saveImages, withImages } from "./assets.ts";
import { recordEnd } from "../cut.ts";
import { chapterLines } from "../ai/recall.ts";
import { BOT, byline, cleanAuthor, cleanDate, elsewhere, forwardsTo, FROM_TAB, IncompletePage, outsideCode, refusal, unanswered, wordCount } from "./check.ts";
import { addressDate } from "./site-words.ts";
import { academyVideo, isCourseUrl, isPlaylistUrl, lessonDraft, planCourse, type CourseLesson } from "./course.ts";
import { dropTitle, hasText, pageDraft } from "./page.ts";
import type { Tab } from "./tab.ts";
import type { Paper } from "./web.ts";
import { languageTag, scriptLanguage, soundLanguage } from "./language.ts";
import { arxivId, linkKey, untracked, youtubeId } from "../link-key.ts";
import { makeThumbnail, pageImage, prepareWebPicture } from "./thumbnail.ts";
import { cutsOffCaptions, fetchYoutube, isYoutubeUrl, owedVideo, ytDlp, srtToVtt, vttToBody, vttWords } from "./youtube.ts";
export { courseCoverFile, epubCover, makeCourseCover, makeThumbnail, pageImage, thumbnailFile } from "./thumbnail.ts";
export { transcriptOf, vttWords, youtubeId } from "./youtube.ts";
export { embeddedVideo, pageDraft, TRANSCRIPT_HEADING, VIDEO_END } from "./page.ts";

// The extractors pull in pdf.js, linkedom and defuddle (~200 ms to load), so they load only when a
// source is added, never on the reads every screen makes.
const pdfToDoc = async (bytes: Uint8Array, regions?: Region[]) => (await import("./pdf.ts")).pdfToDoc(bytes, regions);
const pageViews = async (bytes: Uint8Array) => (await import("./pdf.ts")).pageViews(bytes);
const epubToDoc = async (bytes: Uint8Array) => (await import("./epub.ts")).epubToDoc(bytes);

const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";

export interface AddOptions {
  /** On reimport a page can offer another track if the video's download stopped early. */
  savedCaptions?: string;
  /** The title a recording heard again has, whose script says its language when the kept copy's name doesn't. */
  titled?: string;
  /** An inbox entry may be retried independently on the phone and Mac. */
  capture?: NewItem["capture"];
  type?: ItemType;
  skills?: string[];
  /** Long steps (transcribing audio) report 0..1, and a line to show when there is one. */
  onProgress?: (done: number, label?: string) => void;
  /** A Feed post opened to read, not kept until he highlights or writes in it. */
  preview?: boolean;
  /** The date the feed gave a post, used when its page names none: a post's page often shows its date only in words. */
  published?: string;
  /** A PDF's tables and formulas as the page reader read them (D125), swapped into pdf.js's text. */
  regions?: Region[];
  /** The PDF `regions` were read from: they describe its pages only, so other bytes are read without them. */
  regionsOf?: Uint8Array;
  /** The speech's language when the episode names it (its feed's), so it is heard in it. */
  language?: string;
  /** A page that is an episode (D215): read as its episode (unset, a new add: when its audio comes),
   *  always (true: a Reimport of an episode, which must stay one), or never (false: of an article). */
  episode?: boolean;
  /** An episode comes in at once, by its title, show and date, with its transcript owed (D227): the
   *  download and the hearing are `fillOwed`'s, so he sees the source while they run. */
  owe?: boolean;
  /** Ore Cloud (#549): a file's own images are read only from inside this folder (the job's upload). */
  imagesIn?: string;
}

// The first `# ` heading outside fenced code (a `# comment` in a code block is no title).
const titleFromMarkdown = (text: string, fallback: string) => {
  const heading = proseLines(text).join("\n").match(/^#\s+(.+)$/m)?.[1]?.trim();
  const words = heading && headingWords(heading);
  // A README whose name is a logo and an <h3> starts its headings at "Contents".
  return words && !/^(?:table of )?contents$/i.test(words) ? words : fallback;
};

const ENTITY: Record<string, string> = { middot: "·", amp: "&", nbsp: " ", mdash: "—", ndash: "–", bull: "•", lt: "<", gt: ">", quot: '"', apos: "'" };
const PICTURE = /\[!\[[^\]]*\]\((?:[^()]|\([^()]*\))*\)\]\((?:[^()]|\([^()]*\))*\)|!\[[^\]]*\]\((?:[^()]|\([^()]*\))*\)|<img\b[^>]*>/gi;
/** A heading as a title: its words, without its markup. A README's first heading is often its name as a link,
 *  then a row of badges ("# [React](…) &middot; [![license](…)](…)"), and the source was named by all 800 letters
 *  of it (F1361). Badges and other pictures go, with what joined them to the words; a link is its
 *  text and an entity its character. A heading that is only a picture (a logo) is named by the picture's
 *  description, or not at all. Its own numbers and dashes stay ("1. Setup", "--verbose"). */
function headingWords(heading: string): string {
  const bare = outsideCode(heading, (s) => s.replace(PICTURE, " ").replace(/<\/?(?:a|b|br|center|code|em|font|i|img|kbd|picture|small|source|span|strong|sub|sup)\b[^>]*>/gi, ""));
  // shownWords reads a whole line, where a leading "1." or ">" is a list's or a quote's mark: here it is the title's.
  let words = shownWords(`\uE002${bare}`)
    .replace("\uE002", "")
    .replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi, (m, d?: string, h?: string, n?: string) => {
      const point = d ? +d : h ? parseInt(h, 16) : -1;
      if (n) return Object.hasOwn(ENTITY, n.toLowerCase()) ? ENTITY[n.toLowerCase()]! : m;
      return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : m;
    })
    .replace(/\s+/g, " ")
    .trim();
  if (bare !== heading) words = words.replace(/^[\s·•|–—-]+|[\s·•|–—:-]+$/g, "");
  return words || (/!\[([^\]]+)\]/.exec(heading)?.[1] ?? /<img\b[^>]*\balt="([^"]+)"/i.exec(heading)?.[1] ?? "").trim();
}

/** An email's own lines on top of it, as a mail app copies them ("From: …", "Subject: …", a long one carried on, set in,
 *  below), or forwards them, under a line that says so: its subject, sender and day name the source, as frontmatter does,
 *  and its text starts after them. The subject alone is enough over a reply or a greeting. A line broken where its next word still fit (a signature's) was broken by its writer. */
function emailHead(text: string): { title: string; author?: string; date?: string; body: string } | undefined {
  const head = /^\s*(?:[- ]*(?:begin )?(?:forwarded|original) message:?[- ]*\n\s*)?(?:(?:From|To|Cc|Bcc|Reply-To|Subject|Date|Sent): .*\n(?:[ \t]+\S.*\n)*)+\s*\n/i.exec(text)?.[0];
  const line = (name: string) => new RegExp(`^(?:${name}): (.+)$`, "m").exec(head?.replace(/\n[ \t]+(?=\S)/g, " ") ?? "")?.[1]!.trim();
  const title = line("Subject")?.replace(/^(?:(?:re|fwd?): *)+/i, "");
  const from = line("From");
  if (!title || (!from && !/^Subject: *(?:re|fwd?):/im.test(head!) && !/^\S.{0,40},\n/.test(text.slice(head!.length)))) return undefined;
  return { title, author: from?.replace(/\s*(?:<[^>]*>|\([^)]*\)|\[[^\]]*\])$/, "").replace(/^"(.*)"$/, "$1"), date: /^(?:\p{L}+, )?(.*?\d{4}(?![\p{L}\d])(?:[-/]\d\d?[-/]\d\d?)?)/u.exec(line("Date|Sent") ?? "")?.[1], body: text.slice(head!.length).replace(/^(.*\S) *\n(?=(\S+))/gm, (all, line: string, next: string) => (line.length + next.length < 60 ? `${line}  \n` : all)) };
}

/** A Markdown file's own YAML frontmatter (Obsidian, Jekyll, Hugo notes) isn't text to read: it comes
 *  off the body, and its title, author and date fill the source's. One that won't parse stays as text. */
async function markdownFile(text: string, fallback: string): Promise<{ title: string; author?: string; published?: string; body: string }> {
  let data: Record<string, unknown> = {};
  let body = text;
  if (/^﻿?---\r?\n/.test(text)) {
    try {
      ({ data, body } = parseFrontmatter(text));
    } catch { /* not frontmatter after all */ }
  }
  const email = emailHead(body.replace(/\r\n/g, "\n"));
  if (email) body = email.body;
  const one = (v: unknown) => (typeof v === "string" ? v : v instanceof Date ? v.toISOString() : Array.isArray(v) && v.every((x) => typeof x === "string") ? v.join(", ") : undefined);
  // Inline `$…$` math in the reader's own `$$…$$` (D38), as a web page's is; prices and code stay as written.
  body = inlineMath(body.replace(/^\n+/, ""));
  // Raw HTML the reader would hide (Codex sweep 4); turndown loads only for a file that has some.
  if (/<(ruby|p|div|section|article|aside|figure|table|ul|ol|dl|blockquote|details|h[1-6]|center|img|iframe|a|em|i|strong|b|sup|sub|span)\b/i.test(body)) body = (await import("./markdown.ts")).htmlToMarkdown(body);
  if (/\]\(<?http:\/\//.test(body)) body = (await import("./markdown.ts")).unlinkFileNames(body);
  const title = one(data.title)?.trim() || email?.title || titleFromMarkdown(body, fallback);
  // A tool's note over the first heading ("README.md is generated from README.Rmd"), which hid it from the two rules below; never Ore's own page marks.
  body = body.replace(/^(?:<!--(?! (?:page|chapter|slide) \d)(?:(?!-->)[\s\S])*-->\s*)+(?=# )/, "");
  // A logo and badges over the heading that is the title go under it too.
  const over = body.match(new RegExp(`^((?:${PICTURE.source}|[\\s-])+)(# .+)\\n`, "i"));
  if (over?.[2] === `# ${title}`) body = `${over[2]}\n\n${over[1]!.trim()}\n${body.slice(over[0].length)}`;
  // A logo in the heading goes under it: the reader leaves out a first heading that is the title, not one with more in it.
  if (body.startsWith(`# ${title} `)) body = body.replace(new RegExp(`^(# .*?)[ \\t]+((?:${PICTURE.source})[ \\t]*)\\n`, "i"), (all, head: string, logo: string) => (head === `# ${title}` ? `${head}\n\n${logo}\n` : all));
  return {
    title,
    author: cleanAuthor(one(data.author) ?? one(data.authors) ?? email?.author),
    published: cleanDate(one(data.date) ?? one(data.published) ?? one(data.created) ?? email?.date),
    body,
  };
}

const fileStem = (p: string) => basename(p, extname(p));

/** When a Vimeo video went up, as its oEmbed answer says ("2009-03-09 10:03:19"); none if it won't say. */
async function vimeoDate(id: string): Promise<string | undefined> {
  const res = await fetch(`https://vimeo.com/api/oembed.json?url=${encodeURIComponent(`https://vimeo.com/${id}`)}`, { signal: AbortSignal.timeout(10000) }).catch(() => null);
  const d = res?.ok ? ((await res.json().catch(() => null)) as { upload_date?: unknown } | null)?.upload_date : undefined;
  return typeof d === "string" && /^\d{4}-\d{2}-\d{2}/.test(d) ? d.slice(0, 10) : undefined;
}

/** Video sites (and SoundCloud) yt-dlp reads besides YouTube: a transcript source like a YouTube video, played on the site. */
export const VIDEO_SITE = /^https?:\/\/(?:www\.|player\.|m\.)?(?:vimeo\.com\/(?:video\/)?\d+|ted\.com\/talks\/|loom\.com\/share\/|dailymotion\.com\/video\/|bilibili\.com\/video\/|(?:w\.)?soundcloud\.com\/(?:player\/?\?(?:.*&)?url=|(?!(?:player|discover|search|you|charts|pages|stations)(?![\w-]))[\w-]+\/(?!(?:sets|tracks|albums|reposts|likes|popular-tracks|followers|following|comments)(?![\w-]))[\w-]+))/;
/** A podcast's own page on Apple Podcasts or Spotify: a list of episodes, which came in as an article of their blurbs. */
const PODCAST = /^https?:\/\/(?:podcasts\.apple\.com\/.+[?&]i=|open\.spotify\.com\/episode\/|overcast\.fm\/|pca\.st\/|(?:play\.)?pocketcasts\.com\/podcasts?\/)/;
const X_POST = /^https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\/\w+\/status\//;
/** File types Ore reads, by extension. */
export const FILE_TYPES = ["pdf", "epub", "md", "markdown", "txt", "text", "html", "htm", "docx", "pptx", "rtf", "xlsx", "csv", "tsv", "ipynb", "srt", "vtt", "png", "jpg", "jpeg", "heic", "tiff", "webp", "gif", "mp3", "m4a", "wav", "aac", "aiff", "flac", "mp4", "mov", "m4v"];
/** Audio transcribed on the Mac (D96); as `audio.ts` AUDIO_TYPES, which loads only when used. */
const AUDIO_TYPES = ["mp3", "m4a", "wav", "aac", "aiff", "flac"];
/** Video files, heard from their sound on the Mac; as `audio.ts` VIDEO_TYPES. */
const VIDEO_TYPES = ["mp4", "mov", "m4v"];

/** A podcast or recording kept whole (D167): its audio file, to play in place, and the transcript's word
 *  times, as `transcriptOf` gives a video's. Audio added before D167 kept only its transcript: null. */
export function audioOf(item: Item, lib?: Library): { file: string; words: [number, string][]; book?: true; parts?: BookAudio["parts"]; length?: number } | null {
  const file = sourceFile(item);
  const vtt = join(item.dir, "transcript.vtt");
  if (lib && !file && item.meta.owed?.length) {
    // An episode whose transcript is owed (D227) plays from its own address until its audio is kept.
    try {
      const at = (JSON.parse(readFileSync(owedNote(lib, item.meta.id), "utf8")) as { audio?: unknown }).audio;
      if (typeof at === "string" && /^https:\/\//.test(at)) return { file: at, words: [] };
    } catch {}
    return null;
  }
  // A book with its audiobook (docs/design/audiobook-sync.md): the recording, and the book's own words timed to it.
  if (!file || !AUDIO_TYPES.includes(extname(file).slice(1).toLowerCase())) return audiobookWords(item, lib);
  if (!existsSync(vtt)) return null;
  return { file, words: vttWords(readFileSync(vtt, "utf8")).map((w) => [Math.round(w.t * 100) / 100, w.w]) };
}

/** Images read with text recognition (D96). */
const IMAGE_TYPES = ["png", "jpg", "jpeg", "heic", "tiff", "webp", "gif"];
/** A page larger than this is not an article: a video, a dump, a disk image. */
const MAX_BYTES = 200 * 1024 * 1024;

const noPaste = (what: string) => `${what} If it has a transcript or text, copy it and paste it here instead.`;

/** Links Ore can't read yet, refused before anything downloads, with the next step. */
function refuseLink(url: string): string | null {
  if (isPlaylistUrl(url)) return "That link is a playlist. Add it as a course (in the app it’s offered as one; in Terminal, `ore add <link> --course`) to get each video as a lesson.";
  if (showLink(url)) return "That link is a whole show, not one episode. Follow it in the Feed to get its new episodes, or open the episode you want there and add its link instead.";
  if (X_POST.test(url)) return `X only shows posts to signed-in browsers. Open the post in Safari or Chrome and ${FROM_TAB}, or copy it and paste it here instead.`;
  return null;
}

/** A zipped file (EPUB, Word, PowerPoint) that won't unzip or is missing its parts is damaged or
 *  only partly downloaded: say so, never "invalid zip data". Other errors pass through. */
const damaged = (what: string, app?: string, bytes?: Uint8Array) => (e: Error): never => {
  // A Word, PowerPoint or Excel file saved with a password is an encrypted package in an OLE container, not a zip.
  // Every older .doc, .xls or .ppt is that same container, without the encrypted package: an old file under a new name.
  if (bytes && app && [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1].every((b, i) => bytes[i] === b)) {
    const names = new TextDecoder("utf-16le").decode(bytes.subarray(0, Math.min(bytes.length, 1 << 20)));
    if (/EncryptionInfo|EncryptedPackage/.test(names)) throw new Error(`That ${what} file is locked with a password. Open it in ${what}, remove the password (File › Info, or File › Passwords), save a copy and add that.`);
    const ext = ({ Word: "docx", Excel: "xlsx", PowerPoint: "pptx" } as Record<string, string>)[what] ?? "docx";
    throw new Error(`That is an older ${what} file (.${ext.slice(0, -1)}) saved under a new name. Open it in ${what} or ${what === "Excel" ? "Numbers" : what === "PowerPoint" ? "Keynote" : "Pages"}, save it as .${ext}, then add that copy.`);
  }
  if (/invalid zip|zip data|unexpected EOF|is missing|no rootfile|Can't find end of central directory|Could not find file|unknown compression type/i.test(e.message))
    throw new Error(`That ${what} file is damaged or only partly downloaded. Download it again${app ? `, or open it in ${app} and save a fresh copy` : ""}.`);
  throw e;
};

/** An audio file's title, artist and chapters from its own tags (ID3, MP4); none when it has none or they won't read. */
async function audioTags(bytes: Uint8Array, ext: string): Promise<{ title?: string; author?: string; published?: string; language?: string; chapters: { title: string; start_time: number }[] }> {
  try {
    const { parseBuffer } = await import("music-metadata");
    const mimeType = ({ m4a: "audio/mp4", mp4: "audio/mp4", aac: "audio/aac", mp3: "audio/mpeg", wav: "audio/wav", flac: "audio/flac", aiff: "audio/aiff" } as Record<string, string>)[ext];
    const info = mimeType ? { mimeType } : undefined;
    // A chapter track the reader can't follow still leaves the title and artist.
    const m = await parseBuffer(bytes, info, { includeChapters: true, skipCovers: true }).catch(() => parseBuffer(bytes, info, { skipCovers: true }));
    const chapters = (m.format.chapters ?? []).filter((c) => c.title?.trim()).map((c) => ({ title: c.title, start_time: c.timeScale ? c.start / c.timeScale : c.start }));
    // Its date as tagged: a full day (ID3's year and day, an MP4's date), not a year alone.
    // ID3v2.3 keeps the year (TYER) and the day and month (TDAT, "DDMM") apart; not every reader joins them.
    const tdat = Object.values(m.native).flat().find((t) => t.id === "TDAT")?.value;
    const joined = m.common.year && typeof tdat === "string" && /^\d{4}$/.test(tdat) ? `${m.common.year}-${tdat.slice(2)}-${tdat.slice(0, 2)}` : undefined;
    const date = m.common.date ?? joined;
    const day = /^\d{4}-\d{2}-\d{2}/.test(date ?? "") ? cleanDate(date) : undefined;
    // Many recorders write English whatever is spoken: its title or this Mac knows better.
    const spoken = languageTag(m.common.language);
    return { title: m.common.title?.trim() || undefined, author: m.common.artist?.trim() || undefined, published: day, language: spoken === "en" ? undefined : spoken, chapters };
  } catch {
    return { chapters: [] };
  }
}

/** Whether a saved reading of a PDF (`regions`, read from `of`) is of these bytes (Codex deep scan 2): one replaced
 *  at its link since has other pages, and the old tables laid on them took its text's place. The same pages with
 *  the same words are the same file, though a host stamps each download (a trailer comment, a new date). */
async function fits(of: Uint8Array, bytes: Uint8Array): Promise<boolean> {
  const view = (b: Uint8Array) => Buffer.from(b.buffer, b.byteOffset, b.byteLength);
  if (view(of).equals(view(bytes))) return true;
  const { pageTexts } = await import("./pdf.ts");
  const [a, b] = await Promise.all([pageTexts(of), pageTexts(bytes)]).catch(() => [[], []]);
  // Pages with no words (a scan) say nothing about which file it is.
  return a.some((t) => t.trim()) && a.length === b.length && a.every((t, i) => t === b[i]);
}

/** A source draft from a file's bytes, whatever it came from (a link or a file), by its kind. */
async function fromBytes(bytes: Uint8Array, kind: string, name: string, url?: string, base = url, opts: AddOptions = {}): Promise<NewItem> {
  if (AUDIO_TYPES.includes(kind)) {
    // Speech to a timed transcript, read like a subtitle file's (D96).
    // The file's own tags name it, its speaker and its chapters, as a player shows them (F180).
    const tags = await audioTags(bytes, kind);
    // A podcast host's file name ("17456166-summer-shorts-…") as words, its id dropped.
    const stem = fileStem(name).replace(/^\d{5,}[-_ ]+/, "").replace(/[-_]+/g, " ").trim() || fileStem(name);
    const title = tags.title ?? stem[0]!.toUpperCase() + stem.slice(1);
    const vtt = await (await import("./audio.ts")).transcribe(bytes, kind, opts.onProgress, opts.language ?? tags.language ?? scriptLanguage(title) ?? scriptLanguage(opts.titled ?? ""));
    // The audio itself is the original, kept to play in place (D122, D167); the timed transcript beside it.
    return { type: "article", title, author: tags.author, published: tags.published, url, body: vttToBody(vtt, tags.chapters), source: { ext: kind, data: bytes }, transcript: vtt };
  }
  if (kind === "pdf") {
    const stale = !!opts.regions?.length && !!opts.regionsOf && !(await fits(opts.regionsOf, bytes));
    const p = await pdfToDoc(bytes, stale ? undefined : opts.regions).catch(async (e) => {
      // Scanned pages: read with the Mac's text recognition (D96).
      if (!(e instanceof (await import("./pdf.ts")).ScannedPdf)) throw e;
      return (await import("./ocr.ts")).scannedText(bytes, "pdf");
    });
    return { type: "pdf", title: p.title ?? fileStem(name), author: "author" in p ? p.author : undefined, published: "published" in p ? p.published : undefined, url, body: p.body, source: { ext: "pdf", data: bytes }, assets: "assets" in p ? p.assets : undefined, structure: "structure" in p ? p.structure : undefined, ...(stale ? { staleLayout: true as const } : {}) };
  }
  if (IMAGE_TYPES.includes(kind)) {
    // A screenshot or photo of text: its text to read, the image above it (D96).
    const o = await (await import("./ocr.ts")).scannedText(bytes, kind);
    const ext = kind === "jpeg" ? "jpg" : kind;
    const image = { name: (await import("./assets.ts")).assetName(bytes, ext), data: bytes };
    return { type: "article", title: o.title ?? fileStem(name), url, body: `![](assets/${image.name})\n\n${o.body}`, source: { ext, data: bytes }, assets: [image] };
  }
  if (kind === "epub") {
    const e = await Promise.resolve().then(() => epubToDoc(bytes)).catch(damaged("EPUB"));
    return { type: "epub", title: e.title ?? fileStem(name), author: e.author, published: e.published, url, body: e.body, source: { ext: "epub", data: bytes }, assets: e.assets };
  }
  if (kind === "xlsx") {
    const s = await Promise.resolve().then(async () => (await import("./sheets.ts")).xlsxToDoc(bytes)).catch(damaged("Excel", "Excel or Numbers", bytes));
    return { type: "article", title: s.title ?? fileStem(name), author: s.author, url, body: s.body, source: { ext: "xlsx", data: bytes }, assets: s.assets };
  }
  if (kind === "docx" || kind === "pptx") {
    const office = await import("./office.ts");
    const o = await Promise.resolve().then(() => (kind === "docx" ? office.docxToDoc(bytes) : office.pptxToDoc(bytes))).catch(damaged(kind === "docx" ? "Word" : "PowerPoint", kind === "docx" ? "Word or Pages" : "PowerPoint or Keynote", bytes));
    return { type: "article", title: o.title ?? fileStem(name), author: o.author, url, body: o.body, source: { ext: kind, data: bytes }, assets: o.assets };
  }
  if (kind === "rtf") {
    const r = (await import("./rtf.ts")).rtfToDoc(bytes);
    return { type: "article", title: r.title ?? fileStem(name), author: r.author, published: r.published, url, body: r.body, source: { ext: "rtf", data: bytes }, assets: r.assets };
  }
  const text = decodeText(bytes);
  if (kind === "csv" || kind === "tsv") {
    const s = (await import("./sheets.ts")).csvToDoc(text, kind === "tsv");
    return { type: "article", title: fileStem(name), url, body: s.body, source: { ext: kind, data: bytes } };
  }
  if (kind === "ipynb") {
    const n = (await import("./notebook.ts")).notebookToDoc(text, base && /^https?:/.test(base) ? base : existsSync(name) ? `file://${resolve(name).split("/").map(encodeURIComponent).join("/")}` : undefined);
    return { type: "article", title: n.title ?? fileStem(name).replace(/(?<=\w)_+(?=\w)/g, " "), author: n.author, published: n.published, url, body: n.body, source: { ext: "ipynb", data: bytes }, assets: n.assets };
  }
  if (kind === "srt" || kind === "vtt") {
    const vtt = kind === "srt" ? srtToVtt(text) : text;
    return { type: "article", title: fileStem(name), url, body: vttToBody(vtt), source: { ext: kind, data: bytes } };
  }
  if (kind === "markdown") {
    // A picture or a PDF renamed .md is not text: saved, it would be a source of junk (D96, F4).
    if (/[\0-\x08\x0e-\x1a]/.test(text.slice(0, 4096))) throw new Error(`“${basename(name)}” isn’t text, though its name says it is. If it is a PDF or a picture, give it its real ending and add it again; otherwise copy its text and paste it here.`);
    const ext = /\.(md|markdown|txt|text)$/i.exec(name)?.[1]?.toLowerCase() ?? "md";
    // A .txt has no marks for its outline: its layout is read for one (a book's chapter lines, an RFC's pages).
    const plain = ext === "txt" || ext === "text" ? (await import("./plain.ts")).plainText(text) : undefined;
    const file = await markdownFile(plain?.body ?? text, plain?.title ?? fileStem(name));
    return { type: "markdown", ...file, author: file.author ?? cleanAuthor(plain?.author), published: file.published ?? plain?.published, url, source: { ext, data: bytes } };
  }
  if (isFeedText(text)) throw new Error(FEED_REFUSAL);
  // An article that embeds a video keeps both: its text, then the video's transcript (D92). A Claude
  // Academy lesson names its video in a script, not the page; the video is the lesson's, so it must load.
  const page = await pageDraft(text, base ?? `file://${name}`, { savedCaptions: opts.savedCaptions, video: base ? await academyVideo(text, base) : undefined });
  if (page.type !== "article") return page;
  // A page that is an episode comes in as its episode, the page kept beside it (D215).
  const heard = !page.video && opts.episode !== false && base && /^https?:/.test(base) ? await asEpisode(text, base, { ...page, url }, opts) : null;
  if (heard) return heard;
  // A page that is only a wall or a shell is refused, never saved as the content.
  const why = !page.video && refusal(page.title, page.body, url ? new URL(url).host : fileStem(name));
  if (why) throw new Error(why);
  return { ...page, url, source: { ext: "html", data: bytes } };
}

/** A page that is an episode (`pageAudio`) as its episode (D215): as an episode link gives it (the
 *  audio the original, to play in place, its heard transcript the text, D167), under the page's own
 *  title, author and date, with the page kept as `page.html` so its own text is one click away
 *  (`addPageText`). Audio that can't be fetched, isn't audio, or can't be heard (an older macOS,
 *  another language) leaves the article as it was; a page with no text of its own (a player's wrapper)
 *  has nothing else to keep, so it says why. Null: not an episode, or left as the article. */
async function asEpisode(html: string, base: string, page: NewItem, opts: AddOptions): Promise<NewItem | null> {
  const audio = (await import("./audio.ts")).pageAudio(html, base);
  if (!audio && opts.episode) throw new Error("Couldn’t find the episode’s audio on its page any more, so it was left as it was. Open the page to check.");
  if (!audio) return null;
  try {
    // An episode this machine can't hear (another computer, an older macOS) isn't downloaded for nothing.
    if (!(await import("./audio.ts")).canTranscribe()) throw new Error("Transcribing audio needs macOS 26 or later on a Mac. If it has a transcript, copy it and paste it here instead.");
    const res = await get(audio, new URL(audio).host);
    const kind = kindOf(new URL(res.url || audio).pathname, res.headers.get("content-type") ?? "");
    if (!kind || !AUDIO_TYPES.includes(kind)) {
      await res.body?.cancel();
      throw new Error(noPaste("The episode’s audio on that page isn’t a sound file Ore can hear."));
    }
    const language = (await import("./audio.ts")).pageAudioLanguage(html) ?? opts.language;
    const title = (await import("./web.ts")).episodeHeading(html, base, page.title);
    const ep = await fromBytes(await readCapped(res), kind, title, page.url, page.url, { ...opts, language });
    // What the page leaves out, the show's feed it links may say (F987).
    const feed = page.author && page.published ? {} : await (await import("./audio.ts")).feedFacts(html, base, audio);
    return { ...ep, title, author: page.author ?? feed.author, published: page.published ?? feed.published, page: html };
  } catch (e) {
    if (!hasText(page.body) || opts.episode) throw e;
    return null;
  }
}

/** Where an episode's page text starts once he adds it (D215). */
export const PAGE_HEADING = "## From the page";
const pageFile = (item: Item) => join(item.dir, "page.html");

/** Whether a source is an episode whose page is kept and whose text he hasn't added (D215). */
export const hasPageText = (item: Item) => existsSync(pageFile(item)) && !item.meta.page_added;

/** A kept episode page's own text as the article reader makes it (headings, links, speaker names), its
 *  images saved, as the section added below the transcript. */
async function pageSection(html: string, url: string | undefined, title: string): Promise<{ text: string; assets: Asset[] }> {
  const w = await (await import("./web.ts")).htmlToDoc(html, url ?? "about:blank");
  const { body, assets } = await saveImages(dropTitle(w.markdown, title), { referer: url });
  if (!body.trim()) throw new Error("Found no text on the page to add.");
  return { text: `${PAGE_HEADING}\n\n${body.trim()}\n`, assets: [...(w.assets ?? []), ...assets] };
}
/** The section after a body, a blank line between them. */
const below = (body: string, section: string) => `${body.endsWith("\n") ? "" : "\n"}\n${section}`;
const marked = (meta: ItemMeta, id: string | undefined): ItemMeta => ({ ...meta, page_added: id });

/** Adds an episode's page text below its transcript (D215), under PAGE_HEADING at the end, so no
 *  highlight moves. The page is read and its images fetched first; the text goes in under the lock,
 *  checked again there, so two at once add it once. Undone with `undoPageText`, redone with `redoPageText`. */
export async function addPageText(lib: Library, ref: string): Promise<import("../cut.ts").Cut> {
  const item = findItem(lib, ref);
  const refuse = (i: Item) => {
    if (!existsSync(pageFile(i))) throw new Error("This source has no page kept to add text from.");
    if (!hasPageText(i)) throw new Error("The page’s text is already in this source.");
  };
  refuse(item);
  const { text, assets } = await pageSection(readFileSync(pageFile(item), "utf8"), item.meta.url, item.meta.title);
  for (const a of assets) writeAtomic(join(item.dir, "assets", a.name), a.data);
  return (await import("../cut.ts")).appendText(lib, ref, (now) => (refuse(now), below(now.body, text)), marked);
}
/** Takes the added page text out again; its highlights go with it until `redoPageText`. */
export const undoPageText = async (lib: Library, ref: string, id: string) => (await import("../cut.ts")).takeEnd(lib, ref, id, marked);
/** Puts the page text back below the transcript, its highlights with it. */
export const redoPageText = async (lib: Library, ref: string, id: string) => (await import("../cut.ts")).putEnd(lib, ref, id, marked);

/** A text file's bytes as text, whatever wrote it: a byte-order mark names UTF-8 or UTF-16 (Windows
 *  Notepad), and bytes that aren't UTF-8 are an old editor's Windows-1252 (Latin-1), never "Caf�". */
export function decodeText(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    // Not UTF-8: a page that names its own charset in a <meta> (Shift_JIS on Aozora Bunko, F38) is read in it.
    const named = /<meta[^>]+charset\s*=\s*["']?([\w-]+)/i.exec(new TextDecoder("latin1").decode(bytes.subarray(0, 4096)))?.[1];
    try {
      if (named) return new TextDecoder(named).decode(bytes);
    } catch {}
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** A code file's extension and the language its fence names (GitHub links to code). */
const CODE_EXT: Record<string, string> = { py: "python", js: "javascript", mjs: "javascript", ts: "typescript", tsx: "tsx", jsx: "jsx", rs: "rust", go: "go", c: "c", h: "c", cc: "cpp", cpp: "cpp", hpp: "cpp", java: "java", kt: "kotlin", swift: "swift", rb: "ruby", php: "php", cs: "csharp", sh: "bash", zsh: "bash", sql: "sql", r: "r", jl: "julia", lua: "lua", hs: "haskell", ml: "ocaml", ex: "elixir", scala: "scala", dart: "dart", m: "objectivec", toml: "toml", yaml: "yaml", yml: "yaml", json: "json", css: "css", scss: "scss", vue: "vue", svelte: "svelte", zig: "zig", nix: "nix", tex: "latex" };

/** The file name a download gives itself (`content-disposition`), the UTF-8 form first. */
export function downloadName(header: string | null): string | undefined {
  if (!header) return undefined;
  const star = header.match(/filename\*\s*=\s*(?:UTF-8|utf-8)''([^;]+)/)?.[1];
  if (star) {
    try {
      return decodeURIComponent(star.trim().replace(/^"|"$/g, ""));
    } catch {}
  }
  return header.match(/filename\s*=\s*"([^"]+)"/)?.[1] ?? (header.match(/filename\s*=\s*([^;]+)/)?.[1]?.trim() || undefined);
}

/** What a file is from its name and, for a link, the server's content type; null when Ore can't read it. */
function kindOf(name: string, ctype = ""): string | null {
  const ext = extname(name).slice(1).toLowerCase();
  if (ctype.includes("pdf") || ext === "pdf") return "pdf";
  if (ctype.includes("epub") || ext === "epub") return "epub";
  if (ctype.includes("wordprocessingml") || ext === "docx") return "docx";
  if (ctype.includes("presentationml") || ext === "pptx") return "pptx";
  if (/\brtf\b/.test(ctype) || ext === "rtf") return "rtf";
  if (ctype.includes("spreadsheetml") || ext === "xlsx") return "xlsx";
  if (/text\/csv/.test(ctype) || ext === "csv") return "csv";
  if (/tab-separated/.test(ctype) || ext === "tsv") return "tsv";
  if (["ipynb", "srt", "vtt"].includes(ext)) return ext;
  if (IMAGE_TYPES.includes(ext) || AUDIO_TYPES.includes(ext)) return ext;
  const audio = ctype.match(/^audio\/(mpeg|mp3|mp4|x-m4a|aac|wav|x-wav|flac|aiff)/)?.[1];
  if (audio) return ({ mpeg: "mp3", mp4: "m4a", "x-m4a": "m4a", "x-wav": "wav" } as Record<string, string>)[audio] ?? audio;
  const image = ctype.match(/^image\/(png|jpeg|heic|tiff|webp|gif)/)?.[1];
  if (image) return image;
  // A page's own .html name wins over a plain-text type: raw GitHub serves every file as text/plain (F989).
  if (["html", "htm", "xhtml"].includes(ext) && !/markdown/.test(ctype)) return "html";
  if (/text\/(plain|markdown)/.test(ctype) || ["md", "markdown", "txt", "text"].includes(ext)) return "markdown";
  if (/html|xhtml/.test(ctype) || ["html", "htm"].includes(ext)) return "html";
  return null;
}

/** Where a page that only sends the reader on (`<meta http-equiv="refresh">`, how a static site moves a page) sends them:
 *  that is the page `asked` for, as after an HTTP redirect. Refused when it is no page of its own. */
function forwarded(html: string, at: string, asked: string): string | undefined {
  const next = forwardsTo(html, at);
  if (!next) return undefined;
  const away = elsewhere(asked, next);
  if (away) throw new Error(away);
  return next;
}

/** Google Drive's page for a file too big for it to scan, in place of the file: where its Download button leads. */
function pastScan(html: string): string | undefined {
  const form = html.match(/<form\b[^>]*\bid="download-form"[\s\S]*?<\/form>/)?.[0];
  const action = form?.match(/\baction="(https:\/\/drive\.usercontent\.google\.com\/download)[^"]*"/)?.[1];
  const fields = [...(form ?? "").matchAll(/<input\b[^>]*\bname="(\w+)"[^>]*\bvalue="([^"]*)"/g)].map((m) => [m[1]!, m[2]!]);
  return action && `${action}?${new URLSearchParams(fields)}`;
}

/** The paper a page of its abstract leads to: its page, else its PDF (a new preprint has that first). Refused when neither
 *  is there for Ore, as with a journal's subscribers' papers: the abstract is never saved as the paper. */
async function wholePaper(paper: Paper, opts: AddOptions, hops = 0): Promise<NewItem> {
  // A paper's own page that answers with the abstract again comes back here, one hop on.
  if (hops < 3) {
    const page = paper.full && (await fromUrl(paper.full, opts, 3).catch(() => null));
    if (page) return page;
    const pdf = paper.pdf && (await fromUrl(paper.pdf, opts, 3).catch(() => null));
    if (pdf && pdf.type === "pdf") return { ...pdf, title: paper.title || pdf.title, author: paper.author ?? pdf.author, published: paper.published ?? pdf.published };
  }
  throw new Error(`That page holds only part of the text, and Ore couldn’t fetch the rest. Open ${paper.full ?? paper.pdf} in your browser and ${paper.full ? "add that page" : "save it, then add that file"}.`);
}

async function fromUrl(url: string, opts: AddOptions, hops = 0): Promise<NewItem> {
  if (opts.type === "youtube" || (!opts.type && isYoutubeUrl(url))) {
    // No yt-dlp and no way to get it (the iPhone): the video now, its transcript owed (D227).
    if (process.env.ORE_NO_TOOLS && isYoutubeUrl(url) && youtubeId(url) && !ytDlp()) return { type: "youtube", ...(await owedVideo(url)), body: "", source: { ext: "vtt", data: "WEBVTT\n" }, owed: ["transcript"] };
    const y = await fetchYoutube(url, { listen: true, onProgress: opts.onProgress, savedCaptions: opts.savedCaptions });
    return { type: "youtube", title: y.title, url: y.url, author: y.author, published: y.published, body: y.body, source: { ext: "vtt", data: y.vtt } };
  }
  const refused = refuseLink(url);
  if (refused) throw new Error(refused);
  if (PODCAST.test(url)) {
    // An episode link: its audio, transcribed, under the episode's title (D96).
    const ep = await (await import("./audio.ts")).episode(url);
    if (opts.owe) return { type: "article", title: ep.title ?? "Episode", url, author: ep.show, published: ep.published, body: "", owed: ["transcript"], picture: ep.artwork, listen: ep.audio };
    opts.onProgress?.(0, "Downloading");
    const res = await get(ep.audio, new URL(ep.audio).host);
    const ext = kindOf(new URL(res.url || ep.audio).pathname, res.headers.get("content-type") ?? "") ?? "mp3";
    const mb = (n: number) => Math.max(1, Math.round(n / 1e6));
    const bytes = await readCapped(res, (got, of) => opts.onProgress?.(got / of, `Downloading ${mb(got)} of ${mb(of)} MB`));
    const draft = await fromBytes(bytes, ext, ep.title ?? "Episode", url, url, { ...opts, language: ep.language ?? opts.language });
    // Its show notes after the transcript, as a video's description (deep import pass).
    const notes = ep.description ? (await import("./youtube.ts")).description(ep.description) : "";
    return { ...draft, title: ep.title ?? draft.title, author: ep.show, published: ep.published, picture: ep.artwork, body: draft.body + notes };
  }
  if (VIDEO_SITE.test(url)) {
    // Played on its own site (the reader's player is YouTube's); the transcript reads like an article.
    const o = { listen: true, onProgress: opts.onProgress, savedCaptions: opts.savedCaptions };
    // vimeo.com asks yt-dlp for a sign-in even for a video anyone can watch; its player's address doesn't (F2194),
    // but names no date, which Vimeo's own oEmbed answer does.
    const vimeo = url.match(/vimeo\.com\/(?:video\/)?(\d+)/)?.[1];
    const y = vimeo ? await fetchYoutube(`https://player.vimeo.com/video/${vimeo}`, { ...o, or: url }) : await fetchYoutube(url, o);
    const published = y.published ?? (vimeo ? await vimeoDate(vimeo) : undefined);
    return { type: "article", title: y.title, url, author: y.author, published, body: y.body, source: { ext: "vtt", data: y.vtt } };
  }
  // An arXiv paper's PDF, the one he linked if he linked one: for a paper arXiv has no whole page of.
  const arxivPdf = opts.type !== "pdf" && arxivId(url) ? url.replace(/\/(?:abs|html)\//, "/pdf/") : undefined;
  const rw = arxivId(url) && !arxivPdf ? null : (await import("./links.ts")).rewrite(url);
  if (rw?.kind === "readme") return readme(url, rw);
  const { cardOf, readmeText } = await import("./readme.ts"), card = cardOf(url);
  const kept = card && (await fetch(card.raw, { headers: { "user-agent": UA } }).catch(() => null));
  if (card && kept?.ok) {
    const text = (await import("./links.ts")).absolutize(readmeText(await kept.text()).replace(/^(#{1,2} )(?:Model|Dataset) Card (?:for|of) (?:["“]([^"”\n]+)["”]|(?=\S))/im, "$1$2"), card.raw);
    // An empty or one-line card: the page has more to say.
    if (text.replace(/^---\n[\s\S]*?\n---\n/, "").split(/\s+/).length > 40) {
      const file = await markdownFile(text, card.name);
      return { type: "markdown", ...file, author: file.author ?? card.owner, url, source: { ext: "md", data: text } };
    }
  }
  const thread = (await (await import("./posts.ts")).threadOf(url)) ?? (await (await import("./apple.ts")).applePage(url));
  if (thread) {
    const d = await (await import("./web.ts")).htmlToDoc(thread.html, url, 0);
    return { type: "article", title: thread.title, author: thread.author, published: thread.published, url, body: d.markdown, source: { ext: "html", data: thread.html } };
  }
  // Every failure says what to do next: a page that won't open or parse can still be pasted as text.
  const host = new URL(url).host;
  // A Google Doc or deck that isn't shared answers its export link with a sign-in page or an error.
  const google = rw && /^https:\/\/(?:docs|drive)\.google\.com\//.test(rw.url) ? `That Google ${rw.url.includes("/presentation/") ? "Slides deck" : rw.url.includes("/spreadsheets/") ? "Sheet" : rw.url.includes("//drive.") ? "Drive file" : "Doc"} isn’t shared publicly, so Ore can’t download it. In Google, choose Share › Anyone with the link, then add it again; or open it in your browser and ${FROM_TAB}.` : null;
  let res = await get(rw?.url ?? url, host).catch(async (e) => {
    if (google && e.name !== "Unanswered") throw new Error(google);
    // A Gutenberg book read aloud has a page and no book to download.
    if (/^https:\/\/www\.gutenberg\.org\/ebooks\//.test(rw?.url ?? "") && /\btype="audio\//.test(await get(url, host).then((r) => r.text(), () => ""))) throw new Error("That Project Gutenberg book is a recording, with no text of its own. Add the link of one of its audio files instead, or look there for the same book as text.");
    // Older papers have no page.
    return arxivPdf ? get(arxivPdf, host) : Promise.reject(e);
  });
  // A page for a file (an .html kept on Drive) comes as a download; Google's own pages don't.
  if (google && /html/.test(res.headers.get("content-type") ?? "") && !res.headers.get("content-disposition")) {
    const past = pastScan(decodeText(await readCapped(res)));
    if (!past) throw new Error(google);
    res = await get(past, host);
  }
  const ctype = res.headers.get("content-type") ?? "";
  // A page that sends the link somewhere else (a landing page, the site's home) is not the page it named.
  const gone = !rw && /html/.test(ctype) ? elsewhere(url, res.url) : null;
  if (gone) {
    await res.body?.cancel();
    throw new Error(gone);
  }
  if (google && ((/html/.test(ctype) && !res.headers.get("content-disposition")) || /accounts\.google\.com/.test(res.url))) {
    await res.body?.cancel();
    throw new Error(google);
  }
  // A download names itself (a Google Doc's export: "Study Guide.docx", F179); else the link's last part.
  // Only a name that says what the file is: a generic "download" or "file.bin" never hides the link's own type.
  const given = downloadName(res.headers.get("content-disposition"));
  const urlName = (given && kindOf(given) ? given : undefined) ?? decodeURIComponent(new URL(res.url || url).pathname.split("/").pop() || url);
  // Video is never read as a page: the whole file would download and parse as HTML. Audio is transcribed.
  if ((/^(audio|video)\//.test(ctype) || /\.(ogg|opus|mp4|mov|m4v|webm)$/i.test(urlName)) && !kindOf(urlName, ctype)) {
    await res.body?.cancel();
    throw new Error(noPaste("That’s a video file, which Ore can’t read. Add the page it plays on instead."));
  }
  if (/(rss|atom)\+xml/.test(ctype) || (/xml/.test(ctype) && /\b(feed|rss|podcast)\b/i.test(url))) {
    await res.body?.cancel();
    throw new Error(FEED_REFUSAL);
  }
  let bytes = await readCapped(res);
  const kind = opts.type ? ({ article: "html", youtube: "html", snippet: "markdown" } as Record<string, string>)[opts.type] ?? opts.type : (kindOf(urlName, ctype) ?? "html");
  // Audio is titled by the link he added: a redirect lands on a CDN's opaque file name.
  const name = AUDIO_TYPES.includes(kind) ? decodeURIComponent(new URL(url).pathname.split("/").pop() || urlName) : urlName;
  let html = kind === "html" ? decodeText(bytes) : undefined;
  // A PLOS paper's formulas and tables are pictures on its page, and math and tables in its file.
  const plos = html?.includes('id=10.1371/') && /^https:\/\/journals\.plos\.org\/\w+\/article\?(?:.*&)?id=([^&#]+)/.exec(res.url || url);
  if (html && plos && /\.[et]\d+"/.test(html)) {
    const file = await fetch(new URL(`article/file?id=${plos[1]}&type=manuscript`, res.url || url), { headers: { "user-agent": UA }, signal: AbortSignal.timeout(20000) }).catch(() => null);
    if (file?.ok) bytes = new TextEncoder().encode((html = (await import("./mathml.ts")).plosParts(html, decodeText(await readCapped(file)))));
  }
  // A link named as a file may answer with a page that sends on to it (Standard Ebooks' "Your Download Has Started!").
  const sends = html ?? (bytes[0] === 0x3c ? decodeText(bytes) : undefined);
  const next = sends !== undefined && hops < 3 ? forwarded(sends, res.url || url, url) : undefined;
  if (next) {
    const page = await fromUrl(next, opts, hops + 1);
    // Kept under the link he added, as a redirect's page is, so that link added again finds it. A video plays by its own.
    return page.source && "data" in page.source && page.source.ext === "vtt" ? page : { ...page, url };
  }
  const paper = html !== undefined ? (await import("./web.ts")).abstractOf(html, res.url || url) : undefined;
  if (paper) return { ...(await wholePaper(paper, opts, hops)), url };
  const article = html !== undefined ? (await import("./links.ts")).spaceArticle(html, res.url || url) : undefined;
  if (article) {
    const inner = await get(article, new URL(article).host);
    const page = await readCapped(inner);
    // Its share picture sits at the article's own address, not the link's.
    return { ...(await fromBytes(page, kind, name, url, inner.url || article, opts)), picture: pageImage(decodeText(page), inner.url || article) };
  }
  const pdf = async () => ({ ...(await fromUrl(arxivPdf!, { ...opts, type: "pdf" })), url });
  const draft = await fromBytes(bytes, kind, name, url, res.url || rw?.url || url, opts).catch((e) => {
    // arXiv shows a page even where it could make nothing of the paper.
    if (arxivPdf && kind === "html") return pdf().catch(() => Promise.reject(e));
    throw e;
  });
  // A page that names the PDF pages it left out ("See pages 1-60 of system-card.pdf") is not the whole paper. With no PDF either it
  // is refused: a paper imported again would lose its text, and the highlights on it, to such a page.
  if (arxivPdf && kind === "html" && /^See pages\b.{0,30}\bof\b.{1,300}\.pdf/m.test(draft.body)) return pdf();
  if (rw?.kind !== "fetch") return draft;
  // A GitHub link to a code file is code: one fenced block, titled by its file name (F178).
  const lang = rw.base && draft.type === "markdown" ? CODE_EXT[extname(urlName).slice(1).toLowerCase()] : undefined;
  if (lang !== undefined) {
    const text = decodeText(bytes).replace(/\s+$/, "");
    const fence = "`".repeat(Math.max(3, ...[...text.matchAll(/`{3,}/g)].map((m) => m[0].length + 1)));
    const body = `${fence}${lang}\n${text}\n${fence}\n`;
    return { ...draft, title: urlName, body, author: draft.author ?? rw.author, source: draft.source && { ...draft.source, data: body } };
  }
  const body = rw.base && draft.type === "markdown" ? (await import("./links.ts")).absolutize(draft.body, rw.base) : draft.body;
  return { ...draft, body, author: draft.author ?? rw.author, source: draft.source && rw.base && draft.type === "markdown" ? { ...draft.source, data: body } : draft.source };
}

/** The response's body, refused once it passes MAX_BYTES (a server need not say how big it is). */
const tooBig = () => `That file is over ${MAX_BYTES / 1024 / 1024} MB, too big to read as a source. Add the part you want instead.`;

export async function readCapped(res: Response, onProgress?: (got: number, of: number) => void): Promise<Uint8Array> {
  const of = Number(res.headers.get("content-length") ?? 0);
  if (of > MAX_BYTES) {
    await res.body?.cancel();
    throw new Error(tooBig());
  }
  const parts: Uint8Array[] = [];
  let size = 0;
  // The stream's own reader, not `for await`: iOS 26's web view can't iterate a body, so every download failed there.
  const reader = res.body?.getReader();
  // A page a site cuts off is one to read in the browser, as when it never answers; a file is one to fetch again.
  const next = () => reader?.read().catch((): never => {
    throw new Error(/html/i.test(res.headers.get("content-type") ?? "") ? `The page stopped loading partway. Try again, or open it in your browser and ${FROM_TAB}, or paste its text here instead.` : "The download stopped partway. Try again.");
  });
  for (let r = await next(); r && !r.done; r = await next()) {
    size += r.value.length;
    if (size > MAX_BYTES) {
      await reader!.cancel();
      throw new Error(tooBig());
    }
    parts.push(r.value);
    if (of > 0) onProgress?.(Math.min(size, of), of);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) out.set(p, (at += p.length) - p.length);
  return out;
}

/** How long a page has to start answering (a big file then takes as long as it takes): a site that refuses apps
 *  can hold the line open, and he watched Adding… for 95 s before a wrong reason (F2307). A Google file is made while
 *  it waits and an archived page looked up, so they get longer. */
const answerMs = (host: string) => Number(process.env.ORE_ANSWER_MS) || (/^(?:docs\.google\.com|(?:web\.)?archive\.org)$/.test(host) ? 120_000 : 30_000);

async function get(url: string, host: string, again = true): Promise<Response> {
  const quiet = new AbortController();
  const timer = setTimeout(() => quiet.abort(new DOMException("No answer", "TimeoutError")), answerMs(new URL(url).host));
  const res = await fetch(url, { headers: { "user-agent": UA }, redirect: "follow", signal: quiet.signal }).catch(unanswered(host)).finally(() => clearTimeout(timer));
  // A site that asks for a moment gets it, once: Wikipedia does by the third page added in a row.
  const wait = res.status === 429 && again ? Number(res.headers.get("retry-after") || NaN) : NaN;
  if (wait <= 10) {
    await res.body?.cancel();
    await new Promise((done) => setTimeout(done, wait * 1000));
    return get(url, host, false);
  }
  if (!res.ok) {
    // A refusal page says why: archive.today answers every app with a CAPTCHA under HTTP 429, which
    // waiting won't fix; a real 429 is a rate limit that will.
    const page = await res.text().catch(() => "");
    const text = page.slice(0, 100_000).replace(/<(script|style)[^]*?<\/\1>|<[^>]+>/gi, " ");
    throw new Error(
      BOT.test(text) || /captcha/i.test(page.slice(0, 100_000))
        ? `${host} showed a bot check instead of the page, so Ore couldn’t read it. Open it in your browser, pass the check, and ${FROM_TAB}, or paste its text here instead.`
        : res.status === 401 || res.status === 402 || res.status === 403 || res.status === 406
          ? `${host} wouldn’t let Ore in (HTTP ${res.status}); it may need a sign-in. Open it in your browser and ${FROM_TAB}, or paste its text here instead.`
          : res.status === 429
            ? `${host} is getting too many requests right now (HTTP 429). Try again in a few minutes, or open it in your browser and ${FROM_TAB}.`
            : res.status >= 500
              ? `${host} isn’t working right now (HTTP ${res.status}). Try again later, or copy the page’s text and paste it here instead.`
              : `Couldn’t open that page (HTTP ${res.status} from ${host}). Check the link, or copy the page’s text and paste it here instead.`,
    );
  }
  return res;
}

/** A GitHub repo's README as Markdown, its relative links and images pointed back at the repo. The
 *  API names the README whatever its spelling; when the API is refused, the usual names are tried. */
async function readme(url: string, { owner, repo, file: one }: { owner: string; repo: string; file?: string }): Promise<NewItem> {
  const { absolutize, absoluteTags, GH_MARKUP } = await import("./links.ts");
  const api = one ? null : await fetch(`https://api.github.com/repos/${owner}/${repo}/readme`, { headers: { "user-agent": UA, accept: "application/vnd.github+json" } }).catch(() => null);
  const found = api?.ok ? ((await api.json()) as { download_url?: string }).download_url : undefined;
  const tries = found ? [found] : (one ? [one] : ["README.md", "readme.md", "README.markdown", "README", "README.rst"].map((f) => `HEAD/${f}`)).map((f) => `https://raw.githubusercontent.com/${owner}/${repo}/${f}`);
  for (const raw of tries) {
    const res = await fetch(raw, { headers: { "user-agent": UA } }).catch(() => null);
    if (!res?.ok) continue;
    if (GH_MARKUP.test(raw)) {
      const at = raw.split("/").slice(5);
      // A branch's name may hold a slash: GitHub knows the file only under the whole name.
      let page: Response | null = null;
      for (let n = 1; n < at.length && (n === 1 || page?.status === 404); n++)
        page = await fetch(`https://api.github.com/repos/${owner}/${repo}/contents/${at.slice(n).join("/")}?ref=${at.slice(0, n).join("/").replace(/[+&]/g, encodeURIComponent)}`, { headers: { "user-agent": UA, accept: "application/vnd.github.html+json" } }).catch(() => null);
      if (!page?.ok) throw new Error(`Ore reads ${basename(raw)} as GitHub shows it, and GitHub didn’t answer just now. Try again in an hour, or open it in your browser and ${FROM_TAB}.`);
      const html = absoluteTags(await page.text(), raw).replace(/<div class="highlight highlight-source-(\w+)[^>]*>\s*<pre[^>]*>([\s\S]*?)<\/pre>/g, '<div><pre><code class="language-$1">$2</code></pre>');
      const d = await (await import("./web.ts")).htmlToDoc(html, raw);
      return { type: "article", title: d.title === raw ? `${owner}/${repo}` : d.title, author: d.author ?? owner, url, body: d.markdown, source: { ext: "html", data: html } };
    }
    const text = absolutize((await import("./readme.ts")).readmeText(await res.text()), raw);
    const file = await markdownFile(text, repo);
    return { type: "markdown", ...file, author: file.author ?? owner, url, source: { ext: "md", data: text } };
  }
  throw new Error(`Couldn’t find a README in ${owner}/${repo}. Check the link, or open the file you want on GitHub and add that link instead.`);
}

/** Files only their own app reads, refused with how to save a copy Ore does read (D96). Pages and
 *  Keynote keep their text in Apple's private format; Word's pre-2007 .doc is a binary one. */
function exportFirst(ext: string): string | null {
  const apple = { pages: ["Pages", "Word"], key: ["Keynote", "PowerPoint"], numbers: ["Numbers", "Excel"] }[ext];
  if (apple) return `Ore can’t read ${apple[0]} files. Open it in ${apple[0]} and choose File › Export To › ${apple[1]}, then add that file.`;
  if (["mobi", "azw", "azw3", "kfx"].includes(ext)) return "That’s a Kindle book, which Ore can’t read. If it isn’t locked to Kindle, convert it to EPUB (Calibre does this for free) and add that.";
  if (ext === "doc") return "That’s an older Word file (.doc). Open it in Word or Pages and choose File › Save As, as a .docx, then add that file.";
  return null;
}

async function fromFile(path: string, opts: AddOptions, input = path): Promise<NewItem> {
  if (!existsSync(path)) {
    // "example.com/post" typed without its scheme reads as a path; say how to add it as the link it is.
    const site = /^[\w-]+(\.[\w-]+)*\.[a-z]{2,}(\/|$)/i.test(input) && !kindOf(input.split("/")[0]!) ? ` For a web page, add its full link: https://${input}` : " Check the path, or drag the file in instead.";
    throw new Error(`There’s no file at ${path}.${site}`);
  }
  // Finder's own files (.DS_Store, AppleDouble ._ copies) ride along when a folder's files are dropped.
  if (/^(\.DS_Store|\._.*|Icon\r)$/.test(basename(path))) throw new Error(`“${basename(path)}” is a file Finder keeps for itself, not something to read. Add the file you meant instead.`);
  const exported = exportFirst(extname(path).slice(1).toLowerCase());
  if (exported) throw new Error(exported);
  const stat = statSync(path);
  if (stat.isDirectory()) throw new Error("That’s a folder. Open it and add the files inside instead.");
  const ext = extname(path).slice(1).toLowerCase();
  if (VIDEO_TYPES.includes(ext) && !opts.type) {
    // A lecture recording or a downloaded course video: heard from its sound where it lies, never
    // read into memory, so no size limit (D122). The video is the original, copied in beside its transcript
    // (Tyler 2026-11-27: one added from the inbox was deleted with only its transcript kept).
    const vtt = await (await import("./audio.ts")).transcribeFile(path, opts.onProgress, opts.language ?? soundLanguage(path) ?? scriptLanguage(fileStem(path)));
    return { type: "article", title: fileStem(path), body: vttToBody(vtt), source: { ext, file: path }, transcript: vtt };
  }
  if (stat.size > MAX_BYTES) throw new Error(tooBig());
  const bytes = new Uint8Array(readFileSync(path));
  // A file with no extension ("README", "notes") is read as text when it is text.
  const text = !extname(path) && !/[\0-\x08\x0e-\x1a]/.test(decodeText(bytes.subarray(0, 4096)));
  const kind = opts.type ? ({ article: "html", youtube: "html", snippet: "markdown" } as Record<string, string>)[opts.type] ?? opts.type : (kindOf(path) ?? (text ? "markdown" : null));
  if (!kind) throw new Error(`${extname(path) ? `Ore can’t read “${extname(path)}” files yet.` : "Ore can’t read that file: it has no extension and isn’t text."} It reads ${FILE_TYPES.filter((t) => !["markdown", "text", "htm"].includes(t)).join(", ")}; for anything else, copy its text and paste it here.`);
  const draft = await fromBytes(bytes, kind, path, undefined, undefined, opts);
  // A view that fails to build leaves the page as it came in before (its text and kept original).
  if (kind === "html") draft.originalView = await savedHtmlView(decodeText(bytes), path, decodeText, { within: opts.imagesIn }).catch(() => undefined);
  if (kind === "markdown") {
    const { rewriteImageUrls } = await import("./markdown.ts");
    const base = new URL("file://" + resolve(path).split("/").map(encodeURIComponent).join("/"));
    draft.body = rewriteImageUrls(draft.body, (url) => {
      if (/^(?:[a-z][\w+.-]*:|#|\/\/)/i.test(url)) return;
      // Only a picture that is there to save: a link to one that is missing stays as written, never
      // this Mac's folder in a doc.md the phone reads too.
      const href = new URL(url, base).href;
      return localImageSaves(href, opts.imagesIn) ? href : undefined;
    });
  }
  return draft;
}

/** The source already here from this link (a course's lessons aside); `preview` counts Feed posts being read. */
const byLink = (lib: Library, url: string, preview = false) => allItems(lib, { preview }).find((i) => i.meta.url !== undefined && linkKey(i.meta.url) === linkKey(url) && !i.meta.course);

// Ingest a URL or file into items/ with status inbox. Files dropped in
// inbox/ are removed after a successful ingest (they now live as source.*).
// A link already in the library isn't added twice: it comes back `kept`, filed under the new skills too.
/** An arXiv paper's authors and first date from arXiv's own listing (its metadata is CC0): its HTML version names no
 *  date and its PDF neither date nor authors (deep import pass, 2026-11-27). The authors are the listing's, since a paper's
 *  own markup can hold several in one name; a date is filled where the paper has none, and a title that is arXiv's margin
 *  stamp. With no listing (offline, arXiv down) it comes in as it was. */
export async function arxivListing(url: string, draft: NewItem): Promise<NewItem> {
  const id = arxivId(url);
  // A title that is arXiv's margin stamp ("arXiv:hep-th/9711200v3 22 Jan 1998"), an older PDF's first line.
  // One with no title in its markup has its link's.
  const stamp = /^(?:arXiv:\S+|https?:\/\/)/i.test(draft.title ?? "");
  if (!id || (draft.author && draft.published && !stamp)) return draft;
  const read = (at: string) => fetch(at, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(8000) }).then((r) => (r.ok ? r.text() : "")).catch(() => "");
  const xml = await read(`https://export.arxiv.org/api/query?id_list=${id}`);
  // An id arXiv can't find answers with an error entry ("Error", by "arXiv api core"), not a paper.
  const found = xml.match(/<entry>([\s\S]*?)<\/entry>/)?.[1] ?? "";
  const entry = /<id>[^<]*api\/errors/.test(found) ? "" : found;
  const xmlText = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&apos;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
  // The listing turns askers away when it is busy; the paper's own page says the same in its head.
  const page = entry ? "" : await read(`https://arxiv.org/abs/${id}`);
  const head = (name: string) => [...page.matchAll(new RegExp(`<meta name="citation_${name}" content="([^"]+)"`, "g"))].map((m) => xmlText(m[1]!));
  const names = entry ? [...entry.matchAll(/<author>\s*<name>([^<]+)<\/name>/g)].map((m) => xmlText(m[1]!)).filter(Boolean) : head("author").map((n) => n.replace(/^([^,]+), (.+)$/, "$2 $1"));
  const published = entry ? entry.match(/<published>([^<]+)<\/published>/)?.[1]?.trim() : head("date")[0]?.replaceAll("/", "-");
  const author = byline(names);
  const title = (entry ? xmlText(entry.match(/<title>([^<]+)<\/title>/)?.[1] ?? "") : head("title")[0]) || undefined;
  // With no listing, the paper's number says the month it came out (1602.07032, hep-th/9711200).
  const [, year, month] = id.match(/(?:^|\/)(\d{2})(\d{2})/)!;
  return { ...draft, title: stamp && title ? title : draft.title, author: author ?? draft.author, published: draft.published ?? published ?? `${Number(year) > 90 ? 19 : 20}${year}-${month}` };
}

export async function addSource(lib: Library, input: string, opts: AddOptions = {}): Promise<Item & Partial<Kept>> {
  input = input.replace(/^~(?=\/)/, homedir());
  const isUrl = /^https?:\/\//i.test(input);
  if (isUrl && !URL.canParse(input)) throw new Error("That link looks cut off. Copy it again from the address bar.");
  if (isUrl) input = untracked(input);
  if (!isUrl && /^[a-z][\w+.-]*:/i.test(input) && !existsSync(input)) throw new Error("Ore opens web links (http or https) and files. Open that one in your browser, then add the page from there.");
  const had = isUrl ? byLink(lib, input, true) : undefined;
  if (had && opts.preview) return had;
  if (had) return keep(lib, had, opts);
  return saveSource(lib, input, opts, isUrl, await prepareSource(input, opts, isUrl));
}

async function prepareSource(input: string, opts: AddOptions, isUrl: boolean) {
  const draft = isUrl ? await arxivListing(input, await fromUrl(input, opts)) : await fromFile(resolve(input), opts, input);
  // A day read only from the address says less than the feed's own.
  if (isUrl && opts.published && (!draft.published || draft.published === addressDate(input))) draft.published = cleanDate(opts.published);
  if (!draft.body.trim() && !draft.owed?.length) throw new Error("Found no text to read in that. Copy the text and paste it here instead.");
  return withImages(draft, opts.imagesIn);
}

/** What one source actually changed, for Add and for shares read from the inbox. */
export function importedSource(item: Item & Partial<Kept>) {
  return {
    // An open Feed preview reused its file, but this is the first time it was saved.
    id: item.meta.id, title: item.meta.title, kept: !!item.kept && !item.fromFeed,
    ...(item.fromFeed && { fromFeed: true, previewVersion: item.previewVersion }),
    ...(item.revived?.length && { revived: item.revived }),
    ...(item.kept && { filed: item.filed, preserved: item.preserved, topicSkills: item.topicSkills, restored: item.restored, status: item.meta.status, skills: item.meta.skills }),
  };
}

/** In-process imports on iPhone. Snapshot a shared file under the same lock as
 *  removal. Fetch remote images from the snapshot before taking another turn. */
export async function importOnPhone(lib: Library, turn: Turn) {
  const add = async (path: string, skills: string[]) => importedSource(await addSource(lib, path, { skills, owe: true }));
  const result = await importQueued(lib, add, Date.now(), {
    turn,
    async prepare(url, capture) {
      const opts = { skills: capture.skills, owe: true, capture };
      if (capture.file) {
        const draft = await turn(() => fromFile(resolve(url), opts, url));
        if (!draft.body.trim() && !draft.owed?.length) throw new Error("Found no text to read in that. Copy the text and paste it here instead.");
        const ready = await withImages(draft);
        const picture = await prepareWebPicture(ready);
        return async () => importedSource(await saveSource(lib, url, opts, false, ready, picture));
      }
      if (!/^https?:\/\//i.test(url) || !URL.canParse(url)) throw new Error("That link looks cut off. Copy it again from the address bar.");
      const input = untracked(url);
      if (await turn(async () => !!byLink(lib, input, true))) {
        return async () => {
          const had = byLink(lib, input, true);
          if (!had) throw new Error("The saved source changed. Try adding it again.");
          return importedSource(await keep(lib, had, opts));
        };
      }
      const ready = await prepareSource(input, opts, true);
      const picture = await prepareWebPicture(ready);
      return async () => importedSource(await saveSource(lib, input, opts, true, ready, picture));
    },
  });
  return { ...result, filled: [] };
}

async function saveSource(lib: Library, input: string, opts: AddOptions, isUrl: boolean, ready: NewItem, prepared?: Awaited<ReturnType<typeof prepareWebPicture>>): Promise<Item & Partial<Kept>> {
  // The same file added again (dropped twice, or a copy) is the source already here.
  let same = !isUrl && sameFile(lib, ready);
  // Looked for again under the write lock: the same link or file added at once by another add (F572).
  // Another link to a book or paper he has is the one he has: a site has several to the same file.
  const already = () => (isUrl ? byLink(lib, input, true) ?? (wholeFile(ready) ? sameFile(lib, ready, true) : undefined) : sameFile(lib, ready));
  const made = same ? undefined : await createFiledItem(lib, { ...ready, skills: opts.skills, preview: opts.preview, capture: opts.capture }, already);
  if (made?.already && opts.preview) return made; // a Feed post opened twice at once is still only being read
  if (made?.already) same = made;
  const item: Item & Partial<Kept> = same ? await keep(lib, same, opts, ready) : made!;
  if (!isUrl && resolve(input).startsWith(paths.inbox(lib) + sep)) unlinkSync(resolve(input));
  if (!same && ready.owed?.length) {
    mkdirSync(paths.inbox(lib), { recursive: true });
    writeAtomic(owedNote(lib, item.meta.id), JSON.stringify({ id: item.meta.id, owed: ready.owed, device: deviceName(), added: nowIso(), ...((await canFill(item)) ? { self: true } : {}), ...(ready.listen ? { audio: ready.listen } : {}) }) + "\n");
  }
  if (!same) await makeThumbnail(item, { from: ready.picture, prepared });
  return item;
}

/** What a link will come in as, for the Add box before ↵: the title, author and length the add would read, or why the add
 *  would refuse it (D96). Nothing is saved. Only what is quick to read: a video's or an episode's own details, a page's
 *  HTML; a file behind a link (a PDF), a course or a README answers null, and the box says what it said before. */
export { linkKey };
export type Peek = { title: string; author?: string; words?: number; type: "article" | "youtube" } | { refused: string };
export async function peekLink(input: string, hops = 0): Promise<Peek | null> {
  if (!/^https?:\/\//i.test(input) || !URL.canParse(input)) return null;
  const url = untracked(input);
  const refused = refuseLink(url);
  if (refused) return { refused };
  if (isYoutubeUrl(url)) {
    const v = youtubeId(url) ? await owedVideo(url).catch(() => null) : null;
    return v && { title: v.title, author: v.author, type: "youtube" };
  }
  if (PODCAST.test(url)) {
    const ep = await (await import("./audio.ts")).episode(url).catch(() => null);
    // No words: an episode's length is its recording's, which the box doesn't show.
    return ep?.title ? { title: ep.title, author: ep.show, type: "article" } : null;
  }
  if (VIDEO_SITE.test(url) || isCourseUrl(url) || (await readsByLink(url))) return null;
  const host = new URL(url).host;
  // The page's own refusals (an HTTP error, a bot check, a page too big) say what to do next, as the add would.
  const said = (e: unknown) => ({ refused: e instanceof Error ? e.message : String(e) });
  let html: string;
  let at: string;
  try {
    const res = await get(url, host);
    if (!/html/.test(res.headers.get("content-type") ?? "")) return (await res.body?.cancel(), null);
    at = res.url || url;
    const gone = elsewhere(url, at);
    if (gone) return (await res.body?.cancel(), { refused: gone });
    html = decodeText(await readCapped(res));
    const next = hops < 3 ? forwarded(html, at, url) : undefined;
    if (next) return peekLink(next, hops + 1);
    const article = (await import("./links.ts")).spaceArticle(html, at);
    if (article) {
      const inner = await get(article, new URL(article).host);
      at = inner.url || article;
      html = decodeText(await readCapped(inner));
    }
  } catch (e) {
    return said(e);
  }
  // A page Ore finds no article in at all (drawn by its scripts) is refused by the add in these same words.
  const w = await (await import("./web.ts")).htmlToDoc(html, at).catch(said);
  if ("refused" in w) return w;
  // The paper behind its abstract's page is longer than the page.
  if ((await import("./web.ts")).abstractOf(html, at)) return { title: w.title, author: w.author, type: "article" };
  const why = refusal(w.title, w.markdown, host);
  // As in pageDraft, a short page with its own captions stays the source. A plain wrapper is the video.
  if (!hasText(w.markdown)) {
    const { embeddedVideo, pageTracks } = await import("./page.ts");
    const video = w.lessonVideo ?? embeddedVideo(html);
    if (video) return { title: w.title, author: w.author, type: (await pageTracks(html, at, video)).length ? "article" : "youtube" };
  }
  // An episode can have just a title and a download button. Its length is the recording's.
  if (why && (await import("./audio.ts")).pageAudio(html, at))
    return { title: (await import("./web.ts")).episodeHeading(html, at, w.title), author: w.author, type: "article" };
  return why ? { refused: why } : { title: w.title, author: w.author, words: listedWords(w.markdown), type: "article" };
}

/** The bytes of a document that holds all of itself, with its ending. */
function wholeFile({ source: src }: NewItem) {
  return src && "data" in src && typeof src.data !== "string" && ["epub", "pdf", "docx", "xlsx", "pptx", "rtf"].includes(src.ext) ? { ext: src.ext, data: src.data } : undefined;
}

/** A reader upgrade can change the extracted text of the very same book. For self-contained
 *  documents also compare the original, checking size before reading any bytes. A saved page
 *  or Markdown file may depend on neighbouring files, so its bytes alone aren't its content. By another link (`linked`)
 *  only the same bytes are the same file: a form's two versions can read alike. */
function sameFile(lib: Library, draft: NewItem, linked = false): Item | undefined {
  const src = wholeFile(draft);
  if (!src) return sameText(lib, draft.body);
  const items = allItems(lib, { preview: true }).filter((i) => !i.meta.course);
  const hash = sha256(draft.body.replace(/\r\n?/g, "\n"));
  const bytes = src.data;
  const original = (i: Item) => {
    if (i.meta.type !== draft.type) return false;
    const path = join(i.dir, `source.${src.ext}`);
    try {
      const info = lstatSync(path, { throwIfNoEntry: false });
      return !!info?.isFile() && info.size === bytes.byteLength && readFileSync(path).equals(bytes);
    } catch {
      return false; // An inaccessible original elsewhere is no evidence of a match.
    }
  };
  // An old duplicate with today's extracted text may have been archived to keep the copy with progress.
  for (const archived of [false, true]) {
    const group = items.filter((i) => !!i.meta.archived_at === archived);
    const match = (linked ? undefined : group.find((i) => i.meta.text_sha256 === hash)) ?? group.find(original);
    if (match) return match;
  }
}

/** The source already here with this text (a file dropped twice, text pasted again), by the hash createItem
 *  stores: of the body with its line ends as every read sees them, so Windows line ends match too. */
function sameText(lib: Library, body: string): Item | undefined {
  const hash = sha256(body.replace(/\r\n?/g, "\n"));
  return allItems(lib, { preview: true }).find((i) => i.meta.text_sha256 === hash && !i.meta.course);
}

/** Kept sources: what adding one again did, so the app can say it ("Added to AI", "back from Archived"). */
export type Kept = ImportFiling & { kept: true; revived?: string[]; restored: boolean; fromFeed: boolean; previewVersion?: string };

/** A source already in the library, added again: filed under the new skills too, and back from the
 *  archive if it was there, since adding it again means he wants it. */
async function keep(lib: Library, had: Item, opts: AddOptions, draft?: NewItem): Promise<Item & Kept> {
  // Deduplication keeps the learning records, but must not discard a replacement for a lost original.
  if (draft?.source) await withLock(paths.lock(lib), () => {
    const current = findItem(lib, had.meta.id);
    if (!sourceFile(current) && current.body === draft.body.replace(/\r\n?/g, "\n")) {
      for (const a of draft.assets ?? []) writeAtomic(join(current.dir, "assets", a.name), a.data);
      writeSource(current.dir, draft.source!);
    }
    // Adding an older saved page again can supply the neighbours it never kept. Only attach the
    // viewing copy when these are exactly this source's captured bytes, not merely the same text.
    const original = sourceFile(current);
    const src = draft.source!;
    const bytes = "data" in src ? (typeof src.data === "string" ? new TextEncoder().encode(src.data) : src.data) : null;
    if (draft.originalView && original && bytes && Buffer.from(bytes).equals(readFileSync(original))) keepOriginalView(current.dir, draft.originalView);
  });
  // A post he was previewing from the Feed, added on purpose: it is a source now.
  const { meta, filed, preserved, topicSkills, restored, revived, fromFeed, previewVersion } = await fileItemSkills(lib, had.meta.id, { filed: opts.skills ?? [], restore: true, keepPreview: true });
  if (fromFeed) await clearLaterAfterKeep(lib);
  // The receipt needs the skills at the time we held the filing lock. A
  // second filing may already have landed while clearing Later.
  return { ...findItem(lib, had.meta.id), meta, kept: true, filed, preserved, topicSkills, restored, revived, fromFeed, previewVersion };
}

/** Whether a link reads best by fetching it (a video's transcript, a GitHub file, a PDF), not from the
 *  page a browser shows. */
const readsByLink = async (url: string) =>
  isYoutubeUrl(url) || VIDEO_SITE.test(url) || !!(await import("./links.ts")).rewrite(url) || /\.(pdf|epub|docx|pptx|rtf|xlsx|csv|tsv|ipynb)(?:[?#]|$)/i.test(url);

/** The page open in his browser as a source (D96): signed-in, paywalled and browser-built pages come
 *  in as he sees them. A link Ore reads better by fetching (a video, a PDF) is added by its link. */
export async function addTab(lib: Library, opts: AddOptions & { tab?: Tab } = {}): Promise<Item & Partial<Kept>> {
  const front = opts.tab ?? (await (await import("./tab.ts")).frontTab());
  const tab = { ...front, url: untracked(front.url) };
  if ((await readsByLink(tab.url)) || (tab.html && (await import("./links.ts")).spaceArticle(tab.html, tab.url))) {
    // A Drive file or Colab notebook only he can open is read as his browser shows it, signed in.
    const his = tab.html && /^https:\/\/(?:drive|colab\.research)\.google\.com\//.test(tab.url);
    try {
      return await addSource(lib, tab.url, opts);
    } catch (e) {
      if (!his || !/isn’t shared publicly/.test((e as Error).message)) throw e;
    }
  }
  const had = byLink(lib, tab.url);
  if (had) return addSource(lib, tab.url, opts);
  const host = new URL(tab.url).host;
  const draft = await tabDraft(tab, host);
  return saveSource(lib, tab.url, { skills: opts.skills }, true, await withImages(draft));
}

async function tabDraft(tab: Tab, host: string): Promise<NewItem> {
  const { tabText } = await import("./tab.ts");
  let why = "";
  const paper = tab.html && (await import("./web.ts")).abstractOf(tab.html, tab.url);
  if (paper) return { ...(await wholePaper(paper, {})), url: tab.url };
  if (tab.html) {
    try {
      const d = await fromBytes(new TextEncoder().encode(tab.html), "html", host, tab.url);
      if (d.type !== "article" || d.video || !tab.text || wordCount(d.body) >= wordCount(tab.text) / 3) return d;
    } catch (e) {
      if (e instanceof IncompletePage) throw e;
      why = (e as Error).message;
    }
  }
  // The page's HTML holds no article (an app built in the browser): its visible text is the content.
  const body = tabText(tab.text, tab.title);
  if (body) return { type: "article", title: tab.title || host, url: tab.url, body, source: tab.html ? { ext: "html", data: tab.html } : { ext: "md", data: body } };
  if (/feed/.test(why)) throw new Error(why);
  throw new Error(`${tab.browser} is showing almost no text on ${host}: it may still be loading, or need a sign-in. Sign in there, wait for the page to load, then add it again.`);
}

/** A character he can see: not white space, not an invisible format character. */
const VISIBLE = /[^\s\p{Cf}]/u;

// Pasted text as a source: a Markdown item titled by its first heading, else its first line.
// Pasted frontmatter (a copied Obsidian note) fills the title, author and date, as a .md file's does.
// Pasted HTML (a ChatGPT answer, a page's selection) keeps its headings, tables, math, code and images,
// which its plain text loses; the images it shows are saved beside it, as a page's are (D96, D122).
// The same text pasted again (a retry after an add that looked failed) is the source already here, as a file's is.
export async function addText(lib: Library, text: string, opts: AddOptions & { html?: boolean } = {}): Promise<Item & Partial<Kept>> {
  // Only invisible characters (zero-width, a BOM, a soft hyphen) is empty too: no name to show, nothing to read.
  if (!VISIBLE.test(text)) throw new Error("text is empty");
  const draft = opts.html ? await pastedDraft(text) : null;
  const source = draft ? draft.source.data : text.trim() + "\n";
  const md = draft ?? (await markdownFile(source, ""));
  if (!md.body.trim()) throw new Error(opts.html ? "the pasted text is empty" : "text is empty: only frontmatter, no text to read");
  // The same paste again is the source already here, whether or not its images were saved the first time.
  const before = sameText(lib, md.body.trim() + "\n");
  if (before) return keep(lib, before, opts);
  const saved = await saveImages(md.body.trim() + "\n");
  const { title, body } = titled(md.title, saved.body);
  // A pasted page's charts, drawn as it was read (F744), beside the images it shows.
  const assets = [...((draft?.assets) ?? []), ...saved.assets];
  // Looked for again under the write lock: the same words pasted twice at once are one source.
  const already = () => sameText(lib, body) ?? (body === saved.body ? undefined : sameText(lib, saved.body));
  const same = already();
  if (same) return keep(lib, same, opts);
  const made = await createFiledItem(lib, { type: "markdown", title, author: md.author, published: md.published, body, source: { ext: draft ? "html" : "md", data: source }, assets, skills: opts.skills }, already);
  return made.already ? keep(lib, made, opts) : made;
}

/** Pasted text under its title. A first line that is the whole title, on its own, is its heading: the reader leaves out
 *  one that is the title. */
function titled(given: string | undefined, body: string): { title: string; body: string } {
  const title = given || nameFromLine(firstWords(body));
  return { title, body: !given && !/[.,:;…]$/.test(title) && body.startsWith(title) && /^(?:\r?\n){2}/.test(body.slice(title.length)) ? `# ${body}` : body };
}

/** Pasted HTML as a Markdown source, its paste kept whole as the original (source.html), which a
 *  reimport reads the same way. */
async function pastedDraft(html: string): Promise<{ title: string; author?: string; published?: string; body: string; assets?: Asset[]; source: { ext: "html"; data: string } }> {
  // The clipboard holds only the selection's tags (`<meta charset><h1>…`), which a page reader can't place.
  const page = /<body[\s>]/i.test(html) ? html : `<!doctype html><html><head><meta charset="utf-8"></head><body>${html.replace(/^\s*<meta[^>]*>/i, "")}</body></html>\n`;
  return { ...(await pastedMarkdown(page)), source: { ext: "html", data: page } };
}
/** The same paste read again, as it was added. */
async function pastedAgain(html: string) {
  const draft = await pastedDraft(html);
  return { ...draft, body: titled(draft.title, draft.body).body };
}

/** The pasted page as Markdown: read as a page is (math, tables, code), or, when that drops much of
 *  its text, converted tag by tag. A code block's own header (ChatGPT's language label and Copy
 *  button) is left out, so the code reads as written. */
async function pastedMarkdown(html: string): Promise<{ title: string; body: string; assets?: Asset[] }> {
  const { parseHTML } = await import("linkedom");
  const { document } = parseHTML(html);
  for (const pre of document.querySelectorAll("pre")) {
    const code = pre.querySelector("code");
    if (code && code.parentElement !== pre) pre.replaceChildren(code);
  }
  // Buttons (Copy code, Copy table) and what is drawn only for the eye (KaTeX's glyphs beside its TeX).
  for (const b of document.querySelectorAll('button, [aria-hidden="true"]')) b.remove();
  // A citation pill's "+2" (two more sources behind it) is a count, not the link's name.
  for (const n of document.querySelectorAll("a span")) if (/^\+\d+$/.test(n.textContent?.trim() ?? "")) n.remove();
  // An image with no address of its own (a page's relative one) can't be fetched from a paste.
  for (const img of document.querySelectorAll("img")) if (!/^https?:\/\//i.test(img.getAttribute("src") ?? "")) img.remove();
  const page = document.toString();
  const all = wordCount(document.body?.textContent ?? "");
  // An image on its own line is its own block, never glued to the math or list beside it.
  const own = (md: string) => md.replace(/^[ \t]*(!\[(?:\\.|[^\]\\\n])*\]\([^)\n]+\))[ \t]*$/gm, "\n$1\n").replace(/\n{3,}/g, "\n\n");
  const { td, unlinkFileNames } = await import("./markdown.ts");
  const { htmlToDoc } = await import("./web.ts");
  const d = await htmlToDoc(page, "file:///pasted", 0).catch(() => null);
  if (d && wordCount(d.markdown) >= all / 2) return { title: d.title === "file:///pasted" ? "" : d.title, body: own(unlinkFileNames(d.markdown)), assets: d.assets };
  return { title: "", body: own(unlinkFileNames(td.turndown(document.body as unknown as HTMLElement))) };
}

/** A line of Markdown as the words it shows: without the marks that lay it out (a quote's >, a callout's [!note],
 *  a list's dash or number, a to-do's box, a heading's #, a table row's outer bars, a footnote's [^1]:, a comment)
 *  and with a picture as its description, a link as its text, bold, italic, struck and code as their words. Only
 *  marks that close around words are taken, so "2 * 3 * 4", "x ** y" and next_review_at stay as he wrote them, as
 *  do "#1 in sales" (no heading without a space) and "2024. A year" (no list item that long). What he escaped
 *  (\*) and what sits in a code span are his characters, never marks: they are set aside first and put back last. */
function shownWords(line: string): string {
  const held: string[] = [];
  const hold = (s: string) => `\uE000${held.push(s) - 1}\uE001`;
  // A name is a line's first words: a line with no end (a JSON export on one line) is read only 2,000 characters
  // in, since reading all of it for marks took 20 s on 480 KB (F1409).
  let s = line
    .slice(0, 2000)
    // Invisible characters go, but not a joiner inside a word: an emoji family is its people joined (U+200D), and
    // Persian and Hindi words are spelled with U+200C and U+200D.
    .replace(/[^\P{Cf}\u200c\u200d]/gu, "")
    .replace(/(?<![^\s\u200c\u200d])[\u200c\u200d]+|[\u200c\u200d]+(?![^\s\u200c\u200d])/g, "")
    .replace(/\\([\\`*_{}[\]()#+\-.!>|~])/g, (_, c: string) => hold(c))
    .replace(/(`+)(?!`)(.+?)(?<!`)\1(?!`)/g, (_, _t, code: string) => hold(code.trim()))
    .replace(/<!--.*?-->/g, "")
    .replace(/^\s*(?:>\s*)*/, "")
    .replace(/^\[![a-z]+\][+-]?\s*/i, "")
    .replace(/^\[\^[^\]]+\]:\s*/, "")
    .replace(/^(?:[-*+]|\d{1,3}[.)])\s+(?:\[[ xX]\]\s+)?/, "")
    .replace(/^#{1,6}\s+/, "");
  // A table row: its outer bars go, and a row of empty cells shows nothing.
  if (/^\|.*\|\s*$/.test(s)) s = /^[\s|]*$/.test(s) ? "" : s.replace(/^\|\s*|\s*\|\s*$/g, "");
  s = s
    .replace(/!\[([^\]]*)\]\((?:[^()]|\([^()]*\))*\)/g, "$1")
    .replace(/\[([^\]]+)\]\((?:[^()]|\([^()]*\))*\)/g, "$1")
    .replace(/(\*\*|~~)(?=\S)(.+?)(?<=\S)\1/g, "$2")
    .replace(/(?<!\*)\*(?!\*)(?=\S)(.+?)(?<=\S)(?<!\*)\*(?!\*)/g, "$1")
    .replace(/(?<![\p{L}\p{N}_])(__|_)(?=\S)(.+?)(?<=\S)\1(?![\p{L}\p{N}_])/gu, "$2");
  // Put back from the last one held: a code span can hold an escape.
  for (let i = held.length - 1; i >= 0; i--) s = s.replace(`\uE000${i}\uE001`, () => held[i]!);
  return s.trim();
}

/** A line that only lays the text out: a rule, or the row of dashes under a table's head. */
const LAYOUT = /^\s*(?:([-*_])(?:\s*\1){2,}|\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?)\s*$/;
/** The line that opens a block of code or a formula. A code fence's own line holds no other backtick, so a line
 *  that starts with a ```span``` of code is text. */
const FENCE = /^\s*(`{3,}|~{3,})[^`]*$|^\s*(\$\$)\s*$/;

/** The first words of pasted text, to name it by: its first line that shows any, as `shownWords` reads it. Pasted
 *  text that opened on a code block was named "```python", a list "- first bullet", a table "| a | b |"
 *  (F1350). A line of code or of a formula is taken as typed: its # is a comment or an include,
 *  its * a pointer, never a mark. Text that is all marks keeps its first line. */
function firstWords(body: string): string {
  const lines = body.split("\n");
  let fence = "";
  let comment = false;
  for (const l of lines) {
    if (comment) {
      comment = !l.includes("-->");
      continue;
    }
    if (fence) {
      if (l.trim().startsWith(fence) && !l.trim().replaceAll(fence[0]!, "")) fence = "";
      else if (VISIBLE.test(l)) return l.replace(/\p{Cf}/gu, "").trim();
      continue;
    }
    const open = FENCE.exec(l);
    if (open) {
      fence = open[1] ?? open[2]!;
      continue;
    }
    if (LAYOUT.test(l)) continue;
    // A comment left open runs over the lines that follow: only what stands before it is shown.
    const opened = /<!--(?!.*-->)/.exec(l);
    const words = shownWords(opened ? l.slice(0, opened.index) : l);
    if (VISIBLE.test(words)) return words;
    comment = !!opened;
  }
  return (lines.find((l) => VISIBLE.test(l)) ?? "").replace(/\p{Cf}/gu, "").trim();
}

/** The name of pasted text with no heading, from its first line. A line that fits (80) is the name. A longer one is
 *  a paragraph: its first sentence when that fits (without its full stop, as a title has none), else its first words
 *  and "…", cut between words (it once stopped inside one, "eac…": F758). A full stop ends a sentence
 *  only before a space and a word that doesn't start in lower case, so "1.4" and "e.g. this" don't. Text with no
 *  spaces to cut at is cut at 77, as before. */
export function nameFromLine(line: string): string {
  if (line.length <= 80) return line;
  const sentence = /^(.{9,78}?)([.!?。！？])(?=\s+[^\p{Ll}\s]|[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}])/u.exec(line);
  if (sentence) return sentence[1]! + (/[.。]/.test(sentence[2]!) ? "" : sentence[2]!);
  const cut = line.slice(0, 77);
  const space = /\s/.test(line[77]!) ? 77 : cut.search(/\s\S*$/);
  return (space > 20 ? cut.slice(0, space) : cut).trimEnd().replace(/[,;:]$/, "") + "…";
}

export interface SnippetInput {
  text: string;
  url?: string;
  app?: string;
  intent?: Intent;
  note?: string;
  skills?: string[];
  /** A try typed in the Forge: its one annotation is a `point`, with its cue (`when`). */
  point?: boolean;
  when?: string;
}

// A captured selection: the body is the selection; one annotation covers it.
export async function addSnippet(lib: Library, s: SnippetInput): Promise<{ item: Item; annotation: Annotation }> {
  const body = s.text.trim() + "\n";
  if (!body.trim()) throw new Error("snippet text is empty");
  // A captured selection is plain text from another app, so its first line is its name as it stands ("#1 in sales").
  const title = nameFromLine(body.split("\n")[0]!);
  const item = await createFiledItem(lib, { type: "snippet", title, body, url: s.url, source_app: s.app, skills: s.skills });
  const annotation = addHighlight(item, { exact: item.body.trim(), intent: s.intent ?? "keep", note: s.note, point: s.point, when: s.when });
  return { item, annotation };
}

/** Fills in what a source added before D77 lacks: its thumbnail and, for a PDF, the author its XMP
 *  metadata names. Returns what it found; leaves alone what is already there. */
export async function backfillSource(lib: Library, item: Item): Promise<{ thumbnail?: string; author?: string }> {
  const thumbnail = await makeThumbnail(item);
  const source = sourceFile(item);
  let author = item.meta.author;
  if (!author && item.meta.type === "pdf" && source) {
    author = await (await import("./pdf.ts")).pdfAuthor(new Uint8Array(readFileSync(source))).catch(() => undefined);
    if (author) await updateItemMeta(lib, item.meta.id, (m) => ({ ...m, author }));
  }
  return { thumbnail, author };
}
export interface Reimported {
  item: Item;
  /** False when the original reads the same as the source: nothing was written. */
  changed: boolean;
  /** Highlights whose passage moved and were re-anchored to it. */
  moved: number;
  /** Highlights whose passage is no longer in the original, removed (their cards stay). */
  removed: Annotation[];
  /** Questions whose passage is no longer in the original: kept, his own words, but placed nowhere. */
  unplaced: Annotation[];
  /** Names this reimport's stash: `undoReimport` with it puts back exactly what this one replaced. */
  step?: string;
}

// Files a reimport replaces; the previous ones wait in `.ore/reimport/<id>/<step>/` for Undo, one stash
// per reimport, so two in a row are undone one at a time, each to the version it replaced.
// layout.json (D125) belongs to the version it was read into, so Undo takes its tables back out too.
const REPLACED = (name: string) => name === "doc.md" || name === "transcript.vtt" || name === "layout.json" || name.startsWith("source.") || name === "page.html" || name === VIEW_HTML || name === VIEW_MANIFEST;
const stashRoot = (lib: Library) => join(lib.root, ".ore", "reimport");
const stashes = (lib: Library, id: string) => join(stashRoot(lib), id);
/** In a stash whose reimport is undone (it holds the newer side): a step-less undo passes over it. */
const UNDONE = "undone";
/** How long a stash is kept: the app's Undo for a reimport lives while its window is open (history.ts), so a
 *  day covers a day's work; every reimport, of any source, removes the older ones. */
const STASH_MS = 24 * 3600_000;

/** A source's stashes, oldest first (steps are ULIDs, so by time). An older Ore's one stash, its files right in
 *  the source's folder, becomes a step dated by its doc.md, so it can be undone and is removed in its turn. */
function steps(lib: Library, id: string): string[] {
  const root = stashes(lib, id);
  if (!existsSync(root)) return [];
  if (existsSync(join(root, "doc.md"))) {
    const at = statSync(join(root, "doc.md")).mtime;
    const dir = join(root, ulid(at.getTime()));
    mkdirSync(dir);
    for (const f of readdirSync(root)) if (!isUlid(f) && statSync(join(root, f)).isFile()) renameSync(join(root, f), join(dir, f));
    utimesSync(dir, at, at);
  }
  return readdirSync(root).filter(isUlid).sort();
}

/** Removes every stash older than a day, of every source. */
function pruneStashes(lib: Library) {
  if (!existsSync(stashRoot(lib))) return;
  for (const id of readdirSync(stashRoot(lib))) {
    if (!statSync(stashes(lib, id)).isDirectory()) continue;
    for (const s of steps(lib, id)) if (realNow() - statSync(join(stashes(lib, id), s)).mtimeMs > STASH_MS) rmSync(join(stashes(lib, id), s), { recursive: true, force: true });
    if (!readdirSync(stashes(lib, id)).length) rmSync(stashes(lib, id), { recursive: true, force: true });
  }
}

/** Keeps a replaced file for Undo. On the Mac's APFS a copy is a clone, sharing the blocks until either
 *  changes, so a recording (up to 200 MB) isn't stored twice; elsewhere it is a plain copy. Not a hard
 *  link: iCloud can evict or replace a synced file whose inode the unsynced stash shares. */
const keepFile = (from: string, to: string) => copyFileSync(from, to, constants.COPYFILE_FICLONE);

/** Swaps a source's text files (doc.md body and kind, source.*, transcript.vtt) with the ones in `from`,
 *  keeping the rest of its frontmatter (status, skills, progress) as it is now. */
function swapFiles(item: Item, from: string) {
  const tmp = `${from}.swap`;
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });
  for (const f of readdirSync(item.dir).filter(REPLACED)) keepFile(join(item.dir, f), join(tmp, f));
  writeAtomic(join(tmp, "highlights.json"), JSON.stringify(latestRevs(annotationRevs(item.dir))));
  const old = parseFrontmatter(readFileSync(join(from, "doc.md"), "utf8"));
  const was = ItemMetaSchema.parse(old.data);
  // New receipts keep the state this operation wrote. Only reverse fields still at that state;
  // an independent edit wins. Older receipts remain readable with their original swap behavior.
  const afterPath = join(from, "after.json");
  const after = existsSync(afterPath) ? JSON.parse(readFileSync(afterPath, "utf8")) as { meta: ItemMeta } : undefined;
  // Written over in place, never removed first, so a stop at any point leaves every file the source needs
  // (deep scan 4, EDGES-01); only a file the other version doesn't have goes, after.
  const theirs = readdirSync(from).filter((f) => REPLACED(f) && f !== "doc.md");
  for (const f of theirs) {
    if (f === VIEW_HTML || f === VIEW_MANIFEST) writeAtomic(join(item.dir, f), readFileSync(join(from, f)));
    else keepFile(join(from, f), join(item.dir, f));
  }
  // Each chapter's recall goes back with its chapter; one whose chapter the newer version lost comes back as it was.
  const back = followChapters(item.meta.chapter_recalls, item.body, old.body, was.type) ?? [];
  const lost = (was.chapter_recalls ?? []).filter((r) => !back.some((b) => b.n === r.n || (b.at === r.at && b.text === r.text)));
  const recalls = [...back, ...lost].sort((a, b) => a.n - b.n);
  const meta = { ...item.meta, type: was.type, url: was.url, video: was.video, page_added: was.page_added, author: was.author, published: was.published, structure: was.structure, text_sha256: was.text_sha256, chapter_recalls: recalls.length ? recalls : undefined };
  if (after) for (const key of ["type", "url", "video", "page_added", "author", "published", "structure"] as const) {
    if (JSON.stringify(was[key]) === JSON.stringify(after.meta[key]) || JSON.stringify(item.meta[key]) !== JSON.stringify(after.meta[key]))
      Object.assign(meta, { [key]: item.meta[key] });
  }
  writeAtomic(item.docPath, stringifyFrontmatter(meta, old.body));
  writeAtomic(join(tmp, "after.json"), JSON.stringify({ meta }));
  for (const f of readdirSync(item.dir).filter((f) => REPLACED(f) && f !== "doc.md" && !theirs.includes(f))) unlinkSync(join(item.dir, f));
  rmSync(from, { recursive: true, force: true });
  return tmp;
}

/** What an older Ore's interrupted Undo of a reimport left (it removed doc.md and the other files before
 *  writing their replacements): the `<step>.swap` copy it took first of the version on screen, complete,
 *  newest first. Never a plain step: that is the other version, with older frontmatter. */
export function reimportRecovery(lib: Library, dir: string): string | undefined {
  const id = basename(dir).slice(-26);
  if (!isUlid(id)) return;
  const root = stashes(lib, id);
  if (!existsSync(root)) return;
  const swaps = readdirSync(root).filter((s) => s.endsWith(".swap") && isUlid(s.slice(0, -5)));
  for (const name of swaps.sort((a, b) => statSync(join(root, b)).mtimeMs - statSync(join(root, a)).mtimeMs)) {
    try {
      if (ItemMetaSchema.parse(parseFrontmatter(readFileSync(join(root, name, "doc.md"), "utf8")).data).id === id) return join(root, name);
    } catch { /* an incomplete copy is not a recovery */ }
  }
}

/** Caller holds the library lock. Restores the saved version, including originals already copied from
 *  the other version by an interrupted Undo. Atomic replacements, doc.md last. */
export function recoverReimport(lib: Library, dir: string): boolean {
  if (existsSync(join(dir, "doc.md"))) return false;
  const saved = reimportRecovery(lib, dir);
  if (!saved) return false;
  for (const f of readdirSync(saved).filter((f) => REPLACED(f) && f !== "doc.md")) writeAtomic(join(dir, f), readFileSync(join(saved, f)));
  writeAtomic(join(dir, "doc.md"), readFileSync(join(saved, "doc.md")));
  return true;
}

/** A source's chapters as their text, without their markers: an EPUB's marked ones, a video's `###` ones (D115). */
function chapterTexts(body: string, type: ItemType): string[] {
  const lines = body.split("\n");
  const out: string[] = [];
  for (let n = 1; ; n++) {
    const at = chapterLines(body, n, type);
    if (!at) return out;
    out.push(lines.slice(at.from - 1, at.to).filter((l) => !/^<!-- chapter \d+ -->$/.test(l.trim())).join("\n").trim());
  }
}

/** A chapter's saved recall (D115) follows its chapter, known by its first line (its heading), when the text
 *  it was read from changes to `to`: reordered, added to or cut. Of chapters starting alike, the one that reads
 *  the same, then the one in its old place, wins; with none, its old place, if that holds no other old chapter.
 *  One whose chapter is gone leaves chapter_recalls; its words stay in the source's note (F570). */
function followChapters(recalls: ItemMeta["chapter_recalls"], from: string, to: string, type: ItemType): ItemMeta["chapter_recalls"] {
  if (!recalls?.length) return recalls;
  const first = (t: string) => t.split("\n").find((l) => l.trim())?.trim() ?? "";
  const old = chapterTexts(from, type);
  const now = chapterTexts(to, type);
  const taken = new Set<number>();
  const out: NonNullable<ItemMeta["chapter_recalls"]> = [];
  const unmatched: typeof recalls = [];
  for (const r of recalls) {
    const text = old[r.n - 1];
    if (text === undefined) continue;
    const hits = now.flatMap((t, i) => (!taken.has(i) && first(t) === first(text) ? [i] : []));
    const i = hits.find((i) => now[i] === text) ?? (hits.includes(r.n - 1) ? r.n - 1 : hits[0]);
    if (i === undefined) unmatched.push(r);
    else (taken.add(i), out.push({ ...r, n: i + 1 }));
  }
  // A chapter whose heading was reworded is still the one in its place, unless that place now holds another of
  // the old chapters, moved there; a recall leaves only when its place is gone.
  const headings = new Set(old.map(first));
  for (const r of unmatched) {
    const i = r.n - 1;
    if (i >= now.length || taken.has(i) || headings.has(first(now[i]!))) continue;
    taken.add(i);
    out.push(r);
  }
  return out.length ? out.sort((a, b) => a.n - b.n) : undefined;
}

/** A course lesson as it is read again. A lesson added as a bare video (before D92) keeps only its
 *  video's link, so its page comes from the course page again, by its place in the course. */
async function lessonOf(item: Item): Promise<CourseLesson> {
  const { url, course, type, video, title } = item.meta;
  if (url && isYoutubeUrl(url) && course?.url && isCourseUrl(course.url) && !isYoutubeUrl(course.url)) {
    const l = (await planCourse(course.url)).lessons[course.part - 1];
    if (l?.video && youtubeId(l.video) === youtubeId(url!)) return { ...l, title };
  }
  return { title, url: url!, video: video ?? (type === "youtube" ? url : undefined) };
}

/** A video file's source read again: its transcript, as heard when it was added; the video stays as it is. */
function videoAgain(item: Item, kept: string): NewItem {
  const vtt = readFileSync(join(item.dir, "transcript.vtt"), "utf8");
  return { type: "article", title: item.meta.title, body: vttToBody(vtt), source: { ext: extname(kept).slice(1), file: join(item.dir, kept) }, transcript: vtt };
}

function savedVideoCaptions(item: Item): string | undefined {
  const path = join(item.dir, item.meta.video ? "transcript.vtt" : "source.vtt");
  return existsSync(path) ? decodeText(readFileSync(path)) : undefined;
}

/** Fetches a source's original again and puts its new text in place: the same source (id, cards,
 *  notes, progress, title he gave it), its highlights re-anchored where their passage still is, and
 *  the ones whose passage is gone removed, except questions (his own words, listed on the skill page).
 *  The previous version is kept for `undoReimport`. */
export async function reimportSource(lib: Library, ref: string, { local = false, regions: read, onProgress, turn = (f) => f(), stash = true }: { local?: boolean; regions?: Region[]; onProgress?: AddOptions["onProgress"]; turn?: Turn; /** False where no Undo can reach it (a fill, D227): nothing is kept. */ stash?: boolean } = {}): Promise<Reimported> {
  const item = findItem(lib, ref);
  const { url, course, type } = item.meta;
  // `local` reads the kept copy of a link's file too (a PDF's tables, read from the copy they came from).
  const copy = keptOriginal(item.dir);
  const kept = url && !(local && copy) ? undefined : copy;
  // A file's source whose kept copy was deleted says so, not that it never came from a file (F5).
  if (!canReimport(item)) throw new Error(type === "markdown" || type === "snippet" || url ? "Only a source added from a link or a file can be reimported." : "The file it came from is no longer kept beside this source, so there is nothing to read again. Add the file again to read it fresh.");
  // The saved reading is of the kept PDF (layout.json and source.pdf are replaced together): a link read
  // again applies it only if it serves the same file.
  const savedPdf = !read && existsSync(join(item.dir, "source.pdf")) ? new Uint8Array(readFileSync(join(item.dir, "source.pdf"))) : undefined;
  const regions = read ?? layoutOf(item.dir);
  // A pasted page (source.html beside a Markdown source) is read as it was pasted.
  const pasted = type === "markdown" && !url && kept === "source.html";
  const savedCaptions = savedVideoCaptions(item);
  const draft = await (async () => withImages(pasted ? { type: "markdown" as const, ...(await pastedAgain(readFileSync(join(item.dir, kept), "utf8"))) } : course && !kept ? await lessonDraft(await lessonOf(item), savedCaptions) : !kept ? await fromUrl(url!, { savedCaptions, regions, regionsOf: savedPdf, episode: existsSync(pageFile(item)), onProgress }) : VIDEO_TYPES.includes(extname(kept).slice(1)) ? videoAgain(item, kept) : await fromBytes(new Uint8Array(readFileSync(join(item.dir, kept))), kindOf(kept)!, kept, url, url, { savedCaptions, regions, titled: item.meta.title })))().catch(async (e: Error) => {
    // A recording that can't be heard again here, from its file or its link, keeps the transcript it has: nothing to paste.
    const { PASTE_STEP } = await import("./audio.ts");
    throw PASTE_STEP.test(e.message) ? new Error(e.message.replace(PASTE_STEP, " Its transcript is as it was.")) : e;
  });
  if (draft.owed?.length) throw new Error("This video’s transcript comes in through your Mac.");
  if (kept && !url && !pasted && kindOf(kept) === "html") {
    const path = join(item.dir, kept);
    draft.originalView = await savedHtmlView(decodeText(new Uint8Array(readFileSync(path))), path, decodeText, { keptIn: item.dir }).catch(() => undefined);
  }
  if (kept) await savedPictures(draft, item);
  return turn(() => rewrite(lib, item, draft, draft.type !== "pdf" || draft.staleLayout ? undefined : regions, kept, stash));
}

/** A date's day (2024-01-01), however it is written; undefined when it is no date. */
function day(d: string | undefined): string | undefined {
  const s = cleanDate(d);
  if (!s) return undefined;
  const iso = s.match(/^\d{4}-\d{2}-\d{2}/)?.[0];
  if (iso) return iso;
  return localDay(s);
}

/** A file's pictures that sat beside it (a saved page's `figure.png`) are not beside its kept copy, so read
 *  again they can't be found: each one left as a `file://` link takes the picture the source already saved
 *  for it, the same alt text in the same turn (F568). An Ore before 11-06 (#9) saved none and linked the file
 *  on disk instead: that link is read now and the picture saved beside the source (F1352). */
async function savedPictures(draft: { body: string; assets?: Asset[] }, item: Item) {
  const IMG = /!\[((?:\\.|[^\]\\\n])*)\]\(([^)\s]+)\)/g;
  const saved = [...item.body.matchAll(IMG)].filter((m) => (m[2]!.startsWith("assets/") && existsSync(join(item.dir, m[2]!))) || (m[2]!.startsWith("file:///") && localImageSaves(m[2]!))).map((m) => ({ alt: m[1]!, path: m[2]! }));
  const body = draft.body.replace(IMG, (all, alt: string, src: string) => {
    // A `file://` link, or a path as the file wrote it ("images/neuron.png" in a notebook): neither is beside the kept copy.
    if (!src.startsWith("file:") && (/^[a-z][\w+.-]*:|^\/\/|^#/i.test(src) || src.startsWith("assets/"))) return all;
    // The same words, however each reader wrote them: one escapes an underscore (`\_`), an older one didn't.
    const plain = (t: string) => t.replace(/\\([\\`*_{}[\]()#+\-.!>|~])/g, "$1");
    const i = saved.findIndex((p) => plain(p.alt) === plain(alt));
    return i < 0 ? all : `![${alt}](${saved.splice(i, 1)[0]!.path})`;
  });
  if (!/\]\(file:\/\/\//.test(body)) return void (draft.body = body);
  const read = await saveImages(body, { local: true });
  draft.body = read.body;
  draft.assets = [...(draft.assets ?? []), ...read.assets];
}

/** The original a file source is read again from: the copy kept beside it (source.*), so a better reader
 *  reaches it (a recording heard again, D167; a Word file, a screenshot). Text (a Markdown file, pasted
 *  text) reads the same every time, so there is nothing to read again. */
const keptOriginal = (dir: string) => readdirSync(dir).find((f) => f.startsWith("source.") && !/\.(md|markdown|txt|text)$/i.test(f) && (kindOf(f) || VIDEO_TYPES.includes(extname(f).slice(1))));

/** Whether Reimport has an original to read: a link, or a file's kept copy (D93). The ⋯ menu offers it by this. */
export const canReimport = (item: Item) => item.meta.type !== "snippet" && (!!item.meta.url || !!keptOriginal(item.dir));

/** One library change at a time where commands share a process (the iPhone): the reading above can take
 *  minutes and holds nothing; the writing below takes its turn. */
export type Turn = <T>(f: () => Promise<T>) => Promise<T>;

/** `draft`, read again from where `item` came from, in its place: the old version stashed for Undo, its
 *  highlights moved to the new text. */
async function rewrite(lib: Library, was: Item, draft: NewItem, regions: Region[] | undefined, kept?: string, stash = true): Promise<Reimported> {
  // As it is now: he may have renamed or filed it while it was read, and one he deleted is not brought back.
  const item = findItem(lib, was.meta.id);
  const { url, course } = item.meta;
  if (!draft.body.trim()) throw new Error("Found no text to read at the original now. It may have moved; open it to check.");
  // An episode he added its page text to keeps it, after the transcript, so its highlights re-anchor (D215).
  const section = item.meta.page_added && draft.page ? await pageSection(draft.page, url, item.meta.title) : undefined;
  const tail = section && below(draft.body, section.text);
  if (section && tail) {
    draft.body += tail;
    draft.assets = [...(draft.assets ?? []), ...section.assets];
  }
  // The same text under a new byline or date is still news: they come in, and the new original with them, as for
  // new text (F574).
  // A date is news by its day, however it is written ("2024-01-01", "2024-01-01T09:30:00Z"); an empty one is none.
  const byline = (!item.meta.author && !!draft.author?.trim()) || (!!day(draft.published) && day(draft.published) !== day(item.meta.published));
  if (draft.body === item.body && !byline) {
    // A better reader may learn something about the same text: a PDF's tables still to be read (D125).
    if (String(draft.structure ?? "") !== String(item.meta.structure ?? "")) item.meta = await updateItemMeta(lib, item.meta.id, (m) => ({ ...m, structure: draft.structure }));
    if (draft.originalView) await withLock(paths.lock(lib), () => keepOriginalView(findItem(lib, item.meta.id).dir, draft.originalView!));
    return { item, changed: false, moved: 0, removed: [], unplaced: [] };
  }
  const step = stash ? ulid() : undefined;
  return withLock(paths.lock(lib), () => {
    // A second reimport can finish while this one fetches. Check the copy on disk under
    // the write lock, before stashing or replacing a page or a standalone video's captions.
    const current = readItemDir(item.dir);
    if (current.meta.video && !draft.video && existsSync(join(item.dir, "transcript.vtt")))
      throw new Error("Couldn’t bring back the page with its video transcript. The source was left as it was. Try again later.");
    const source = draft.source;
    const incoming = draft.video ? draft.transcript : source?.ext === "vtt" && "data" in source ? (typeof source.data === "string" ? source.data : decodeText(new Uint8Array(source.data))) : undefined;
    if (incoming && cutsOffCaptions(savedVideoCaptions(current), incoming))
      throw new Error("The transcript lacks part of the saved copy. The source was left as it was. Try again later.");
    pruneStashes(lib);
    if (step) {
      const dir = join(stashes(lib, item.meta.id), step);
      mkdirSync(dir, { recursive: true });
      for (const f of readdirSync(item.dir).filter(REPLACED)) keepFile(join(item.dir, f), join(dir, f));
      writeAtomic(join(dir, "highlights.json"), JSON.stringify(latestRevs(annotationRevs(item.dir))));
    }
    // A file read again from its kept copy keeps that copy as it is: the same bytes need no second write.
    const same = draft.source && kept === `source.${draft.source.ext}` ? kept : undefined;
    for (const f of readdirSync(item.dir).filter((f) => REPLACED(f) && f !== "doc.md" && f !== same && !(draft.originalView && (f === VIEW_HTML || f === VIEW_MANIFEST)))) unlinkSync(join(item.dir, f));
    if (draft.source && !same) writeSource(item.dir, draft.source);
    if (draft.transcript) writeAtomic(join(item.dir, "transcript.vtt"), draft.transcript);
    if (draft.page) writeAtomic(join(item.dir, "page.html"), draft.page);
    if (draft.originalView) keepOriginalView(item.dir, draft.originalView);
    if (regions?.length) writeAtomic(join(item.dir, "layout.json"), JSON.stringify(regions));
    // Images are named by their content, so the previous version's stay for Undo and shared ones are not copied twice.
    for (const a of draft.assets ?? []) writeAtomic(join(item.dir, "assets", a.name), a.data);
    // Compare against the actual old body, not its possibly stale hash after a hand edit.
    // Otherwise restoring the captured text can skip reanchoring highlights added to that edit.
    // A lesson read from its course page again (lessonOf) gains its page's link.
    const now = current.meta;
    const added = tail ? recordEnd(lib, item.meta.id, draft.body.length - tail.length, tail) : undefined;
    const meta = { ...now, text_sha256: sha256(current.body), type: draft.type, url: course ? (draft.url ?? url) : url, video: draft.video, page_added: added, author: now.author || draft.author?.trim() || undefined, published: draft.published?.trim() || now.published, structure: draft.structure, owed: undefined, owed_error: undefined, chapter_recalls: followChapters(now.chapter_recalls, item.body, draft.body, draft.type) };
    writeAtomic(item.docPath, stringifyFrontmatter(meta, draft.body));
    // The inverse records only what this rewrite wrote, before another command can edit it.
    const next = readItemDir(item.dir);
    const report = reanchorAnnotations(next, current.body);
    const orphans = readAnnotations(next).filter((a) => report.orphaned.includes(a.id));
    const gone = orphans.filter((a) => !hasMark(a, "question"));
    for (const a of gone) reviseAnnotation(next, a, { status: "deleted" });
    const finalMeta = { ...meta, text_sha256: sha256(next.body) };
    writeAtomic(item.docPath, stringifyFrontmatter(finalMeta, next.body));
    if (step) writeAtomic(join(stashes(lib, item.meta.id), step, "after.json"), JSON.stringify({
      meta: finalMeta, highlights: latestRevs(annotationRevs(item.dir)),
    }));
    return { item: readItemDir(item.dir), changed: true, moved: report.moved.length, removed: gone, unplaced: orphans.filter((a) => hasMark(a, "question")), step };
  });
}

/** Where a source with a part owed is noted, beside the links waiting in inbox/: a pass that finds none
 *  reads one folder, not every source. */
const owedNote = (lib: Library, id: string) => join(paths.inbox(lib), `${id}.owed.json`);

/** Whether this device has what a source's owed part takes: yt-dlp for a video's transcript, speech for
 *  an episode's. */
export const canFill = async (item: Item) => (item.meta.type === "youtube" ? !!ytDlp() : (await import("./audio.ts")).canTranscribe());

/** Fills what was added with a part owed (D227): a video a phone has no yt-dlp for, an episode that came
 *  in at once and is downloaded and heard after. Each is read again here, as a reimport, when this device
 *  can. The device that added one and can fill it goes first; another waits five minutes, as for the links
 *  in the inbox. One that fails keeps its reason and waits for a Reimport by hand, so a video that is gone
 *  isn't asked for on every pass. */
export async function fillOwed(lib: Library, opts: { onProgress?: (id: string, done: number, label?: string) => void; turn?: Turn; now?: number } = {}): Promise<Item[]> {
  if (!existsSync(paths.inbox(lib))) return [];
  const notes = readdirSync(paths.inbox(lib)).filter((n) => n.endsWith(".owed.json") && !n.startsWith("."));
  const turn: Turn = opts.turn ?? ((f) => f());
  const filled: Item[] = [];
  for (const name of notes) {
    const id = name.replace(/\.owed\.json$/, "");
    let item: Item;
    let note: { device?: string; added?: string; self?: boolean } = {};
    try {
      item = findItem(lib, id);
      note = JSON.parse(readFileSync(join(paths.inbox(lib), name), "utf8")) as typeof note;
    } catch {
      continue; // its source hasn't arrived yet (iCloud), or a synced copy of the note
    }
    if (!(await canFill(item))) continue;
    const theirs = note.self && note.device !== deviceName() && (opts.now ?? Date.now()) - Date.parse(note.added ?? "") < THEIRS_FIRST_MS;
    if (theirs) continue;
    if (item.meta.owed?.length && !item.meta.owed_error) {
      // Its own now: a long download here starts the other devices' five minutes again, so two never hear it at once.
      writeAtomic(owedNote(lib, id), JSON.stringify({ ...note, id, owed: item.meta.owed, device: deviceName(), added: nowIso(), self: true }) + "\n");
      try {
        filled.push((await reimportSource(lib, id, { onProgress: (done, label) => opts.onProgress?.(id, done, label), turn, stash: false })).item);
      } catch (e) {
        // Archived or deleted while it downloaded: nothing left to mark.
        await turn(() => updateItemMeta(lib, id, (m) => ({ ...m, owed_error: e instanceof Error ? e.message : String(e) }))).catch(() => {});
      }
    }
    rmSync(owedNote(lib, id), { force: true });
  }
  return filled;
}

/** What the page reader saw in a source's PDF (D125, D346), kept beside it as `layout.json`
 *  so a reimport keeps it without reading the PDF's pages again. */
function layoutOf(dir: string): Region[] | undefined {
  try {
    return JSON.parse(readFileSync(join(dir, "layout.json"), "utf8")) as Region[];
  } catch {
    return undefined;
  }
}

const tablesFile = (lib: Library, id: string, ext: "reading" | "error" | "step") => join(paths.logs(lib), `tables-${id}.${ext}`);

/** Reads a PDF source's pages with PaddleOCR-VL (D346) and puts its tables and formulas in the text in place of
 *  pdf.js's lines, through a reimport from the kept PDF: the prose is unchanged, so every highlight
 *  stays where it is. While it runs, and after it fails, `tablesState` says so. */
export async function readTables(lib: Library, ref: string): Promise<Reimported & { regions: number }> {
  const item = findItem(lib, ref);
  if (item.meta.type !== "pdf" || !existsSync(join(item.dir, "source.pdf"))) throw new Error("Only a PDF source has tables and formulas to read.");
  markTablesReading(lib, item.meta.id, process.pid);
  try {
    const { runPaddle, regionsFrom } = await import("./paddle.ts");
    const pdf = join(item.dir, "source.pdf");
    const regions = regionsFrom(await runPaddle(pdf), await pageViews(new Uint8Array(readFileSync(pdf))));
    const r = await reimportSource(lib, item.meta.id, { local: true, regions });
    // Nothing to swap in is still a reading: the PDF stops offering it.
    if (!r.changed) writeAtomic(join(item.dir, "layout.json"), JSON.stringify(regions));
    // A read run in the background names its step for the reader's Undo (tablesState).
    else if (r.step) writeFileSync(tablesFile(lib, item.meta.id, "step"), r.step);
    rmSync(tablesFile(lib, item.meta.id, "error"), { force: true });
    return { ...r, regions: regions.filter((x) => x.kind === "table" || x.kind === "formula" || (x.kind === "text" && x.head)).length };
  } catch (e) {
    writeFileSync(tablesFile(lib, item.meta.id, "error"), e instanceof Error ? e.message : String(e));
    throw e;
  } finally {
    rmSync(tablesFile(lib, item.meta.id, "reading"), { force: true });
  }
}

/** Marks a PDF's tables as being read by the run `pid`, until it ends. */
export function markTablesReading(lib: Library, id: string, pid: number): void {
  mkdirSync(paths.logs(lib), { recursive: true });
  rmSync(tablesFile(lib, id, "step"), { force: true });
  writeFileSync(tablesFile(lib, id, "reading"), String(pid));
}

/** Where a PDF's tables stand: being read now, read (its layout.json, with the step its Undo takes back), or why
 *  the last reading failed; for one with tables or formulas still read as lines, whether the reader is here to read them. */
export function tablesState(lib: Library, item: Item): { tables?: "reading" | "read"; tables_step?: string; tables_error?: string; tables_reader?: boolean } {
  if (item.meta.type !== "pdf") return {};
  const pid = Number(readOr(tablesFile(lib, item.meta.id, "reading")));
  if (pid && alive(pid)) return { tables: "reading" };
  if (existsSync(join(item.dir, "layout.json"))) {
    const step = readOr(tablesFile(lib, item.meta.id, "step"));
    return step ? { tables: "read", tables_step: step } : { tables: "read" };
  }
  const error = readOr(tablesFile(lib, item.meta.id, "error"));
  const reader = item.meta.structure?.length ? { tables_reader: !!paddlePath() } : {};
  return error ? { tables_error: error, ...reader } : reader;
}

const readOr = (f: string) => {
  try {
    return readFileSync(f, "utf8").trim();
  } catch {
    return "";
  }
};
const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

/** Puts back the version the reimport `step` replaced, highlights included; run again with that step, it redoes
 *  it. Without a step it undoes the newest reimport not undone yet, so each call goes one further back. */
export async function undoReimport(lib: Library, ref: string, step?: string): Promise<Item> {
  // Old versions unlinked doc.md before replacing it. Recover before findItem, which
  // deliberately omits folders without a document.
  if (isUlid(ref)) await withLock(paths.lock(lib), () => {
    for (const year of subdirs(paths.items(lib)))
      for (const folder of subdirs(join(paths.items(lib), year)))
        if (folder.endsWith("-" + ref)) recoverReimport(lib, join(paths.items(lib), year, folder));
  });
  const item = findItem(lib, ref);
  const name = step ?? steps(lib, item.meta.id).filter((s) => !existsSync(join(stashes(lib, item.meta.id), s, UNDONE))).at(-1);
  const dir = join(stashes(lib, item.meta.id), name && isUlid(name) ? name : "-");
  if (!existsSync(join(dir, "doc.md"))) throw new Error("There is no reimport of this source to undo.");
  return withLock(paths.lock(lib), () => {
    const saved = JSON.parse(readFileSync(join(dir, "highlights.json"), "utf8")) as Annotation[];
    const afterPath = join(dir, "after.json");
    const after = existsSync(afterPath) ? JSON.parse(readFileSync(afterPath, "utf8")) as { highlights?: Annotation[] } : undefined;
    const expected = new Map(after?.highlights?.map((a) => [a.id, a]));
    const undone = existsSync(join(dir, UNDONE));
    const tmp = swapFiles(readItemDir(item.dir), dir);
    // The swap's other side becomes the stash, so the next call with its step redoes.
    mkdirSync(dir, { recursive: true });
    for (const f of readdirSync(tmp)) keepFile(join(tmp, f), join(dir, f));
    rmSync(tmp, { recursive: true, force: true });
    if (!undone) writeFileSync(join(dir, UNDONE), "");
    const now = readItemDir(item.dir);
    const current = new Map(latestRevs(annotationRevs(now.dir)).map((a) => [a.id, a]));
    const keep = new Set(saved.map((a) => a.id));
    for (const s of saved) {
      const c = current.get(s.id);
      if (!c) continue;
      const e = expected.get(s.id);
      const selector = (a: Annotation) => ({ exact: a.exact, prefix: a.prefix, suffix: a.suffix, start: a.start, end: a.end });
      const patch: Partial<Annotation> = {};
      // Status and passage are independent: a later deletion stays deleted even when its passage moves back.
      if ((!after?.highlights || (e && c.status === e.status && s.status !== e.status)) && c.status !== s.status) patch.status = s.status;
      if ((!after?.highlights || (e && JSON.stringify(selector(c)) === JSON.stringify(selector(e))))
        && JSON.stringify(selector(c)) !== JSON.stringify(selector(s))) Object.assign(patch, selector(s));
      if (Object.keys(patch).length) reviseAnnotation(now, c, patch);
    }
    // A highlight made on the other version, not on this one, re-anchors here or stays orphaned (kept).
    // The swap wrote this version's own hash, so the re-anchor is told the text changed: the highlight's offsets
    // are still the other version's (F853).
    if ([...current.values()].some((a) => !keep.has(a.id) && a.status !== "deleted")) {
      const currentItem = readItemDir(now.dir);
      reanchorAnnotations({ ...currentItem, meta: { ...currentItem.meta, text_sha256: "" } }, item.body);
      if (currentItem.meta.text_sha256 !== sha256(currentItem.body)) writeAtomic(currentItem.docPath, stringifyFrontmatter({ ...currentItem.meta, text_sha256: sha256(currentItem.body) }, currentItem.body));
    }
    writeAtomic(afterPath, JSON.stringify({ meta: readItemDir(now.dir).meta, highlights: latestRevs(annotationRevs(now.dir)) }));
    return readItemDir(now.dir);
  });
}

export { academyLessons, addCourse, isCourseUrl, isPlaylistUrl, planCourse, type CourseAdded, type CourseLesson, type CoursePlan } from "./course.ts";
