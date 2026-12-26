import { flushSync } from "react-dom";

/** A side pane opens or closes (the sidebar, the Reader's panel, the docked tutor): the pane slides in from its edge
 *  or off it, and the page glides to its new width with it. The browser moves two pictures of the page, one from
 *  before and one from after, so the page itself is laid out once (the View Transitions API); the names and the
 *  motion are in styles.css under `data-morph`. From the keyboard, under Reduce Motion, or where the web view has no
 *  view transitions, the change lands at once. */
export function morph(change: () => void) {
  const root = document.documentElement;
  if (!document.startViewTransition || root.hasAttribute("data-keys") || root.classList.contains("phone") || matchMedia("(prefers-reduced-motion: reduce)").matches) return change();
  root.dataset.morph = "";
  const run = document.startViewTransition(() => flushSync(change));
  current = run;
  // Pressed again before it landed: the newer one keeps the names.
  const done = () => void (current === run && delete root.dataset.morph);
  run.finished.then(done, done);
}
let current: ViewTransition | null = null;
