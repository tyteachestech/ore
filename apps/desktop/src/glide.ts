import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { flushSync } from "react-dom";
import { scroller } from "./Lite";

/** What changed between two layouts of a list's rows (row id → its top): the rows that moved and by how much,
 *  the rows that arrived, and how many left. A glide only when a few rows left or a few arrived, not both:
 *  a refilter, a sort or a new tab re-lays the list and must not slide. `pulled`: how far down the page the shorter
 *  list was brought, scrolled to its end: there the rows above come down and the ones below stand still. */
export function glidePlan(before: Map<string, number>, after: Map<string, number>, pulled = 0) {
  let removed = 0;
  for (const id of before.keys()) if (!after.has(id)) removed++;
  const added = [...after.keys()].filter((id) => !before.has(id));
  if ((removed === 0) === (added.length === 0) || removed + added.length > 20) return null;
  const moved: [string, number][] = [];
  for (const [id, top] of after) {
    const was = before.get(id);
    const dy = was === undefined ? 0 : was - top - (removed ? pulled : 0);
    if (dy) moved.push([id, dy]);
  }
  return { moved, added, removed };
}

/** A source that leaves a list closes its gap, and one that comes back (Undo) opens one (D284;
 *  Keyframery's list-cut, Things): the rows below glide to their new places over --t-4, an arriving row rises
 *  8px into view. Only rows in view move; not from the keyboard (data-keys), nor under Reduce Motion, nor
 *  when the view changed (`view`: the tab, skill and filter). */
/** A motion token in ms, and the curve every everyday move uses (DESIGN.md "Motion"). */
export const motionMs = (name: string, fallback: number) => cssMs(getComputedStyle(document.documentElement).getPropertyValue(name)) || fallback;
/** A CSS time in ms: the release build writes 300ms as .3s (F2413). */
export const cssMs = (time: string) => parseFloat(time) * (/\ds\s*$/.test(time) ? 1000 : 1);
/** How much of what is left a value covers in `ms`, easing `k` of it every 60th of a second: the same pace on a 60 and a 120 Hz screen. */
export const easeStep = (k: number, ms: number) => 1 - (1 - k) ** (Math.max(0, ms) * 0.06);
const ease = () => getComputedStyle(document.documentElement).getPropertyValue("--ease-out").trim() || "ease-out";

export function useGlide(list: RefObject<HTMLElement | null>, lines: unknown, view: string) {
  const last = useRef<{ view: string; at: Map<string, number> } | null>(null);
  const measure = () => {
    const rows = list.current?.querySelectorAll<HTMLElement>("[id^='row-']") ?? [];
    const at = new Map<string, number>();
    for (const r of rows) at.set(r.id, r.offsetTop);
    return { rows, at };
  };
  // What scrolls the list (itself, or a skill's page around it), and how far down it was before this change.
  const box = useRef<Element | null>(null);
  const scrolled = useRef(0);
  useEffect(() => {
    const on = (e: Event) => void (e.target === box.current && (scrolled.current = box.current!.scrollTop));
    addEventListener("scroll", on, { capture: true, passive: true });
    return () => removeEventListener("scroll", on, { capture: true });
  }, []);
  useLayoutEffect(() => {
    const el = list.current;
    // A source is open in its place: back from it the list is drawn anew, with nothing to slide from.
    if (!el) return void (last.current = null);
    const { rows, at } = measure();
    const prev = last.current;
    box.current = rows[0] ? scroller(rows[0]) : null;
    const top = box.current?.scrollTop ?? 0;
    const pulled = Math.max(0, scrolled.current - top);
    scrolled.current = top; // Another list's place never counts here: a page opened at its top tells of no scroll.
    last.current = { view, at };
    if (!prev || prev.view !== view || document.documentElement.hasAttribute("data-keys") || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const plan = glidePlan(prev.at, at, pulled);
    if (!plan || !rows.length) return;
    // One measure: every row shares an offset parent, so a row's place on screen is its offsetTop plus this.
    const shift = rows[0]!.getBoundingClientRect().top - rows[0]!.offsetTop;
    const edge = el.getBoundingClientRect();
    const seen = (id: string) => {
      const top = at.get(id)! + shift;
      return top < edge.bottom && top + 120 > edge.top;
    };
    for (const [id, dy] of plan.moved) {
      if (!seen(id)) continue;
      document.getElementById(id)?.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: motionMs("--t-4", 300), delay: plan.removed ? 60 : 0, easing: ease(), fill: "backwards" });
    }
    const arriving = plan.added.filter(seen);
    if (!arriving.length) return;
    // A row mounts light first (Lite.tsx) and is redrawn whole a moment later as a new element, so the rise
    // follows it there, carrying on from where it had got to.
    const start = performance.now();
    const rise = (r: Element | null) => {
      if (!r) return;
      const a = r.animate([{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], { duration: motionMs("--t-3", 200), easing: ease() });
      a.currentTime = performance.now() - start;
    };
    arriving.forEach((id) => rise(document.getElementById(id)));
    const swapped = new MutationObserver(() => arriving.forEach((id) => { const r = document.getElementById(id); if (r && !r.getAnimations().length) rise(r); }));
    swapped.observe(el, { childList: true, subtree: true });
    setTimeout(() => swapped.disconnect(), 200);
  }, [lines, view]);
  /** Rows of a long list that came in behind the first (LongList): measured, so the next change doesn't take them for new. */
  return () => {
    if (last.current) last.current.at = measure().at;
  };
}

/** A section folds or opens (the sidebar's): the rows under it glide to their new places and what it opens comes
 *  down from under its heading, instead of the whole list jumping. Moves as `useGlide` does, and as rarely. */
export function glideFold(list: HTMLElement | null, rows: string, change: () => void) {
  if (!list || document.documentElement.hasAttribute("data-keys") || matchMedia("(prefers-reduced-motion: reduce)").matches) return change();
  const top = (el: Element) => el.getBoundingClientRect().top;
  const was = new Map([...list.querySelectorAll(rows)].map((el) => [el, top(el)]));
  flushSync(change);
  const move = { duration: motionMs("--t-3", 200), easing: ease() };
  // Measured before anything moves: a row's place would count its own section's glide.
  for (const [el, now] of [...list.querySelectorAll(rows)].map((el) => [el, top(el)] as const)) {
    const before = was.get(el);
    if (before === undefined) el.animate([{ opacity: 0, translate: "0 -6px" }, { opacity: 1, translate: "0 0" }], move);
    else if (before !== now) el.animate([{ translate: `0 ${before - now}px` }, { translate: "0 0" }], move);
  }
}
