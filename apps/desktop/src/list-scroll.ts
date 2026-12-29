import { keepScroll, keptScrolls } from "./util";

/** Puts a list back where it was scrolled, and keeps where he scrolls it from then on. `sel`, the row he has selected,
 *  is brought into view instead. Returns what ends it. */
export function keepListScroll(el: HTMLElement, place: string, sel: HTMLElement | null): () => void {
  // The same element serves every tab: a list never scrolled (or left at the top) starts at the top.
  const want = keptScrolls()[place] ?? 0;
  el.scrollTop = want;
  sel?.scrollIntoView({ block: "nearest" });
  // What sits below the list loads after it, so the place may not exist
  // yet: keep putting it back as the content grows, until it fits or he scrolls himself. Until then
  // a scroll is ours, clamped short, and saving it would lose his place.
  let pending = !sel && el.scrollTop < want - 1;
  const settle = () => {
    if (!pending) return;
    el.scrollTop = want;
    if (el.scrollTop >= want - 1) stop();
  };
  const grows = new MutationObserver(settle);
  const stop = () => {
    pending = false;
    grows.disconnect();
  };
  if (pending) grows.observe(el, { childList: true, subtree: true });
  const giveUp = window.setTimeout(stop, 3000);
  const on = () => {
    if (!pending) keepScroll(place, el.scrollTop);
  };
  const mine = { passive: true } as const;
  el.addEventListener("scroll", on, mine);
  for (const t of ["wheel", "pointerdown", "keydown", "touchstart"]) el.addEventListener(t, stop, mine);
  return () => {
    stop();
    clearTimeout(giveUp);
    el.removeEventListener("scroll", on);
    for (const t of ["wheel", "pointerdown", "keydown", "touchstart"]) el.removeEventListener(t, stop);
  };
}
