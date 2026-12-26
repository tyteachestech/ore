import { openPath, openUrl, revealItemInDir } from "@tauri-apps/plugin-opener";
import { STORAGE } from "./details";
import type { Item } from "./ore";

const decoded = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s; // a bare % in the name
  }
};

/** Where a source came from: its web address, else the file kept at capture (source.epub, …). */
export function originalLabel(item: Item): string | null {
  if (item.url) {
    try {
      const at = new URL(item.url);
      // A storage host's name is random letters ("d3o9bzvr1aje7d.cloudfront.net"): the file's own name says what it is.
      const file = STORAGE.test(at.hostname) && /[^/]+\.[a-z0-9]{2,5}$/i.exec(at.pathname)?.[0];
      return file ? decoded(file) : at.hostname.replace(/^www\./, "");
    } catch {
      return item.url;
    }
  }
  // The file's own name ("chapter-3.pdf"), as Finder shows it, not "Original PDF".
  return item.source_file?.split("/").pop() ?? null;
}

/** Where the player's Open on YouTube goes: the video itself, not the page that plays it (a course lesson; Codex UX
 *  sweep 10), else the original. */
export const playerLink = (item: Pick<Item, "video" | "url">) => item.video ?? item.url ?? null;

/** Opens the web page in the browser, or the original file in its default app. */
export async function openOriginal(item: Item): Promise<void> {
  if (item.url) await openUrl(item.url);
  else if (item.original_view || item.source_file) await openPath(item.original_view ?? item.source_file!);
  else throw new Error("This source has no original to open");
}

/** The file a source lives in, for pasting into a terminal or an AI chat: the original kept at
 *  capture (source.pdf, …), else the saved text (doc.md). Finder's Copy as Pathname. */
export const pathOf = (item: Pick<Item, "dir" | "source_file">) => item.source_file ?? `${item.dir.replace(/\/$/, "")}/doc.md`;

/** Shows the source's folder in Finder with its original file selected. */
export const revealInFinder = (item: Item) => revealItemInDir(item.source_file ?? item.dir);

/** The published date under a source's title, as Reeder and Matter show it ("Dec 19, 2024"); a bare year
 *  stays a year, one in words ("21 February 2022", a journal's PDF) is read as it says, without its time and zone, and anything unreadable shows nothing rather than a wrong date. */
export function pubDate(s: string | undefined): string | null {
  if (!s) return null;
  if (/^\d{4}$/.test(s)) return s;
  const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?/.exec(s);
  if (!m && !/[a-z]{3}/i.test(s)) return null;
  s = s.replace(/\s+\d\d?:\d\d.*/, "");
  const day = m ? m[3] : /\b\d\d?\b/.test(s);
  const d = m ? new Date(+m[1]!, +m[2]! - 1, +(day || 1)) : new Date(day ? s : `1 ${s}`); // WebKit reads no month without a day
  if (isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-US", { year: "numeric", month: "short", ...(day ? { day: "numeric" } : {}) });
}
