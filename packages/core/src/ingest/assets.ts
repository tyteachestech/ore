import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, resolve, sep } from "node:path";
import type { Asset, NewItem } from "../items.ts";

// The images a source shows are saved into its folder (D96): the library stays readable offline and
// after the site changes. Each remote `![…](https://…)` becomes `![…](assets/<hash>.<ext>)`; an image
// that won't download keeps its link, so a slow or broken host never fails the add.

/** An image past this size is left as a link: a source is for reading, not an image archive. */
export const MAX_IMAGE = 5 * 1024 * 1024;
/** Images per source, and bytes in all, past which the rest stay links. */
const MAX_IMAGES = 80;
export const MAX_TOTAL = 60 * 1024 * 1024;
/** Seconds given to a site that refuses pictures asked for too fast (bioRxiv, past about 45), when it names no time of
 *  its own, and the longest named one waited for. */
const [MOMENT, LONGEST] = [15, 30];
/** Smaller than this is a tracking pixel or a spacer. */
const MIN_IMAGE = 100;

const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/jpg": "jpg", "image/gif": "gif", "image/webp": "webp", "image/svg+xml": "svg", "image/avif": "avif" };

/** The file name an image is saved under: its content's hash, so the same image is stored once. */
export const assetName = (data: Uint8Array, ext: string) => `${createHash("sha256").update(data).digest("hex").slice(0, 16)}.${ext}`;

const IMAGE = /(!\[(?:\\.|[^\]\\\n])*\]\()((?:(?:https?|file):\/\/|data:image\/[\w.+-]+;base64,)(?:\\.|[^)\\\s])+)((?:\s+"[^"\n]*")?\))/g;
/** An address as it is, without the \ Markdown sets before its brackets ("Cover (2).avif"): asked for with them, no such picture was found. */
const plain = (url: string) => url.replace(/\\([()\\])/g, "$1");
const FILE_EXT: Record<string, string> = { png: "png", jpg: "jpg", jpeg: "jpg", gif: "gif", webp: "webp", svg: "svg", avif: "avif" };

/** A saved web page's own image (its `_files` folder beside it), read from disk; null when it isn't one,
 *  or when it lies outside `within` (Ore Cloud: only the job's upload, never the server's own disk). */
function localImage(url: string, within?: string): Uint8Array | null {
  try {
    const path = resolve(decodeURIComponent(new URL(url).pathname));
    if (within && !path.startsWith(resolve(within) + sep)) return null;
    if (!FILE_EXT[extname(path).slice(1).toLowerCase()] || !existsSync(path) || statSync(path).size > MAX_IMAGE) return null;
    return new Uint8Array(readFileSync(path));
  } catch {
    return null;
  }
}

/** Whether a `file://` image would be saved: a link to one that would not must stay as it was written. */
export const localImageSaves = (url: string, within?: string) => (localImage(url, within)?.length ?? 0) >= MIN_IMAGE;

/** Downloads the body's remote images and points the body at the saved copies. */
export async function saveImages(body: string, opts: { referer?: string; local?: boolean; within?: string } = {}): Promise<{ body: string; assets: Asset[] }> {
  // `file://` images are read only for a file he added himself (a saved page), never for a web page.
  const urls = [...new Set([...body.matchAll(IMAGE)].map((m) => plain(m[2]!)))].filter((u) => opts.local || !u.startsWith("file:")).slice(0, MAX_IMAGES);
  const saved = new Map<string, Asset>();
  let total = 0;
  const site = (url: string) => URL.parse(url)?.host ?? "";
  /** Sites that said they are asked too fast, and the seconds each wants. */
  const busy = new Map<string, number>();
  /** Their pictures still to ask for. */
  const refused = new Set<string>();
  const one = async (url: string) => {
    const host = site(url);
    if (busy.has(host)) return void refused.add(url);
    // One written into the page itself (every chart of a post made from a notebook), or a file beside a saved page.
    const written = /^data:([^;]+);base64,(.+)$/.exec(url);
    if (written || url.startsWith("file:")) {
      const data = written ? new Uint8Array(Buffer.from(written[2]!, "base64")) : localImage(url, opts.within);
      const ext = written ? EXT[written[1]!.toLowerCase()] : FILE_EXT[extname(url).slice(1).toLowerCase()];
      if (!data || !ext || data.length < MIN_IMAGE || data.length > MAX_IMAGE || total + data.length > MAX_TOTAL) return;
      total += data.length;
      return void saved.set(url, { name: assetName(data, ext), data });
    }
    const get = (from: string) => fetch(from, { headers: opts.referer ? { referer: opts.referer } : {}, signal: AbortSignal.timeout(15000) }).catch(() => null);
    // PLOS's largest copy of a photo can be too big to keep, or too slow: the one its page shows, then.
    for (const from of new Set([url, url.replace(/(\/figure\/image\?.*size=)large/, "$1medium")])) {
      const res = await get(from);
      if (res?.status === 429) {
        const named = parseInt(res.headers.get("retry-after") ?? "", 10);
        busy.set(host, Number.isNaN(named) ? MOMENT : named);
      }
      const type = res?.headers.get("content-type")?.split(";")[0]?.trim() ?? "";
      // A store of files that says nothing of what each is (Research Square's figures): its name does.
      const ext = EXT[type] ?? (/octet-stream$/.test(type) ? FILE_EXT[extname(new URL(from).pathname).slice(1).toLowerCase()] : undefined);
      if (!res?.ok || !ext || Number(res.headers.get("content-length") ?? 0) > MAX_IMAGE) {
        void res?.body?.cancel().catch(() => {});
        if (busy.has(host)) return void refused.add(url);
        continue;
      }
      const data = new Uint8Array(await res.arrayBuffer().catch(() => new ArrayBuffer(0)));
      if (data.length < MIN_IMAGE || data.length > MAX_IMAGE || total + data.length > MAX_TOTAL) continue;
      total += data.length;
      return void saved.set(url, { name: assetName(data, ext), data });
    }
  };
  // A few at a time, so a page of 80 images doesn't open 80 connections at once.
  const all = async (left: string[]) => {
    for (let i = 0; i < left.length; i += 6) await Promise.all(left.slice(i, i + 6).map(one));
  };
  await all(urls);
  // Refused for asking too fast: that site's rest again, after the moment it asks for, while more come each time
  // (Wikipedia sent 13 of an article's 43, and one more go left 30 as links), five times and a minute of waiting at most.
  for (let round = 0, had = -1, left = 60; round < 5 && saved.size > had; round++) {
    const soon = new Map([...busy].filter(([, wait]) => wait <= LONGEST));
    const wait = Math.max(...soon.values());
    if (!soon.size || wait > left) break;
    [had, left] = [saved.size, left - wait];
    await new Promise((done) => setTimeout(done, wait * 1000));
    const again = [...refused].filter((u) => soon.has(site(u)));
    for (const host of soon.keys()) busy.delete(host);
    for (const u of again) refused.delete(u);
    await all(again);
  }
  const out = body.replace(IMAGE, (all, pre, url, post) => (saved.has(plain(url)) ? `${pre}assets/${saved.get(plain(url))!.name}${post}` : all));
  const assets = [...new Map([...saved.values()].map((a) => [a.name, a])).values()];
  return { body: out, assets };
}

/** A draft with the images its body shows saved beside it, for the kinds that show images. */
export async function withImages<T extends Omit<NewItem, "skills" | "course">>(draft: T, within?: string): Promise<T> {
  if (draft.type !== "article" && draft.type !== "markdown") return draft;
  const { body, assets } = await saveImages(draft.body, { referer: draft.url, local: !draft.url, within });
  return { ...draft, body, assets: [...(draft.assets ?? []), ...assets] };
}
