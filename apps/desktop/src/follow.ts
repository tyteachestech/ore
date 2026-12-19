// How the page follows a voice: a video's or a recording's transcript, a book's audiobook, Listen (D49, D85).
// The spoken line is kept a third of the way down the text he can see; any scroll he makes himself stops the
// following, and a pill then points back to the line. The Reader says what is spoken and where it sits
// (Reader.tsx `sync`, `showSentence`); what to do about it is decided here, where a test can reach it with no
// page laid out (`test/follow.test.ts`). Reopen it if a voice needs a rule of its own: it takes the difference
// as an argument here.

/** The part of the pane the spoken text is kept in: under a pinned player, or the video card's transcript box. */
export type Band = { top: number; bottom: number };
type Box = { top: number; bottom: number; height: number };

/** Where the spoken line is kept: a third of the way down (D55). */
export const third = (b: Band) => b.top + (b.bottom - b.top) / 3;

/** Which way the spoken text lies from what he sees, for the pill back to it; none while the page follows it. */
export const awayOf = (spoken: Box | null, following: boolean, band: () => Band): "up" | "down" | null => {
  if (!spoken || following) return null;
  const b = band();
  return spoken.bottom < b.top ? "up" : spoken.top > b.bottom ? "down" : null;
};

/** How far the pane scrolls to put the spoken text at the third, or null to leave it. A word (asked every frame)
 *  moves the pane once it is half a line off, so the pane isn't nudged for each word of a line. A sentence (Listen)
 *  moves it once it leaves the band, 40 px short of the foot. `force`: he asked to follow again, so it goes there. */
export const pull = (spoken: Box, b: Band, by: "word" | "sentence", force = false): number | null => {
  const to = spoken.top - third(b);
  const off = by === "word" ? Math.abs(to) > spoken.height / 2 : spoken.top < b.top || spoken.bottom > b.bottom - 40;
  return force || off ? to : null;
};

/** Calls `off` for any scroll he makes in `el` himself: the wheel, a scroll key outside a field, a drag of the
 *  scrollbar, a finger (D49). A scroll the following makes passes through none of these. Returns the way to stop. */
export function onHisScroll(el: HTMLElement, off: () => void): () => void {
  const onWheel = (e: WheelEvent) => e.deltaY && off();
  const onKey = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement;
    if (t.tagName !== "INPUT" && t.tagName !== "TEXTAREA" && ["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End"].includes(e.key)) off();
  };
  const onDown = (e: MouseEvent) => e.target === el && e.offsetX >= el.clientWidth && off();
  // A finger's scroll on the iPhone is his too; a tap's jitter or a selection handle's drag scrolls nothing.
  let from = 0;
  const onTouchStart = () => void (from = el.scrollTop);
  const onTouchMove = () => Math.abs(el.scrollTop - from) > 2 && off();
  el.addEventListener("wheel", onWheel, { passive: true });
  el.addEventListener("touchstart", onTouchStart, { passive: true });
  el.addEventListener("touchmove", onTouchMove, { passive: true });
  el.addEventListener("keydown", onKey);
  el.addEventListener("mousedown", onDown);
  return () => {
    el.removeEventListener("wheel", onWheel);
    el.removeEventListener("touchstart", onTouchStart);
    el.removeEventListener("touchmove", onTouchMove);
    el.removeEventListener("keydown", onKey);
    el.removeEventListener("mousedown", onDown);
  };
}
