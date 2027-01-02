import { plainDigits } from "../../../packages/core/src/small-digits";
import { ArrowDown, ArrowUp, X } from "./icons";
import { rectOf, reveal as layOut, slabOf } from "./slabs";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Hint } from "./Hint";
import { OVER, paint, unpaint } from "./paint";

// Find in the open source (⌘F), the Claude app's and Safari's find bar: one list over every pane
// on screen, the source first and then the side panel, so the count reads left to right as he sees
// it. Matches paint with the CSS Custom Highlight API in their own colour, never as highlights.

const FOLD: Record<string, string> = { "’": "'", "‘": "'", "“": '"', "”": '"' };

/** Case, curly quotes, small digits (B₁₂) and whitespace folded one character for one, so offsets stay put. */
export function fold(s: string): string {
  s = plainDigits(s);
  // Whole-string lowercase when it keeps the length (almost always): a book folds in milliseconds,
  // where a callback per character took ~100 ms a keystroke.
  const lower = s.toLowerCase();
  if (lower.length === s.length) return lower.replace(/[^\S ]|[’‘“”]/g, (c) => FOLD[c] ?? " ");
  return s.replace(/[\s\S]/g, (c) => {
    if (/\s/.test(c)) return " ";
    const f = FOLD[c] ?? c.toLowerCase();
    return f.length === 1 ? f : c;
  });
}

/** Where `needle` starts in `hay`, without overlaps, ignoring case and accents. */
export const findAll = (hay: string, needle: string): number[] => findRanges(hay, needle).map(([a]) => a);

// Vowel signs and voicing marks in other scripts are part of the spelling.
const withoutAccents = (s: string) =>
  s.normalize("NFD").replace(/((?=\p{L})[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}])\p{M}+/gu, "$1");

/** Where `needle` is in `hay` (start, end), without overlaps, ignoring case, accents and how many spaces part the words. */
export function findRanges(hay: string, needle: string): [number, number][] {
  const n = fold(withoutAccents(needle));
  if (!n.trim()) return [];
  let h = withoutAccents(hay);
  let start = (i: number) => i;
  let end = (i: number) => i;
  // A separate mark belongs to its original letter. Map offsets when removing one or when
  // decomposition expands a letter: equal total lengths can hide both changes in the same text.
  if (h.length !== hay.length || /\p{M}/u.test(hay)) {
    const from: number[] = [];
    const to: number[] = [];
    let c = "";
    for (const m of hay.matchAll(/\P{M}\p{M}*|\p{M}+/gu)) {
      const piece = withoutAccents(m[0]);
      for (let k = 0; k < piece.length; k++) (from.push(m.index), to.push(m.index + m[0].length));
      c += piece;
    }
    [h, start, end] = [c, (i) => from[i]!, (i) => to[i - 1]!];
  }
  h = fold(h);
  const at: [number, number][] = [];
  const mark = /\p{M}/uy;
  // Any run of spaces is one space, in the text and in what he typed: the page shows it as one.
  const words = new RegExp(n.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&").replace(/ +/g, " +"), "g");
  for (let m = words.exec(h); m; m = words.exec(h)) {
    const after = m.index + m[0].length;
    // A plain kana must not match the start of a decomposed voiced kana.
    mark.lastIndex = after;
    if (mark.test(h)) words.lastIndex = m.index + 1;
    else at.push([start(m.index), end(after)]);
  }
  return at;
}

const parked = (el: Element) => !!slabOf(el)?.classList.contains("away");
// Text that is not the source or the note: overlays, controls, the find bar. A button whose words are his
// own (a question, a try's passage) says data-find, and is searched like any text. A formula is on the page twice:
// its drawing is what he sees, so that one, without KaTeX's spacers; the copy for VoiceOver has no place to go to.
const SKIP = ".marks, .margin, .popup, .tip, .player-pin, .find-bar, button:not([data-find]), [aria-hidden=true]:not(.katex-html), .katex-mathml, .vlist-s";
const BLOCK = "p, li, h1, h2, h3, h4, h5, h6, blockquote, pre, td, th, figcaption, dt, dd, div";
// Never inside a match: it stops one from running across two paragraphs.
const BREAK = "\u0000";

/** Every match of `query` under `roots`, in order, as ranges. */
export function search(roots: HTMLElement[], query: string): Range[] {
  const out: Range[] = [];
  for (const root of roots) {
    const nodes: Text[] = [];
    const starts: number[] = [];
    let text = "";
    let block: Element | null = null;
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => {
        const el = n.parentElement;
        if (!el || !n.nodeValue || el.closest(SKIP)) return NodeFilter.FILTER_REJECT;
        // A collapsed toggle in the note, a hidden tab: nothing to scroll to.
        // A slice of a long text parked far from the view (slabs.ts) is still there to find.
        if (el.checkVisibility?.() === false && (!parked(el) || el.closest("[hidden]"))) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    for (let n = walk.nextNode() as Text | null; n; n = walk.nextNode() as Text | null) {
      const b = n.parentElement!.closest(BLOCK);
      if (b !== block) text += BREAK;
      block = b;
      starts.push(text.length);
      nodes.push(n);
      text += n.nodeValue;
    }
    /** The text node holding character `i` of `text`. */
    const nodeAt = (i: number) => {
      let lo = 0;
      let hi = starts.length - 1;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (starts[mid]! <= i) lo = mid;
        else hi = mid - 1;
      }
      return lo;
    };
    for (const [i, j] of findRanges(text, query)) {
      const a = nodeAt(i);
      const b = nodeAt(j - 1);
      const r = document.createRange();
      r.setStart(nodes[a]!, i - starts[a]!);
      r.setEnd(nodes[b]!, j - starts[b]!);
      out.push(r);
    }
  }
  return out.length || query.trim().length < 2 ? out : asWritten(roots, query.trim());
}

/** The formulas whose TeX holds `query` (`\\alpha`, "frac"): library search reads a source as it was written, and a result
 *  found only there opened on Not found (F3585). Each match is the formula as drawn. */
function asWritten(roots: HTMLElement[], query: string): Range[] {
  const out: Range[] = [], q = query.replace(/^\\/, "").toLowerCase();
  for (const tex of roots.flatMap((r) => [...r.querySelectorAll(".katex annotation")])) {
    const drawn = tex.closest(".katex")?.querySelector(".katex-html");
    if (!drawn || !tex.textContent?.toLowerCase().includes(q) || tex.closest("[hidden]")) continue;
    const text = document.createTreeWalker(drawn, NodeFilter.SHOW_TEXT), first = text.nextNode();
    if (!first) continue;
    let last = first;
    for (let n = text.nextNode(); n; n = text.nextNode()) if (n.nodeValue) last = n;
    const r = document.createRange();
    r.setStart(first, 0);
    r.setEnd(last, last.nodeValue!.length);
    out.push(r);
  }
  return out;
}

/** Runs `go` once `query` is in the text under `root` (a note still loading), or after about a second
 *  without it, so a ⌘K jump opens the find bar on the match. Returns the cancel. */
export function onceFound(root: () => HTMLElement | null | undefined, query: string, go: () => void): () => void {
  let n = 0;
  let raf = 0;
  const since = performance.now();
  const look = () => {
    const el = root();
    if ((el && search([el], query).length) || (++n > 60 && performance.now() - since > 1000)) go();
    else raf = requestAnimationFrame(look);
  };
  look();
  return () => cancelAnimationFrame(raf);
}

/** The nearest ancestor that scrolls. */
function scrollerOf(node: Node): HTMLElement | null {
  for (let el = node.parentElement; el; el = el.parentElement) {
    const o = getComputedStyle(el).overflowY;
    if ((o === "auto" || o === "scroll") && el.scrollHeight > el.clientHeight) return el;
  }
  return null;
}

/** The part of a scroller a match can be seen in: below the pinned video player when there is one (above it at the foot,
 *  where a recording's is on the iPhone), and below the find bar where the match would lie under it. */
export function viewOf(el: HTMLElement, match?: DOMRect) {
  const box = el.getBoundingClientRect();
  const pin = el.querySelector(".player-pin")?.getBoundingClientRect();
  const bar = document.querySelector(".find-bar")?.getBoundingClientRect();
  const over = bar && match && bar.bottom < box.bottom && bar.left < match.right && bar.right > match.left ? bar.bottom : box.top;
  const foot = !!pin?.height && pin.top + pin.bottom > box.top + box.bottom;
  return { top: Math.max(box.top, pin && !foot ? pin.bottom : box.top, over), bottom: foot ? Math.min(box.bottom, pin.top) : box.bottom };
}

/** Brings a match into view a third of the way down, as the quiz's passages do (D55); left alone when already in view.
 *  Through every scroller it sits in, inner first: a match in a video's transcript box is in that box's view, and the
 *  box in the reader's (Codex UX sweep 11: it counted as shown inside a box that was above the window). */
function reveal(r: Range) {
  layOut(r.startContainer);
  if (!r.getBoundingClientRect().height) return;
  for (let el = scrollerOf(r.startContainer); el; el = scrollerOf(el)) {
    const rect = r.getBoundingClientRect();
    const v = viewOf(el, rect);
    if (rect.top >= v.top && rect.bottom <= v.bottom) continue;
    el.scrollTop += rect.top - (v.top + (v.bottom - v.top) / 3);
  }
  // Sideways too: a table's far column, the end of a long line of code. A table's first column stays put over the rest.
  const at = r.startContainer.parentElement, first = at?.closest("tr")?.firstElementChild;
  const table = first?.closest("table");
  const pinned = first && table && !first.contains(at) && getComputedStyle(first).position === "sticky" ? first : null;
  // Right to left, it stays at the right.
  const rtl = !!pinned && getComputedStyle(table!).direction === "rtl";
  for (let el = r.startContainer.parentElement; el; el = el.parentElement) {
    if (el.scrollWidth <= el.clientWidth || !/auto|scroll/.test(getComputedStyle(el).overflowX)) continue;
    const box = el.getBoundingClientRect(), rect = r.getBoundingClientRect();
    const left = pinned && !rtl && el.contains(table!) ? Math.max(box.left, pinned.getBoundingClientRect().right) : box.left;
    const right = rtl && el.contains(table!) ? Math.min(box.right, pinned!.getBoundingClientRect().left) : box.right;
    if (rect.left < left || rect.right > right) el.scrollLeft += rtl ? rect.right - (right - (right - left) / 3) : rect.left - (left + (right - left) / 3);
  }
}

/** The text counted again: `on`, the match he is on, wherever it now comes in the list; gone, the one at its count. */
export function keptMatch(rs: Range[], on: Range | undefined, i: number): number {
  const j = on ? rs.findIndex((r) => r.startContainer === on.startContainer && r.startOffset === on.startOffset) : -1;
  return j >= 0 ? j : Math.min(i, Math.max(0, rs.length - 1));
}

function show(all: Range[], on: Range | undefined) {
  // Above highlights and the spoken text, so the current match always reads.
  paint("find", all.filter((r) => r !== on), OVER);
  paint("find-on", on ? [on] : [], OVER); // the two never overlap
}

/** The find bar at the top right of the source. `roots` lists what it searches, left to right;
 *  `within` is watched so typing in the note or the source finishing loading updates the count. */
export function FindBar({ roots, scope, within, query, near, late = false, onQuery, focus, onClose, onJump }: {
  roots: () => (HTMLElement | null | undefined)[];
  /** What `roots` covers, named in the field (D219): "source", "source and note" or "note". */
  scope: string;
  within: HTMLElement | null;
  query: string;
  /** A passage the query was found in (a search result's): the first match is the one in it, not the first in view. */
  near?: string;
  /** The query is a search result's and its note may still be loading: the match is gone to once it is there. */
  late?: boolean;
  onQuery: (q: string) => void;
  /** Bumped by ⌘F while the bar is open: focus the field again and select what is in it. */
  focus: number;
  onClose: () => void;
  /** Called before a step scrolls the source (a video stops following the speaker). */
  onJump?: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [found, setFound] = useState<Range[]>([]);
  const foundRef = useRef(found);
  foundRef.current = found;
  const [at, setAt] = useState(0);
  const atRef = useRef(at);
  atRef.current = at;
  const rootsRef = useRef(roots);
  rootsRef.current = roots;

  useLayoutEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, [focus]);

  // A new query starts at the first match he can see, or the next one below it, as a browser does.
  useEffect(() => {
    const all = roots().filter((r): r is HTMLElement => !!r);
    const rs = search(all, query);
    let i = 0;
    const first = rs[0] && scrollerOf(rs[0].startContainer);
    if (first) {
      const top = viewOf(first).top;
      // From a search result: the match in the passage the result showed (F443).
      const passage = near ? search(all, near)[0] : undefined;
      const j = passage ? rs.findIndex((r) => r.compareBoundaryPoints(Range.START_TO_START, passage) >= 0) : rs.findIndex((r) => rectOf(r).bottom > top);
      if (j >= 0) i = j;
    }
    setFound(rs);
    setAt(i);
    none.current = !!query && !rs.length && (late || drawing());
    if (rs[i]) {
      onJump?.();
      reveal(rs[i]!);
    }
  }, [query, near]);
  // Nothing found yet in a long book still being drawn (slabs.ts), or a note still loading: the first match to arrive is gone to.
  const none = useRef(false);
  const drawing = () => !!document.querySelector(".reader-scroll:not([data-whole]) .slab");

  // The text changed under it (the note typed in, the book still mounting): count again, same place.
  useEffect(() => {
    if (!within) return;
    let t = 0;
    const mo = new MutationObserver((ms) => {
      if (ms.every((m) => (m.target as Element).closest?.(".find-bar") || m.target.parentElement?.closest(".find-bar"))) return;
      // With nothing found yet, a text that keeps changing (a long book being drawn) is still looked through
      // once a second: the count waits for the changes to stop only when he already has a match to read.
      if (none.current && drawing()) return void (t ||= window.setTimeout(count, 1000));
      clearTimeout(t);
      t = window.setTimeout(count, 120);
    });
    const count = () => {
      t = 0;
      // The latest `roots`: a tab opened or closed beside it changes what is searched (`scope`).
      const rs = search(rootsRef.current().filter((r): r is HTMLElement => !!r), query);
      const i = keptMatch(rs, foundRef.current[atRef.current], atRef.current);
      setFound(rs);
      setAt(i);
      const first = none.current && rs[0];
      if (rs.length || !(late || drawing())) none.current = false;
      if (first) {
        onJump?.();
        reveal(first);
      }
    };
    // A part shown or hidden (a video's transcript folded open) changes what can be found too (Codex UX sweep 10).
    mo.observe(within, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["hidden"] });
    return () => {
      mo.disconnect();
      clearTimeout(t);
    };
  }, [within, query]);


  useEffect(() => show(found, found[at]), [found, at]);
  useEffect(() => () => {
    unpaint("find");
    unpaint("find-on");
  }, []);

  const step = (d: 1 | -1) => {
    if (!found.length) return;
    const i = (atRef.current + d + found.length) % found.length;
    setAt(i);
    onJump?.();
    reveal(found[i]!);
  };

  // ⌘G and ⇧⌘G step from anywhere while the bar is open (Safari, Notes).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "KeyG" || !e.metaKey || e.ctrlKey || e.altKey) return;
      e.preventDefault();
      step(e.shiftKey ? -1 : 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="find-bar" role="search">
      <input
        ref={input}
        aria-label={`Find in ${scope}`}
        placeholder={`Find in ${scope}`}
        spellCheck={false}
        value={query}
        onChange={(e) => onQuery(e.target.value)}
        onKeyDown={(e) => {
          // A key that picks or drops a word being composed (Japanese, Chinese) is the keyboard's.
          if (e.nativeEvent.isComposing || e.keyCode === 229) return e.stopPropagation();
          const plain = !e.metaKey && !e.ctrlKey && !e.altKey;
          if (plain && (e.key === "Enter" || e.key === "ArrowDown" || e.key === "ArrowUp")) {
            e.preventDefault();
            e.stopPropagation();
            step(e.key === "ArrowUp" || (e.key === "Enter" && e.shiftKey) ? -1 : 1);
          } else if (plain && e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            onClose();
          }
        }}
      />
      {query.trim() && (
        <span className={`find-count${found.length ? "" : " none"}`} aria-live="polite">
          {found.length ? `${at + 1}/${found.length}` : "Not found"}
        </span>
      )}
      <span className="find-sep" />
      <Hint text={<>Previous match<kbd>⇧↵</kbd></>}>
        <button aria-label="Previous match" disabled={!found.length} onClick={() => step(-1)}>
          <ArrowUp size={14} aria-hidden="true" />
        </button>
      </Hint>
      <Hint text={<>Next match<kbd>↵</kbd></>}>
        <button aria-label="Next match" disabled={!found.length} onClick={() => step(1)}>
          <ArrowDown size={14} aria-hidden="true" />
        </button>
      </Hint>
      <Hint text={<>Close<kbd>Esc</kbd></>}>
        <button aria-label="Close find" onClick={onClose}>
          <X size={14} aria-hidden="true" />
        </button>
      </Hint>
    </div>
  );
}
