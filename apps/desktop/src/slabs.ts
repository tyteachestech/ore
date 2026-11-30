// A long text is laid out only near where he is (F930).
//
// WebKit lays out, styles and paints the whole text at each pass: a 6 MB book took 21 s to open on the iPhone, and
// its note seconds to slide over it. So the body's slices (`Body` in Reader.tsx) each sit in a slab, and a slab far
// from the view is parked: its blocks are out of the page (`display: none`, the only thing WebKit skips), and the slab
// holds their height. The text stays in the DOM whole, so the text index, his highlights' ranges and Find see all
// of it; only what measures the page has to know:
//   - a scan down the text (the block at the view's top, the heading he is in) reads `rectOf`, which answers for a
//     parked block with about where it would be;
//   - a jump (`reveal`) lays the passage's slab out first, then measures.
// A parked slab's height is its last measured one, or a guess from the slabs laid out so far. When a slab comes back
// at another height, a parked slab beyond it takes the difference, so nothing he has seen moves and the page keeps
// its length; with none to take it, the page scrolls by the difference instead.
// Reopen this if WebKit learns to skip `content-visibility: auto` text (measured 2026-11-29: it does not).

const AWAY = "away";
/** For the journeys (`ORE_E2E_SLABS`): slices of `slice` characters and a short reach, so every seeded source is a
 *  long text with most of it parked. */
const TEST = (globalThis as { __ORE_SLABS?: { slice: number; reach: number } }).__ORE_SLABS;
/** How long a slice of the text is, in characters of its Markdown (`chunks` in text.ts). */
export const SLICE = TEST?.slice ?? 12000;
/** How far past the view, in views, the text is laid out; a slab is parked again twice as far out. */
const REACH = TEST?.reach ?? 3;
/** A slab laid out for a jump stays for this long, while the jump scrolls to it. */
const HOLD_MS = 1500;

const sizes = new WeakMap<Element, number>();
const held = new WeakMap<Element, number>();

/** The slab holding `n`, if the text is in slabs. */
export const slabOf = (n: Node | null | undefined): HTMLElement | null => (n instanceof Element ? n : n?.parentElement)?.closest<HTMLElement>(".slab") ?? null;
const parked = (s: Element) => s.classList.contains(AWAY);
const slabsOf = (doc: Element) => [...doc.children].filter((c): c is HTMLElement => c.classList.contains("slab"));
const scrollerOf = (el: Element) => el.closest<HTMLElement>(".reader-scroll");
const heightOf = (s: HTMLElement) => parseFloat(s.style.height) || 0;

function park(s: HTMLElement, height: number) {
  s.style.height = `${Math.max(0, height)}px`;
  s.classList.add(AWAY);
}
function unpark(s: HTMLElement) {
  s.classList.remove(AWAY);
  s.style.height = "";
}

const guesses = new WeakMap<Element, number>();
/** Slabs whose height is still a guess, by text: none laid out yet to go by. */
const guessed = new WeakSet<Element>();
/** Pixels a character before any slab is laid out: lines of about half an em a letter, and a quarter more for the
 *  room between paragraphs. `measured` puts it right from the first slab laid out. */
function guess(doc: Element): number {
  let px = guesses.get(doc);
  if (px === undefined) {
    const style = getComputedStyle(doc);
    const size = parseFloat(style.fontSize) || 17;
    const line = parseFloat(style.lineHeight) || size * 1.6;
    guesses.set(doc, (px = (1.25 * line * size * 0.5) / Math.max(200, doc.clientWidth)));
  }
  return px;
}

/** A slab's shell just drawn (`Slab` draws it parked and empty): it holds a guessed height for its text, `size`
 *  characters long, until the text is drawn in it and it comes near the view. */
export function enter(s: HTMLElement, size: number) {
  sizes.set(s, size);
  const doc = s.parentElement;
  if (!doc || !scrollerOf(s)) return void ((s.dataset.full = ""), unpark(s)); // no pane to measure against: plain text
  guessed.add(s);
  s.style.height = `${guess(doc) * size}px`;
}

/** The slab's text is drawn in it: the next `tend` lays it out if it is near the view. */
export const fill = (s: HTMLElement) => void (s.dataset.full = "");
const full = (s: HTMLElement) => s.dataset.full !== undefined;

/** The shells near the view still waiting for their text, nearest first: the ones to draw next. */
export function wanted(doc: HTMLElement): HTMLElement[] {
  const scroll = scrollerOf(doc);
  if (!scroll) return [];
  const view = scroll.getBoundingClientRect();
  const reach = Math.max(view.height, TEST ? 0 : 400) * REACH;
  const out: { s: HTMLElement; far: number }[] = [];
  for (const s of slabsOf(doc)) {
    if (full(s)) continue;
    const r = s.getBoundingClientRect();
    if (r.bottom > view.top - reach && r.top < view.bottom + reach) out.push({ s, far: r.bottom < view.top ? view.top - r.bottom : Math.max(0, r.top - view.bottom) });
  }
  return out.sort((a, b) => a.far - b.far).map((o) => o.s);
}

/** The first slab laid out says how tall this text runs: every height still a guess is set from it. */
function measured(all: HTMLElement[], doc: Element) {
  let px = 0, n = 0;
  for (const s of all) if (!parked(s) && sizes.get(s)) (px += s.getBoundingClientRect().height), (n += sizes.get(s)!);
  if (!n || !px) return;
  guesses.set(doc, px / n);
  for (const s of all) if (parked(s) && guessed.has(s)) s.style.height = `${(px / n) * sizes.get(s)!}px`;
}

/** Takes `d` pixels off the first parked slab of `sinks` that has them; false when none does. */
function absorb(sinks: HTMLElement[], d: number): boolean {
  if (Math.abs(d) < 0.01) return true;
  const sink = sinks.find((s) => parked(s) && heightOf(s) - d >= 0);
  if (sink) sink.style.height = `${heightOf(sink) - d}px`;
  return !!sink;
}

/** Lays out the slabs near the view and parks the far ones, keeping what he sees where it is. `keep` is laid out
 *  wherever it is (a jump's passage). True when a slab changed. */
export function tend(doc: HTMLElement, keep?: HTMLElement): boolean {
  const scroll = scrollerOf(doc);
  const all = slabsOf(doc);
  if (!scroll || !all.length || doc.classList.contains("shelved")) return false;
  const view = scroll.getBoundingClientRect();
  const reach = Math.max(view.height, TEST ? 0 : 400) * REACH;
  const rects = all.map((s) => s.getBoundingClientRect());
  const now = performance.now();
  const show: number[] = [], hide: number[] = [];
  for (const [i, s] of all.entries()) {
    const r = rects[i]!;
    if (parked(s)) {
      if (full(s) && (s === keep || (r.bottom > view.top - reach && r.top < view.bottom + reach))) show.push(i);
    } else if ((r.bottom < view.top - 2 * reach || r.top > view.bottom + 2 * reach) && s !== keep && now - (held.get(s) ?? -Infinity) > HOLD_MS) hide.push(i);
  }
  if (!show.length && !hide.length) return false;
  // Where he is: the slab under the view's top (the first, above the text; the last, below it).
  let at = rects.findIndex((r) => r.bottom > view.top);
  if (at < 0) at = all.length - 1;
  const here = all[at]!;
  const flip = (i: number) => (guessed.delete(all[i]!), parked(all[i]!) ? unpark(all[i]!) : park(all[i]!, rects[i]!.height));
  const first = !all.some((s) => !parked(s));
  // Above him: what he reads must not move, so a parked slab above takes the difference, or the page scrolls by it.
  const above = [...show, ...hide].filter((i) => i < at);
  if (above.length) {
    above.forEach(flip);
    const d = here.getBoundingClientRect().top - rects[at]!.top;
    if (!absorb(all.slice(0, at).reverse(), d)) scroll.scrollTop += d;
  }
  // Under him and below: the page keeps its length, so nothing further down that he has been to moves either.
  const below = [...show, ...hide].filter((i) => i >= at);
  if (below.length) {
    const foot = () => all[all.length - 1]!.getBoundingClientRect().bottom;
    const was = foot();
    // He is in a parked slab (the scroll bar dragged, a place put back by its distance): as far through it as he was.
    const into = parked(here) && below.includes(at) ? (view.top - rects[at]!.top) / (rects[at]!.height || 1) : null;
    below.forEach(flip);
    if (into !== null) scroll.scrollTop += Math.max(0, Math.min(1, into)) * (here.getBoundingClientRect().height - rects[at]!.height);
    absorb(all.slice(at + 1).filter((s) => s !== keep), foot() - was);
  }
  if (first) {
    // The heights above him change with the guess: he stays on the slab he is on.
    const was = here.getBoundingClientRect().top;
    measured(all, doc);
    scroll.scrollTop += here.getBoundingClientRect().top - was;
  }
  doc.dispatchEvent(new Event("slabs"));
  return true;
}

/** Lays out the slab holding `n`, for a jump to it or an exact measure of it. False when it was parked: far from
 *  where he is, so the jump goes there at once (a glide would pass through text not laid out). */
export function reveal(n: Node | null | undefined): boolean {
  const s = slabOf(n);
  if (!s || !parked(s) || !s.parentElement) return true;
  held.set(s, performance.now());
  tend(s.parentElement, s);
  return false;
}

/** Where `target` is on the page. In a parked slab: about where it would be, by its block's place among the slab's. */
export function rectOf(target: Element | Range): DOMRect {
  const n = target instanceof Range ? target.startContainer : target;
  const s = slabOf(n);
  if (!s || s === target || !parked(s)) return target.getBoundingClientRect();
  let block = n instanceof Element ? n : n.parentElement!;
  while (block.parentElement !== s) block = block.parentElement!;
  const r = s.getBoundingClientRect();
  const count = s.children.length || 1;
  return new DOMRect(r.left, r.top + (r.height * Array.prototype.indexOf.call(s.children, block)) / count, r.width, r.height / count);
}

/** The block of the text that holds `n`: a child of its slab, or of `doc` where the text is not in one. */
export function blockOf(n: Node | null | undefined, doc: Element): Element | null {
  let el = n instanceof Element ? n : (n?.parentElement ?? null);
  while (el?.parentElement && el.parentElement !== doc && !el.parentElement.classList.contains("slab")) el = el.parentElement;
  return el?.parentElement ? el : null;
}
const edge = (el: Element | null | undefined, last: boolean): Element | null => (el?.classList.contains("slab") ? edge(last ? el.lastElementChild : el.firstElementChild, last) ?? step(el, last ? -1 : 1) : el ?? null);
const step = (el: Element, by: 1 | -1): Element | null => {
  const next = by > 0 ? el.nextElementSibling : el.previousElementSibling;
  if (next) return edge(next, by < 0);
  const up = el.parentElement;
  return up?.classList.contains("slab") ? step(up, by) : null;
};
/** The block after `el` in the text, and the one before it, across slabs. */
export const blockAfter = (el: Element) => step(el, 1);
export const blockBefore = (el: Element) => step(el, -1);

/** Keeps `doc`'s slabs tended as he scrolls and as the pane changes size. Returns the stop. */
export function tending(doc: HTMLElement): () => void {
  const scroll = scrollerOf(doc);
  if (!scroll) return () => {};
  let frame = 0;
  const run = () => ((frame = 0), void tend(doc));
  const soon = () => (frame ||= requestAnimationFrame(run));
  scroll.addEventListener("scroll", soon, { passive: true });
  const ro = new ResizeObserver(soon);
  ro.observe(scroll);
  return () => {
    scroll.removeEventListener("scroll", soon);
    ro.disconnect();
    cancelAnimationFrame(frame);
  };
}
