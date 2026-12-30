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
/** The one look a text has coming when a held slab's time is up. */
const again = new WeakMap<Element, ReturnType<typeof setTimeout>>();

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

const asked = new Set<HTMLElement>();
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
  if (sizes.has(s)) return; // React's strict mode runs a mount's effects twice, the second time on a slab that may be laid out
  sizes.set(s, size);
  const doc = s.parentElement;
  if (!doc || !scrollerOf(s)) return void ((s.dataset.full = ""), unpark(s)); // no pane to measure against: plain text
  guessed.add(s);
  s.style.height = `${guess(doc) * size}px`;
}

/** The slab's text is drawn in it: the next `tend` lays it out if it is near the view. One asked for (`ask`) says
 *  so with the text's "slabs" event, as a slab laid out does: the jump that asked can go there. */
export function fill(s: HTMLElement) {
  s.dataset.full = "";
  if (asked.delete(s)) s.parentElement?.dispatchEvent(new Event("slabs"));
}
const full = (s: HTMLElement) => s.dataset.full !== undefined;

/** For the journeys: while `__ORE_HOLD_DRAW` is set, only the slabs near the view and the ones asked for are drawn,
 *  so a journey can stand in a long book that is not whole yet. */
export const holding = () => !!(globalThis as { __ORE_HOLD_DRAW?: boolean }).__ORE_HOLD_DRAW;

/** Asked for ahead of its turn (a jump into text not drawn yet): `wanted` names it first. */
export function ask(s: HTMLElement) {
  if (!full(s)) asked.add(s);
}

/** The slab whose slice of the text holds offset `at` of it (`data-from`, `data-to`: Body's count), drawn or not. */
export function slabAt(all: HTMLElement[], at: number): HTMLElement | null {
  let lo = 0, hi = all.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const s = all[mid]!;
    if (at < Number(s.dataset.from)) hi = mid - 1;
    else if (at >= Number(s.dataset.to)) lo = mid + 1;
    else return s;
  }
  return null;
}
/** The text's slabs, in order. */
export const slabsIn = (doc: Element) => slabsOf(doc);
/** Whether the slab is out of the page for now. */
export const isParked = (s: Element) => parked(s);
/** Whether the slab's text is drawn in it. */
export const drawn = (s: HTMLElement) => full(s);

/** The first of `all` that ends below `y` (slabs run down the page in order), or their count. */
export function firstBelow(all: HTMLElement[], y: number): number {
  let lo = 0, hi = all.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (all[mid]!.getBoundingClientRect().bottom > y) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

/** The shells near the view still waiting for their text, nearest first: the ones to draw next. */
export function wanted(doc: HTMLElement): HTMLElement[] {
  const scroll = scrollerOf(doc);
  if (!scroll) return [];
  const view = scroll.getBoundingClientRect();
  const reach = Math.max(view.height, TEST ? 0 : 400) * REACH;
  const all = slabsOf(doc);
  const first: HTMLElement[] = [];
  for (const s of asked) (full(s) || !s.isConnected ? asked.delete(s) : s.parentElement === doc && first.push(s));
  const out: { s: HTMLElement; far: number }[] = [];
  for (let i = firstBelow(all, view.top - reach); i < all.length; i++) {
    const s = all[i]!;
    const r = s.getBoundingClientRect();
    if (r.top >= view.bottom + reach) break;
    if (!full(s) && !asked.has(s)) out.push({ s, far: r.bottom < view.top ? view.top - r.bottom : Math.max(0, r.top - view.bottom) });
  }
  return [...first, ...out.sort((a, b) => a.far - b.far).map((o) => o.s)];
}

/** The first slab laid out says how tall this text runs: every height still a guess is set from it. */
function measured(all: HTMLElement[], doc: Element) {
  let px = 0, n = 0;
  for (const s of all) if (!parked(s) && sizes.get(s)) (px += s.getBoundingClientRect().height), (n += sizes.get(s)!);
  if (!n || !px) return;
  guesses.set(doc, px / n);
  for (const s of all) if (parked(s) && guessed.has(s)) s.style.height = `${(px / n) * sizes.get(s)!}px`;
}

/** Takes `d` pixels off the parked slabs of `sinks`, nearest first (a negative `d` goes to the first). Each keeps
 *  half the height its text is guessed to need: given all of it, a run of empty slabs would sit inside the reach
 *  together and be laid out in one pass, the stall slabs are here to end. What none can take, the page takes. */
function absorb(sinks: HTMLElement[], d: number) {
  for (const s of sinks) {
    if (Math.abs(d) < 0.01) return;
    if (!parked(s)) continue;
    const floor = s.parentElement ? (guess(s.parentElement) * (sizes.get(s) ?? 0)) / 2 : 0;
    const took = Math.min(d, Math.max(0, heightOf(s) - floor));
    s.style.height = `${heightOf(s) - took}px`;
    d -= took;
  }
}

/** Lays out the slabs near the view and parks the far ones, keeping what he sees where it is. `keep` is laid out
 *  wherever it is (a jump's passage). True when a slab changed. */
export function tend(doc: HTMLElement, keep?: HTMLElement): boolean {
  const scroll = scrollerOf(doc);
  const all = slabsOf(doc);
  if (!scroll || !all.length || doc.classList.contains("shelved")) return false;
  const view = scroll.getBoundingClientRect();
  const from = scroll.scrollTop;
  const reach = Math.max(view.height, TEST ? 0 : 400) * REACH;
  const now = performance.now();
  // Only the slabs that can change are measured: the ones laid out, and the ones within reach of the view.
  const rects = new Map<number, DOMRect>();
  const see = (i: number) => rects.get(i) ?? rects.set(i, all[i]!.getBoundingClientRect()).get(i)!;
  const at = Math.min(firstBelow(all, view.top), all.length - 1);
  const show: number[] = [], hide: number[] = [];
  let first = true;
  for (const [i, s] of all.entries()) {
    if (parked(s)) continue;
    first = false;
    const r = see(i);
    if ((r.bottom >= view.top - 2 * reach && r.top <= view.bottom + 2 * reach) || s === keep) continue;
    // Laid out for a jump that is still on its way there: looked at again once that time is up.
    if (now - (held.get(s) ?? -Infinity) > HOLD_MS) hide.push(i);
    else if (!again.has(doc)) again.set(doc, setTimeout(() => (again.delete(doc), doc.isConnected && tend(doc)), HOLD_MS));
  }
  for (let i = firstBelow(all, view.top - reach); i < all.length && see(i).top < view.bottom + reach; i++) if (parked(all[i]!) && full(all[i]!)) show.push(i);
  const kept = keep ? all.indexOf(keep) : -1;
  if (kept >= 0 && parked(keep!) && full(keep!) && !show.includes(kept)) show.push(kept);
  if (!show.length && !hide.length) return false;
  // Where he is: the slab under the view's top (the last, below the text).
  const here = all[at]!;
  const hereWas = see(at);
  for (const i of [...show, ...hide]) see(i);
  // One at a time, each made up for beside itself, so a slab parked and laid out again puts everything back
  // where it was. A parked slab takes what its going changed (the room between it and the next) into its own
  // height; one laid out at another height hands the difference to the parked slabs beyond it.
  const foot = () => all[all.length - 1]!.getBoundingClientRect().bottom + scroll.scrollTop;
  for (const i of [...show, ...hide].sort((a, b) => a - b)) {
    const s = all[i]!;
    guessed.delete(s);
    // Above him, what he reads must not move; under him and below, the page keeps its length.
    const up = i < at;
    const mark = () => (up ? here.getBoundingClientRect().top : foot());
    const was = mark();
    if (!parked(s)) {
      park(s, see(i).height);
      s.style.height = `${Math.max(0, heightOf(s) - (mark() - was))}px`;
    } else {
      unpark(s);
      absorb(up ? all.slice(0, i).reverse() : all.slice(i + 1).filter((o) => o !== keep), mark() - was);
      // He is in it (the scroll bar dragged, a place put back by its distance): as far through it as he was.
      if (i === at) scroll.scrollTop += Math.max(0, Math.min(1, (view.top - hereWas.top) / (hereWas.height || 1))) * (s.getBoundingClientRect().height - hereWas.height);
    }
    // What no parked slab could take: the page scrolls by it.
    if (up) scroll.scrollTop += mark() - was;
  }
  if (first) {
    // The heights above him change with the guess: he stays on the slab he is on.
    const was = here.getBoundingClientRect().top;
    measured(all, doc);
    scroll.scrollTop += here.getBoundingClientRect().top - was;
  }
  // With how far this scrolled the page, to tell from a scroll of his.
  doc.dispatchEvent(new CustomEvent("slabs", { detail: scroll.scrollTop - from }));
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
  // Between two slabs a PDF's page mark can stand (`data-page`, Reader.tsx): no block, and never laid out.
  if (next) return next.hasAttribute("data-page") ? step(next, by) : edge(next, by < 0);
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
  // A copy takes only text that is laid out: the parked slabs his selection crosses are laid out for it, and
  // parked again once it is taken, the slab he is on held where it is both times.
  const copy = () => {
    const sel = getSelection();
    const range = sel && !sel.isCollapsed ? sel.getRangeAt(0) : null;
    const away = range ? slabsOf(doc).filter((s) => parked(s) && full(s) && range.intersectsNode(s)) : [];
    if (!away.length) return;
    const all = slabsOf(doc);
    const here = all[Math.min(firstBelow(all, scroll.getBoundingClientRect().top), all.length - 1)]!;
    const steady = (change: () => void) => {
      const was = here.getBoundingClientRect().top;
      change();
      scroll.scrollTop += here.getBoundingClientRect().top - was;
    };
    steady(() => away.forEach(unpark));
    setTimeout(() => steady(() => away.forEach((s) => s !== here && park(s, s.getBoundingClientRect().height))));
  };
  document.addEventListener("copy", copy, true);
  return () => {
    document.removeEventListener("copy", copy, true);
    clearTimeout(again.get(doc));
    again.delete(doc);
    scroll.removeEventListener("scroll", soon);
    ro.disconnect();
    cancelAnimationFrame(frame);
  };
}
