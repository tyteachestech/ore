// What a right-click (a hold on the iPhone) on a thing in a source's text offers: a link, a picture, an equation.
// The words themselves keep the Mac's own menu, and a highlight its own (Reader.tsx).
import type { MenuAction } from "./Menu";
import { sameLink } from "./paste";

export type TextObject = { kind: "link"; href: string } | { kind: "figure"; img: HTMLImageElement } | { kind: "math"; tex: string } | { kind: "moment"; t: number } | { kind: "heading"; el: HTMLElement };

/** The thing under the pointer. A picture that is a link to somewhere else is that link. */
export function objectAt(target: EventTarget | null, doc: HTMLElement | null): TextObject | null {
  const el = target instanceof Element ? target : null;
  if (!el || !doc?.contains(el)) return null;
  const stamp = el.closest<HTMLElement>(".ts[data-t]");
  if (stamp) return { kind: "moment", t: Number(stamp.dataset.t) };
  const href = el.closest("a[href]")?.getAttribute("href") ?? "";
  if (/^(?:https?|mailto):/i.test(href)) return { kind: "link", href };
  const img = el.closest("img");
  if (img?.naturalWidth) return { kind: "figure", img };
  const tex = el.closest(".katex-display, .katex")?.querySelector('annotation[encoding="application/x-tex"]')?.textContent?.trim();
  if (tex) return { kind: "math", tex };
  const head = el.closest<HTMLElement>("h1, h2, h3, h4, h5, h6");
  return head ? { kind: "heading", el: head } : null;
}

/** A web page's address at some of its words: the browser scrolls there and marks them (a text fragment, in Safari and
 *  Chrome). A long passage is named by its first and last words. Any address with no such page stays as it is. */
export function passageUrl(url: string | undefined, words: string): string | undefined {
  if (!url || !/^https?:/i.test(url) || /\.pdf(?:[?#]|$)/i.test(url)) return url;
  // The browser matches within one line of text, and a formula reads otherwise on the page than here.
  const line = words.trim().split(/\n+/)[0]!.replace(/\s+/g, " ").trim(), all = line.split(" ");
  if (line.length < 4 || /[$\\\u2061-\u2064]/.test(line)) return url;
  const say = (w: string[]) => encodeURIComponent(w.join(" ")).replace(/-/g, "%2D");
  const text = all.length > 12 ? `${say(all.slice(0, 5))},${say(all.slice(-5))}` : say(all);
  return `${url}${url.includes("#") ? "" : "#"}:~:text=${text}`;
}

/** A video's address at a moment, for the sites whose links take one: YouTube and Vimeo. Any other stays as it is. */
export function momentUrl(url: string, t: number | null): string;
export function momentUrl(url: string | undefined, t: number | null): string | undefined;
export function momentUrl(url: string | undefined, t: number | null): string | undefined {
  if (!url || t === null || t < 1) return url;
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^(?:www|m)\./, "");
    if (host === "youtube.com" || host === "youtu.be") u.searchParams.set("t", `${Math.floor(t)}s`);
    else if (host === "vimeo.com") u.hash = `t=${Math.floor(t)}s`;
    else return url;
    return u.href;
  } catch {
    return url;
  }
}

/** The source in his library a link leads to, if he has it. */
export const sourceFor = <T extends { url?: string }>(items: readonly T[], href: string) => items.find((i) => i.url && sameLink(i.url, href));

/** A picture as PNG on the clipboard: every app takes one, few take WebP or SVG. */
export async function copyPicture(img: HTMLImageElement): Promise<void> {
  const png = async () => {
    // Read again rather than drawn from the page: a picture from the library's own address can't be read off a canvas.
    const src = /^(?:data|blob):/.test(img.currentSrc) ? img : await createImageBitmap(await (await fetch(img.currentSrc)).blob()).catch(() => img);
    const c = document.createElement("canvas");
    [c.width, c.height] = [img.naturalWidth, img.naturalHeight];
    c.getContext("2d")!.drawImage(src, 0, 0, c.width, c.height);
    return new Promise<Blob>((done, no) => c.toBlob((b) => (b ? done(b) : no(new Error("the picture can’t be read"))), "image/png"));
  };
  // Safari wants the item made inside the press, with the picture still on its way.
  await navigator.clipboard.write([new ClipboardItem({ "image/png": png() })]);
}

export function objectMenu(at: TextObject, o: {
  /** The source he has for the link. */
  have?: { id: string };
  open: (id: string) => void;
  add?: (url: string) => void;
  /** The address of this video at a time, where its site has one. */
  moment?: (t: number) => string | undefined;
  browse: (href: string) => void;
  copied: (copy: Promise<void>, said: string) => void;
  section?: (head: HTMLElement) => MenuAction[];
  /** Left out where the source has no note to take it (a Feed post), and for a picture still on the web. */
  note?: (img: HTMLImageElement) => void;
}): MenuAction[] {
  const text = (t: string, said: string) => () => o.copied(navigator.clipboard.writeText(t), said);
  if (at.kind === "moment") {
    const url = o.moment?.(at.t);
    return url ? [{ id: "link", label: "Copy link to this moment", run: text(url, "Link copied") }] : [];
  }
  if (at.kind === "heading") return o.section?.(at.el) ?? [];
  if (at.kind === "math") return [{ id: "copy", label: "Copy as TeX", run: text(at.tex, "Equation copied") }];
  if (at.kind === "figure") {
    const own = !/^https?:\/\/(?!(?:asset\.)?localhost\b)/.test(at.img.currentSrc);
    return [
      ...(own ? [{ id: "copy", label: "Copy picture", run: () => o.copied(copyPicture(at.img), "Picture copied") }] : []),
      ...(o.note && at.img.dataset.src ? [{ id: "picture-note", label: "Add to source note", run: () => o.note!(at.img) }] : []),
    ];
  }
  const web = /^https?:/i.test(at.href);
  return [
    ...(o.have ? [{ id: "open", label: "Open in Ore", run: () => o.open(o.have!.id) }] : web && o.add ? [{ id: "keep", label: "Add to Ore", run: () => o.add!(at.href) }] : []),
    { id: "site", label: web ? "Open in browser" : "Write an email", run: () => o.browse(at.href) },
    { id: "link", label: web ? "Copy link" : "Copy address", run: text(at.href.replace(/^mailto:([^?]*).*$/i, "$1"), web ? "Link copied" : "Address copied") },
  ];
}
