import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type RefObject } from "react";
import { ask, drawn, rectOf, reveal } from "./slabs";
import { sourceHeadings } from "./source-headings";
import { Arrow, ARROW_H, playHop, still } from "./SideCursor";
import { PHONE } from "./ore";
import { Trap } from "./Trap";
import { letDown, sheetLayer, useSwipeDown } from "./phone/sheet";

/** Most lines the collapsed outline shows; deeper levels drop out until it fits. */
const MAX_LINES = 40;
/** A heading counts as current once its top passes this far below the top of the pane. */
const READ_LINE = 96;

/** `ghost`: a heading in a slab of a long text not drawn yet (slabs.ts), read from the slab's Markdown: `el` is
 *  the slab, and this its count among the slab's headings. */
type Heading = { el: HTMLElement; level: number; title: string; ghost?: number };

const HEADS = "h1, h2, h3";
/** A heading's words as they show: a formula is on the page twice more, as the MathML and TeX for VoiceOver. */
function titleOf(el: HTMLElement) {
  if (!el.querySelector(".katex-mathml")) return el.textContent?.trim() ?? "";
  const copy = el.cloneNode(true) as HTMLElement;
  for (const hidden of copy.querySelectorAll(".katex-mathml")) hidden.remove();
  return copy.textContent!.trim();
}
const fromDom = (root: HTMLElement): Heading[] => [...root.querySelectorAll<HTMLElement>(HEADS)].map((el) => ({ el, level: Number(el.tagName[1]), title: titleOf(el) }));
const slabHeads = new WeakMap<HTMLElement, { key: string; heads: Heading[] }>();
/** The heading of a drawn slab that a ghost stood for: the one at its count when the words agree, else the first with its words. */
const realHead = (slab: HTMLElement, h: Heading): HTMLElement => {
  const heads = [...slab.querySelectorAll<HTMLElement>(HEADS)];
  const same = (x?: HTMLElement) => x?.textContent?.trim() === h.title;
  return (same(heads[h.ghost!]) ? heads[h.ghost!] : heads.find(same)) ?? heads[h.ghost!] ?? slab;
};
/** The one landing still held on its heading, per pane: the next jump or a move of his own ends it. */
const landings = new WeakMap<HTMLElement, () => void>();
/** One slab's headings: from the page once it is drawn, before that from its slice of `text`. */
function headsOf(slab: HTMLElement, text: string): Heading[] {
  const had = slabHeads.get(slab);
  const now = drawn(slab);
  const key = `${now}:${slab.dataset.from}:${slab.dataset.to}:${text.length}`;
  if (had && had.key === key) return had.heads;
  let heads: Heading[];
  if (now) heads = fromDom(slab);
  else {
    heads = sourceHeadings(text.slice(Number(slab.dataset.from), Number(slab.dataset.to)))
      .filter(({ level }) => level <= 3)
      .map(({ level, title }, ghost) => ({ el: slab, level, title, ghost }));
  }
  slabHeads.set(slab, { key, heads });
  return heads;
}

/** The headings the outline shows: shallow levels only when a book has too many, but its chapters stay, and a level
 *  whose loss would leave next to nothing does too. */
export function outlined<T extends { level: number; title: string }>(all: T[]): T[] {
  let levels = [...new Set(all.map((h) => h.level))].sort();
  let shown = all.filter((h) => h.title);
  while (shown.length > MAX_LINES && levels.length > 1) {
    levels = levels.slice(0, -1);
    const fewer = shown.filter((h) => levels.includes(h.level) || /^(?:chapter|appendix)\b/i.test(h.title));
    if (fewer.length < 5) break;
    shown = fewer;
  }
  return shown;
}

/** H1 to H3 of the rendered source, as many as it shows. With `text` (the
 *  Markdown the page is drawn from), a long text still being drawn: every slab's headings, drawn or not. */
function outlineHeadings(doc: HTMLElement, text?: string): Heading[] {
  // A book's front matter is not part of its outline: "Contents" and "Praise for" are no sections of the text.
  return outlined(text === undefined ? fromDom(doc).filter((h) => !h.el.closest(".front-body")) : [...doc.children].flatMap((c) => (c.classList.contains("slab") ? headsOf(c as HTMLElement, text) : [])));
}

/** The section he is in, for the pill. Above the first heading it is the source's own first line when
 *  that is its top heading, else nothing: never a top heading from further down (F66). */
export const sectionName = (headings: { level: number; title: string }[], current: number) => headings[current]?.title ?? (headings[0]?.level === 1 ? headings[0].title : "");

// The section on his screen in the source he has open ("" above the first heading, or with no source's text
// on screen): the tutor is told it with his message, so "this part" means that part (D294).
let at = "";
// Measured again when asked: the page can move with no scroll (a picture loads, a block opens), and the section
// from his last scroll would then be one he has left (F2228).
let measure: (() => void) | null = null;
export const readingAt = () => (measure?.(), at);
// How far down that source he is, 0 to 1: it tells two sections of one name apart ("Summary" in every chapter).
let near = 0;
export const readingNear = () => near;

/** `early`: a long text still being drawn (`ready` not yet): the page so far, its Markdown, and a count that
 *  goes up as more is drawn, so the outline is whole from the start. `was`: how far down he left it, 0 to 1, for the
 *  seconds before any of it is there to measure (month rehearsal: a half-read book said "0% read"). */
type Place = { was?: number; scroll: RefObject<HTMLDivElement | null>; doc: HTMLElement | null; ready: boolean; onJump?: () => void; early?: { doc: HTMLElement | null; text: string; tick: number } };

/** How far down the source he is and which heading he is in, kept up as he scrolls. */
function useReadingPlace({ scroll, doc, ready, early, was = 0 }: Place) {
  const [progress, setProgress] = useState(was);
  const [current, setCurrent] = useState(-1);
  const live = ready || !!early?.tick;
  const headings = useMemo(() => (ready && doc ? outlineHeadings(doc) : !ready && early?.tick && early.doc ? outlineHeadings(early.doc, early.text) : []), [ready, doc, early?.tick]);
  useEffect(() => {
    const el = scroll.current;
    if (!el || !live) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const max = el.scrollHeight - el.clientHeight;
      near = max > 0 ? Math.max(0, Math.min(1, el.scrollTop / max)) : 1; // The rubber band takes scrollTop past both ends on the iPhone.
      setProgress(near);
      const edge = el.getBoundingClientRect().top + READ_LINE;
      let now = -1;
      for (const [i, h] of headings.entries()) {
        if (rectOf(h.el).top > edge) break;
        now = i;
      }
      setCurrent(now);
      at = sectionName(headings, now);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    measure = update;
    el.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      at = "";
      if (measure === update) measure = null;
      cancelAnimationFrame(frame);
      el.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [scroll, live, headings]);
  return { progress, current, headings };
}

/** Scrolls the pane so `h` sits just under its top; `onJump` first, so ⌘[ can come back. */
function jumpTo(scroll: RefObject<HTMLDivElement | null>, h: Heading, onJump?: () => void) {
  const el = scroll.current;
  if (!el) return;
  onJump?.();
  // Below whatever floats over the scroller's top (the phone's Back bar, its scroll-padding-top).
  const covered = parseFloat(getComputedStyle(el).scrollPaddingTop) || 0;
  const slab = h.el;
  const doc = slab.closest<HTMLElement>(".doc");
  const under = (top: number) => top - el.getBoundingClientRect().top - covered - 24;
  let target = h.ghost === undefined ? h.el : drawn(slab) ? realHead(slab, h) : null;
  landings.get(el)?.();
  if (target) reveal(target), (el.scrollTop += under(target.getBoundingClientRect().top));
  else {
    // Its slab is not drawn yet: to where the slab is, drawn next, and onto the heading itself once it is there.
    ask(slab);
    el.scrollTop += under(rectOf(slab).top);
  }
  // Held there for a moment: a picture above it has no height until it loads, and pushed the heading screens down the
  // page (F2198's kind). His own next move ends it, wherever it is: a press on the way back too.
  if (doc) {
    let [at, tall] = [el.scrollTop, el.scrollHeight];
    const land = () => {
      if (!target && drawn(slab) && !slab.classList.contains("away")) target = realHead(slab, h);
      const off = target?.isConnected && target.getClientRects().length ? under(target.getBoundingClientRect().top) : 0;
      if (Math.abs(off) > 1) el.scrollTop += off;
      [at, tall] = [el.scrollTop, el.scrollHeight];
    };
    // The page's own hold (Reader.tsx) may answer the same change after this one, by the block above the heading.
    let frame = 0;
    const grew = () => (land(), cancelAnimationFrame(frame), (frame = requestAnimationFrame(() => ((frame = 0), land()))));
    // Moved with no change of the page's height: VoiceOver's own scroll, which sends none of `own`.
    const moved = () => void (!frame && el.scrollHeight === tall && Math.abs(el.scrollTop - at) > 1 && stop());
    const ro = new ResizeObserver(grew);
    const own = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
    const stop = () => {
      ro.disconnect();
      cancelAnimationFrame(frame);
      doc.removeEventListener("slabs", land);
      el.removeEventListener("scroll", moved);
      for (const e of own) window.removeEventListener(e, stop, true);
      clearTimeout(timer);
      landings.delete(el);
    };
    const timer = window.setTimeout(stop, 5000);
    ro.observe(doc);
    doc.addEventListener("slabs", land);
    el.addEventListener("scroll", moved, { passive: true });
    for (const e of own) window.addEventListener(e, stop, { capture: true, passive: true });
    landings.set(el, stop);
  }
  el.focus({ preventScroll: true });
}

/** Position bar and floating outline (D45): how far down the source he is, and a Notion-style
 *  table of contents at the right edge. No percent, no time left (D27). */
/** How long the pointer rests on the outline before it opens. */
const HOVER_OPEN_MS = 300;

/** `onJump`: called before a jump, so ⌘[ can come back to where he was. */
export function Position(place: Place) {
  const { scroll, onJump } = place;
  const { progress, current, headings } = useReadingPlace(place);
  const top = Math.min(...headings.map((h) => h.level));

  /** A long outline opens scrolled to where he is, as Notion's does: on hover, or on Tab. A press in the open list takes
   *  focus too, and scrolled then the list left his pointer. Not scrollIntoView: that would move the reader too. */
  const panel = useRef<HTMLDivElement>(null);
  const reveal = () =>
    requestAnimationFrame(() => {
      const p = panel.current;
      const on = p?.querySelector<HTMLElement>("button.on");
      if (p && on && (on.offsetTop < p.scrollTop || on.offsetTop + on.offsetHeight > p.scrollTop + p.clientHeight)) p.scrollTop = on.offsetTop - (p.clientHeight - on.offsetHeight) / 2;
    });

  // The sidebar's 8-bit arrow marks the current heading and hops when it changes (D113).
  const lines = useRef<HTMLDivElement>(null);
  const arrow = useRef<SVGSVGElement>(null);
  const arrowY = useRef<number | null>(null);
  const hop = useRef(0);
  useLayoutEffect(() => {
    const a = arrow.current;
    const line = lines.current?.children[current] as HTMLElement | undefined;
    if (!a) return;
    a.style.visibility = line ? "" : "hidden";
    if (!line) return void (arrowY.current = null);
    const y = Math.round(line.offsetTop + line.offsetHeight / 2 - ARROW_H / 2);
    const place = (v: number) => (a.style.transform = `translateY(${v}px)`);
    if (arrowY.current === null || still()) {
      clearTimeout(hop.current);
      place(y);
    } else if (arrowY.current !== y) playHop(place, arrowY.current, y, hop);
    arrowY.current = y;
  }, [current, headings]);

  // Hover opens it after a short wait, so a mouse passing to the scrollbar doesn't flash it (Home's skill card waits the same);
  // Tab opens it at once (:focus-within).
  const [hovered, setHovered] = useState(false);
  const intent = useRef(0);
  useEffect(() => () => clearTimeout(intent.current), []);
  const enter = () => {
    clearTimeout(intent.current);
    intent.current = window.setTimeout(() => (setHovered(true), reveal()), HOVER_OPEN_MS);
  };
  const leave = () => (clearTimeout(intent.current), setHovered(false));
  // A pick puts it away: it lies over the text he jumped to, so his next press would land on it.
  const jump = (h: Heading) => (leave(), jumpTo(scroll, h, onJump));

  // The Tab stop follows the arrows while he is in the outline; a jump or scroll hands it back to the heading he is in.
  const [stop, setStop] = useState<number | null>(null);
  useEffect(() => setStop(null), [current]);
  const onKey = (e: ReactKeyboardEvent) => {
    const all = [...(panel.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
    const at = all.indexOf(document.activeElement as HTMLButtonElement);
    const to = e.key === "ArrowDown" ? at + 1 : e.key === "ArrowUp" ? at - 1 : e.key === "Home" ? 0 : e.key === "End" ? all.length - 1 : null;
    if (to !== null && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault(); // the reader's ↑ ↓ reading focus leaves arrows a list has taken
      all[Math.max(0, Math.min(all.length - 1, to))]?.focus();
    } else if (e.key === "Escape") {
      e.stopPropagation(); // closes the outline, not the source
      scroll.current?.focus({ preventScroll: true });
    }
  };

  return (
    <>
      {/* With an outline, its lines already say where he is (Tyler, 2026-11-03): the bar is for a source without headings. */}
      {headings.length < 2 && (
        <div className="position" aria-hidden="true">
          <div style={{ transform: `scaleX(${progress})` }} />
        </div>
      )}
      {headings.length > 1 && (
        <nav className={hovered ? "outline open" : "outline"} aria-label="Outline" onMouseEnter={enter} onMouseLeave={leave} onFocus={(e) => !hovered && !e.currentTarget.contains(e.relatedTarget) && reveal()}>
          <div className="outline-lines" ref={lines} aria-hidden="true" style={{ "--n": headings.length } as CSSProperties}>
            {headings.map((h, i) => (
              <span key={i} className={i === current ? "on" : i < current ? "past" : undefined} style={{ width: 16 - (h.level - top) * 4 }} />
            ))}
          </div>
          <Arrow ref={arrow} className="outline-cursor" />
          {/* One Tab stop, on the heading he is in; ↑ ↓ move between headings, Enter jumps, Esc goes back to the text
              (a macOS sidebar's outline). Tab onto it opens it, as hovering does. */}
          <div className="outline-panel" ref={panel} onKeyDown={onKey}>
            {headings.map((h, i) => (
              <button key={i} className={i === current ? "on" : undefined} tabIndex={i === (stop ?? Math.max(0, current)) ? 0 : -1} onFocus={() => setStop(i)} style={{ paddingLeft: 10 + (h.level - top) * 12 }} onClick={() => jump(h)}>
                {h.title}
              </button>
            ))}
          </div>
        </nav>
      )}
    </>
  );
}

/** Sections on the phone: the progress ring opens the outline. VoiceOver still hears the current section.
 *  On a short source without a useful outline the ring just shows how far he is. */
export function ReadingSections(place: Place) {
  const { scroll, onJump } = place;
  const { progress, current, headings } = useReadingPlace(place);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const close = () => setOpen(false);
  useSwipeDown(box, close, PHONE && open, true);
  useEffect(() => {
    if (open) requestAnimationFrame(() => (box.current?.querySelector<HTMLElement>("button.on") ?? box.current?.querySelector<HTMLElement>("button"))?.focus());
  }, [open]);
  const name = sectionName(headings, current);
  const r = 6, c = 2 * Math.PI * r;
  const percent = Math.round(progress * 100);
  const ring = (
    <svg width={22} height={22} viewBox="0 0 16 16" aria-hidden="true">
      <circle cx={8} cy={8} r={r} fill="none" stroke="var(--muted)" strokeWidth={2} />
      <circle cx={8} cy={8} r={r} fill="none" stroke="currentColor" strokeWidth={2} strokeDasharray={c} strokeDashoffset={c * (1 - progress)} transform="rotate(-90 8 8)" />
    </svg>
  );
  if (headings.length < 2) return (
    <span className="read-sections" role="progressbar" aria-label="Reading progress" aria-valuenow={percent}>
      {ring}{percent}% read
    </span>
  );
  const top = Math.min(...headings.map((x) => x.level));
  return (
    <>
      <button className="read-sections" aria-label={`${percent}% read. ${name ? `In ${name}. ` : ""}Sections`} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
        {ring}Sections
      </button>
      {open && sheetLayer(
        <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && letDown(box.current, close)}>
          <Trap>
            <div ref={box} className="panel sheet sections-sheet" role="dialog" aria-modal="true" aria-label="Sections" tabIndex={-1} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } }}>
              <h2>Sections</h2>
              <div className="pick-list">
                {headings.map((h, i) => (
                  <button key={i} className={`pick-row${i === current ? " on" : ""}`} aria-current={i === current ? "location" : undefined} style={{ paddingLeft: 12 + (h.level - top) * 14 }} onClick={() => { close(); jumpTo(scroll, h, onJump); }}>
                    <span className="name">{h.title}</span>
                  </button>
                ))}
              </div>
            </div>
          </Trap>
        </div>
      )}
    </>
  );
}
