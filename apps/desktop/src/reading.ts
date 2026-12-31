import { useSyncExternalStore } from "react";
import { MATH, wordMap } from "../../../packages/core/src/text-map";
import { rectOf, reveal, slabOf } from "./slabs";
import { indexText, skeletonOffset } from "./text";
import { offered, onTheme, themeShown } from "./theme";
import { load, save } from "./util";

/** How the reading page looks (Apple Books, Readwise Reader): column width, text size and a light or
 *  dark page (D26). Per-viewer conveniences, so they live in localStorage. */
export const WIDTHS = [
  { id: "narrow", label: "Narrow" },
  { id: "medium", label: "Medium" },
  { id: "wide", label: "Wide" },
] as const;
export type Width = (typeof WIDTHS)[number]["id"];

const PHONE = import.meta.env?.VITE_PHONE === "1";
/** The reading page (D26): as the rest of Ore, or always light or dark (a light page in a dark app, as Books has it). */
export const PAGES = [
  { id: "auto", label: "As Ore" },
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
] as const;
export type Page = "auto" | "dark" | "light";

/** The face a source reads in (D151): Charter, the book serif, or Geist, the interface sans. */
export const FONTS = [
  { id: "charter", label: "Charter" },
  { id: "geist", label: "Geist" },
] as const;
export type Font = (typeof FONTS)[number]["id"];

/** Room between lines, as Books, Kindle and Readwise offer it: each a step from the reader's own line height
 *  (the Mac's 1.65, the phone's 1.5, D310). */
export const SPACINGS = [
  { id: "tight", label: "Tight" },
  { id: "normal", label: "Normal" },
  { id: "loose", label: "Loose" },
] as const;
export type Spacing = (typeof SPACINGS)[number]["id"];

/** Text sizes in px, Books-style steps: one at a time near the default, bigger jumps above it. */
export const SIZES = [14, 15, 16, 17, 18, 20, 22, 24, 26] as const;
/** 17 on the Mac; 20 on the phone, about 35 letters a line as Books sets it (D310). */
export const DEFAULT_SIZE = PHONE ? 20 : 17;

/** The next size up (`by` 1) or down (-1) from `size`, held at the ends. */
export function stepSize(size: number, by: 1 | -1): number {
  const at = (SIZES as readonly number[]).indexOf(size);
  const i = at < 0 ? SIZES.indexOf(DEFAULT_SIZE) : at + by;
  return SIZES[Math.max(0, Math.min(SIZES.length - 1, i))]!;
}

type State = { width: Width; size: number; page: Page; font: Font; spacing: Spacing };
const root = document.documentElement;
const pick = <T extends string>(key: string, ids: readonly { id: T }[], fallback: T): T => {
  const v = load(key);
  return ids.some((x) => x.id === v) ? (v as T) : fallback;
};
const storedSize = Number(load("ore.size"));
let state: State = {
  width: pick("ore.width", WIDTHS, "medium"),
  size: (SIZES as readonly number[]).includes(storedSize) ? storedSize : DEFAULT_SIZE,
  page: pick("ore.page", PAGES, "auto"),
  font: pick("ore.font", FONTS, "charter"),
  spacing: pick("ore.spacing", SPACINGS, "normal"),
};
// The Mac's page was dark unless he made it light, and saved so with any other change: not a pick of dark over light.
if (!PHONE && !offered && state.page === "dark") save("ore.page", (state.page = "auto"));
const listeners = new Set<() => void>();
const places = new Set<() => () => void>();

/** The page as drawn: Auto resolved to Dark or Light. */
export const pageShown = (): "dark" | "light" => (state.page === "auto" ? themeShown() : state.page);

function paint() {
  root.dataset.width = state.width;
  root.dataset.page = pageShown();
  root.dataset.font = state.font;
  root.dataset.spacing = state.spacing;
  root.style.setProperty("--read-size", `${state.size}px`);
}
paint();

/** Applies a change; the open reader keeps the same passage in view across the reflow. */
function set(next: Partial<State>) {
  const restore = [...places].map((capture) => capture());
  state = { ...state, ...next };
  paint();
  restore.forEach((r) => r());
  save("ore.width", state.width);
  save("ore.size", String(state.size));
  save("ore.page", state.page);
  save("ore.font", state.font);
  save("ore.spacing", state.spacing);
  listeners.forEach((l) => l());
}

export const setWidth = (width: Width) => set({ width });
export const setSize = (size: number) => set({ size });
export const setPage = (page: Page) => set({ page });
export const setFont = (font: Font) => set({ font });
onTheme(() => set({}));
export const setSpacing = (spacing: Spacing) => set({ spacing });
export const bigger = () => set({ size: stepSize(state.size, 1) });
export const smaller = () => set({ size: stepSize(state.size, -1) });

/** `capture` runs just before a change and returns what puts the reader back after it. */
export function keepPlace(capture: () => () => void): () => void {
  places.add(capture);
  return () => {
    places.delete(capture);
  };
}

const BLOCKS = "p, li, h1, h2, h3, h4, h5, h6, pre, blockquote, tr, img";
const CARD = ".video-card";
/** The text's blocks, down the page. A lesson's video card (D92) is one: its transcript scrolls in a box of its own,
 *  so its lines are where they are whatever the page does. */
const blocksIn = (doc: Element): NodeListOf<HTMLElement> =>
  doc.querySelectorAll(doc.firstElementChild?.matches(CARD) ? `${CARD}, :is(${BLOCKS}):not(${CARD} *)` : BLOCKS);

/** Where a block starts on the page. One folded away (a chapter's notes, a book's last pages) is in the text with
 *  no place of its own, and measures as the page's top: it counts as at the foot of the row that opens it, so the
 *  blocks still run down the page in order. */
function topOf(el: HTMLElement): number {
  const fold = foldOf(el);
  if (!fold) {
    const top = rectOf(el).top;
    // A tall table scrolls in a box of its own: what is past the box's foot counts as at that foot, over the text after it.
    const box = el.parentElement?.closest("table");
    return box ? Math.min(top, rectOf(box).bottom) : top;
  }
  const row = fold.previousElementSibling;
  return row ? rectOf(row).bottom : fold.parentElement ? rectOf(fold.parentElement).top : 0;
}

/** The folded box `el` is in: the outermost, when one sits in another (a note in a book's shut last pages), since
 *  only that one's row has a place on the page. */
function foldOf(el: Element): Element | null {
  let fold = el.closest("[hidden]");
  for (let up = fold; up; up = up.parentElement?.closest("[hidden]") ?? null) fold = up;
  return fold;
}

/** The block at the top of `scroll`'s view inside `doc`: which one, counting down the text, and how far into it
 *  the view's top is (0 its top, 1 its foot). */
function topBlock(scroll: HTMLElement, doc: HTMLElement): { el: HTMLElement; index: number; at: number } | null {
  // The text is out of the page while he writes in the iPhone's note (Reader.tsx `shelved`): every block measures as
  // empty at the top, so there is no place to read; the one taken before it went stays.
  if (doc.classList.contains("shelved")) return null;
  const top = scroll.getBoundingClientRect().top;
  const blocks = blocksIn(doc);
  // Blocks run down the page in document order: the last one starting at or above the view's top.
  let lo = 0;
  let hi = blocks.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (topOf(blocks[mid]!) <= top) (found = mid), (lo = mid + 1);
    else hi = mid - 1;
  }
  // Under a shut row he is reading the text before it.
  while (found >= 0 && blocks[found]!.closest("[hidden]")) found--;
  // Between the table and the text after it: the last of it that shows.
  while (blocks[found]?.parentElement?.closest("table") && rectOf(blocks[found]!).top > topOf(blocks[found]!)) found--;
  // A picture among a paragraph's words (a formula, in a book) is no place of its own: the paragraph is.
  while (blocks[found]?.tagName === "IMG" && blocks[found]!.parentElement?.closest(BLOCKS)?.textContent.trim()) found--;
  const el = blocks[found];
  // Above every block that shows (a book's folded front matter): no place to keep.
  if (!el) return null;
  const r = rectOf(el);
  return { el, index: found, at: r.height ? (top - r.top) / r.height : 0 };
}

/** Scrolls so the view's top is `at` of the way into `el`. */
function toBlock(scroll: HTMLElement, el: HTMLElement, at: number): boolean {
  // Folded away since (the notes he was reading are shut again when the source opens): the row that opens them.
  const fold = foldOf(el);
  const to = fold ? (fold.previousElementSibling ?? fold.parentElement) : el;
  if (!to) return false;
  reveal(to);
  const n = to.getBoundingClientRect();
  scroll.scrollTop += n.top + (fold ? 0 : at * n.height) - scroll.getBoundingClientRect().top;
  return true;
}

/** Finds the block at the top of `scroll`'s view inside `doc` and returns a function that scrolls it
 *  back to the same spot, as Books keeps your paragraph when the text size changes. */
export function placeOf(scroll: HTMLElement, doc: HTMLElement): () => void {
  return placeHeld(scroll, doc).back;
}

/** The same as `back`, and how far down the page that spot is now, `top` (the distance he was at, while it has no
 *  block: the source's title), which moves nothing to read; `put` goes to that distance. */
export function placeHeld(scroll: HTMLElement, doc: HTMLElement): { back: () => void; put: () => void; top: () => number } {
  const was = scroll.scrollTop;
  const b = topBlock(scroll, doc);
  const top = () => {
    if (!b || b.el.closest("[hidden]")) return was;
    const n = rectOf(b.el);
    return scroll.scrollTop + n.top + b.at * n.height - scroll.getBoundingClientRect().top;
  };
  return { back: () => void (b && toBlock(scroll, b.el, b.at)), put: () => void (b && reveal(b.el), (scroll.scrollTop = top())), top };
}

/** How many letters of the text from his place on are saved with it. */
const WORDS = 80;

/** His place in a source, to save: the block at the top of the view and how far into it. A passage, never a
 *  distance down the page: pictures above it change that distance as they load (F444). In a long text the block is
 *  counted within its slab, "s<slab>.<index>:<at>", so the page can go there before the slabs above it are drawn
 *  (slabs.ts); elsewhere, down the whole text, "<index>:<at>". The text's letters from that block on follow it: the
 *  count is of the text as it was, and a reimport writes another. */
export function placeAt(scroll: HTMLElement, doc: HTMLElement): string | null {
  const b = topBlock(scroll, doc);
  if (!b) return null;
  const slab = slabOf(b.el);
  const at = +b.at.toFixed(3);
  return `${slab?.dataset.slab ? `s${slab.dataset.slab}.${[...slab.querySelectorAll(BLOCKS)].indexOf(b.el)}` : b.index}:${at}${tailFrom(doc, b.el)}`;
}

/** A block with no words of its own: a picture "!", a formula "^", or neither "~". Null when it has some. */
function wordless(el: HTMLElement): string | null {
  const picture = el.tagName === "IMG";
  const own = ((picture && el.parentElement?.closest(BLOCKS)) || el).cloneNode(true) as HTMLElement;
  const formulas = own.querySelectorAll(".katex, .katex-error");
  formulas.forEach((f) => f.remove());
  return own.textContent.trim() ? null : picture ? "!" : formulas.length ? "^" : "~";
}

/** What a place says of the text from `el` on: its first letters (to the end of its slab or fold), formulas left out, as
 *  a reimport may write those anew. A picture or a formula has none of its own: "!2" is the second picture before them. */
function tailFrom(doc: HTMLElement, el: HTMLElement): string {
  const index = indexText(slabOf(el) ?? el.closest<HTMLElement>("section") ?? doc);
  let from = skeletonOffset(index, el, 0);
  const words = index.chars.slice(from).replaceAll(MATH, "").slice(0, WORDS);
  if (!words) return "";
  while (index.chars[from] === MATH) from++;
  const blocks = [...blocksIn(doc)];
  const said = index.nodes[index.node[from]!]!.parentElement!.closest<HTMLElement>(BLOCKS);
  const kind = wordless(el);
  const before = said && kind ? blocks.slice(blocks.indexOf(el), blocks.indexOf(said)).filter((b) => wordless(b) === kind).length : 0;
  return `${before ? `${kind}${before}` : ""} ${words}`;
}

/** The block of the text that starts with `words`. */
function blockSaying(doc: HTMLElement, words: string): HTMLElement | null {
  const { chars, nodes, node } = indexText(doc);
  const at = chars.replaceAll(MATH, "").indexOf(words);
  if (at < 0) return null;
  let i = 0;
  for (let n = -1; i < chars.length; i++) if (chars[i] !== MATH && ++n === at) break;
  return nodes[node[i]!]!.parentElement!.closest<HTMLElement>(BLOCKS);
}

const PLACE = /^(?:s(\d+)\.)?(\d+):(\d+(?:\.\d+)?)(?:(?:([!^~])(\d+))? (.+))?$/;
/** The slab a saved place is in, when it says. */
export const slabOfPlace = (place: string | null | undefined): number | null => {
  const m = place?.match(PLACE);
  return m?.[1] ? +m[1] : null;
};

/** `place` with the slab its words are in now: the text may have been read again since it was saved (a reimport),
 *  with longer or shorter slices (`slices`, each slab's Markdown). Of several alike, the nearest to where it was. */
export function placeIn(place: string | undefined, slices: string[]): string | undefined {
  const [, slab, , , , , words] = place?.match(PLACE) ?? [];
  if (!slab || !words) return place;
  const says = (md: string | undefined) => !!md && wordMap(md).words.includes(words);
  if (says(slices[+slab])) return place;
  const found = slices.map((_, i) => i).sort((a, b) => Math.abs(a - +slab) - Math.abs(b - +slab)).find((i) => says(slices[i]));
  return found === undefined ? place : place!.replace(/^s\d+/, `s${found}`);
}

/** Scrolls to a place `placeAt` saved; false when the text has no such block (nothing saved, a shorter text now, its
 *  words gone, or its slab not drawn yet). */
export function toPlace(scroll: HTMLElement, doc: HTMLElement, place: string): boolean {
  const [, slab, index, at, kind, before, words] = place.match(PLACE) ?? [];
  const box = slab ? doc.querySelector<HTMLElement>(`:scope > [data-slab="${slab}"]`) : doc;
  if (!index) return false;
  const counted = box && blocksIn(box)[+index];
  if (counted && (!words || place.endsWith(`:${at}${tailFrom(doc, counted)}`))) return toBlock(scroll, counted, +at!);
  // Words that stand more than once are first the ones in his own slab.
  const says = (some: string) => (box && blockSaying(box, some)) || blockSaying(doc, some);
  // All of them, else the first: a reimport may mend a word or a note's mark among them.
  const moved = words && (says(words) || says(words.slice(0, 30)));
  if (!moved) return false;
  if (!kind) return toBlock(scroll, moved, +at!);
  // Back from the words over what has none, to the picture or formula it was; with none left, the words.
  const blocks = [...blocksIn(slabOf(moved) ?? doc)];
  const above = blocks.slice(0, blocks.indexOf(moved)).filter((b) => !b.contains(moved)).reverse();
  const end = above.findIndex((b) => !wordless(b));
  const own = above.slice(0, end < 0 ? undefined : end).filter((b) => wordless(b) === kind).slice(0, +before!).at(-1);
  return own ? toBlock(scroll, own, +at!) : toBlock(scroll, moved, 0);
}

/** The reading looks now, outside React. */
export const readingNow = (): State => state;

export function useReading(): State {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    readingNow,
  );
}
