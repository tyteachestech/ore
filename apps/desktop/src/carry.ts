/* "Title carries" (D-new-quiet-look): a source opened with the pointer takes its title from the row he pressed to the
   head of its page, and Back takes it home, so he sees that the page is the row. The real title moves, never a copy:
   the page is there and works from the first frame. Not from the keyboard, under Reduce Motion, or on the iPhone,
   where the page itself slides in under his finger. */
type Carried = { id: string; back: boolean; first: number; line: { left: number; right: number; mid: number }; size: number };
let carried: Carried | null = null;
let ends = 0;
/** Out to the page, then home: leaving is quicker. */
const OUT_MS = 480, HOME_MS = 360, EASE = "cubic-bezier(0.32, 0.72, 0, 1)";

/** Where a title's first line stands, and how big its words are. */
function lineOf(el: Element) {
  const box = el.getBoundingClientRect(), css = getComputedStyle(el), size = parseFloat(css.fontSize);
  return { size, rtl: css.direction === "rtl", line: { left: box.left, right: box.right, mid: box.top + parseFloat(css.paddingTop || "0") + (parseFloat(css.lineHeight) || size * 1.3) / 2 } };
}
const rowTitle = (id: string) => document.querySelector(`#row-${CSS.escape(id)} .title, .home-read[data-id="${CSS.escape(id)}"] .title`);

/** Before the page changes: the title is picked up where it stands (its row, or the page's head with `back`). */
export function lift(id: string, back = false) {
  carried = null;
  const root = document.documentElement;
  if (root.hasAttribute("data-keys") || root.classList.contains("phone") || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const el = back ? document.querySelector(".doc-head h1") : rowTitle(id);
  const box = el?.getBoundingClientRect();
  if (!el || !box?.width || box.bottom < 0 || box.top > innerHeight) return;
  const { size, line } = lineOf(el);
  carried = { id, back, first: 0, size, line };
  if (back) {
    // The list draws its rows a few frames after the page, and draws them again as it settles.
    const t0 = performance.now();
    let on: Element | null = null;
    return void requestAnimationFrame(function home() {
      const row = rowTitle(id);
      if (row && row !== on) land(id, (on = row));
      if (carried?.id === id && performance.now() - t0 < HOME_MS) requestAnimationFrame(home);
    });
  }
  // The rest of the page comes in around it (styles.css `carry-rest`).
  root.dataset.carry = "";
  clearTimeout(ends);
  ends = window.setTimeout(() => delete root.dataset.carry, OUT_MS + 300);
}

/** The title where it is going, as it is drawn there. Drawn again on the way (the page's head stands before its text
 *  is read), it goes on from where it was. */
export function land(id: string, el: Element | null) {
  const c = carried, ms = c?.back ? HOME_MS : OUT_MS;
  if (!el || !c || c.id !== id) return;
  const now = performance.now();
  c.first ||= now;
  if (now - c.first >= ms) return void (carried = null);
  const to = lineOf(el), scale = c.size / to.size;
  const x = to.rtl ? c.line.right - to.line.right : c.line.left - to.line.left, half = to.line.mid - el.getBoundingClientRect().top;
  const move = el.animate([{ transform: `translate(${x}px, ${c.line.mid - half * scale - el.getBoundingClientRect().top}px) scale(${scale})`, transformOrigin: to.rtl ? "100% 0" : "0 0" }, { transform: "none", transformOrigin: to.rtl ? "100% 0" : "0 0" }], { duration: ms, easing: EASE });
  move.currentTime = now - c.first;
}
