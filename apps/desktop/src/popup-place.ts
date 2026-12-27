/** Where the mouse let go, in the window, whether he dragged upward (the selection runs backward), and for a popup
 *  already open, the side it stands on. */
export type Aim = { x?: number; y?: number; up?: boolean; was?: Side };
type Box = { top: number; bottom: number; left: number; width: number };

/** Where the highlight popup opens, in window coordinates (D112), as Hypothesis's adder does: where the
 *  selection ended. Under the last line, centred on where the mouse let go, so the types are a short move
 *  away; above the first line after an upward drag. It never covers the passage: with no room on that
 *  side it goes to the other side, and with none on either it goes over it, just under the pointer, or at
 *  the foot of the view when there is none. A passage shorter than the popup would be hidden by it: then it goes under.
 *  Open on a tall passage it keeps its side as its fields come and go, so a button stays under his thumb. */
// Clear of the passage by more than the knobs of its dragged edges (Grab.tsx), which stand 9px off it.
export const GAP = 14;

export function popupPlace(first: Box, last: Box, view: { top: number; bottom: number }, height: number, aim: Aim = {}) {
  const room = height + 2 * GAP;
  const fitsBelow = last.bottom + room <= view.bottom;
  const fitsAbove = first.top - room >= view.top;
  const tall = last.bottom - first.top > height;
  const below = tall && aim.was ? aim.was === "below" : !fitsAbove || (!aim.up && fitsBelow);
  const y = tall && !below ? Math.max(first.top - GAP, view.top + height) : tall && !fitsBelow ? Math.max(view.top, Math.min((aim.y ?? last.bottom) + GAP, view.bottom - height - GAP)) : below ? last.bottom + GAP : first.top - GAP;
  const near = below ? last : first;
  return { y, x: aim.x ?? near.left + near.width / 2, below };
}

/** A clear margin to the right of the page. Keep the pointer level with the selected line,
 *  sliding the editor up near the foot. If either would be clipped, use the usual popup. */
export function marginPlace(line: Box, gap: { left: number; right: number; top: number; bottom: number }, size: { width: number; height: number }) {
  if (size.width > gap.right - gap.left || size.height > gap.bottom - gap.top) return null;
  const mid = (line.top + line.bottom) / 2;
  const top = Math.max(gap.top, Math.min(mid - 24, gap.bottom - size.height));
  const pointer = mid - top;
  if (pointer < GAP || pointer > size.height - GAP) return null;
  return { left: gap.left + size.width / 2, top, pointer };
}

export type Side = "below" | "above";

/** Where a menu opened at the caret goes (the note's / and [[ menus), in window coordinates, as Notion's
 *  does: under the line when it fits, above it when it doesn't, and with no room for the whole list on
 *  either side, on the roomier one with its height capped to that room (the list scrolls). It stays on
 *  the side it opened on (`was`) while it still fits there, so typing to narrow the list doesn't make
 *  it jump; it never runs past the window's edges. */
const MARGIN = 8;
const MENU_GAP = 4;

export function menuPlace(at: { left: number; top: number; bottom: number }, size: { width: number; height: number }, view: { width: number; height: number }, was?: Side) {
  // A caret scrolled out of the window (it shrank under him) counts as at its edge.
  const caret = { left: at.left, top: Math.min(Math.max(at.top, 0), view.height), bottom: Math.min(Math.max(at.bottom, 0), view.height) };
  const room = { below: view.height - MARGIN - (caret.bottom + MENU_GAP), above: caret.top - MENU_GAP - MARGIN };
  const fits = (s: Side) => size.height <= room[s];
  const side: Side = was && fits(was) ? was : fits("below") ? "below" : fits("above") ? "above" : room.above > room.below ? "above" : "below";
  // Never 0 while the menu shows: it shows only while its line is in view (lineShown), and the app's
  // window is at least 480 tall (tauri.conf.json), so the roomier side has 200px and more.
  const maxHeight = Math.max(0, room[side]);
  const top = side === "below" ? caret.bottom + MENU_GAP : caret.top - MENU_GAP - Math.min(size.height, maxHeight);
  return { left: clampX(caret.left, size.width, view.width), top, maxHeight, side };
}

/** A left edge that keeps something this wide inside the window, `MARGIN` from either side. */
export function clampX(left: number, width: number, viewWidth: number) {
  return Math.max(MARGIN, Math.min(left, viewWidth - MARGIN - width));
}

/** Whether the caret's line is in view in the panel it scrolls in (`clip`, already cut to the window):
 *  by its middle, so a line half under the panel's edge counts with the half that holds more of it. The
 *  menu hides while it isn't, rather than hang at the window's edge away from its line. */
export function lineShown(line: { top: number; bottom: number }, clip: { top: number; bottom: number }) {
  const mid = (line.top + line.bottom) / 2;
  return mid >= clip.top && mid <= clip.bottom;
}
