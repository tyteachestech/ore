/** A dragged panel's width in a window `vw` wide: at least `min`, at most `share` of the window less `less`
 *  (what a wider sidebar takes, D193) and never past `cap` (D44); in a window too small for both, `min` wins. */
export function clampSide(w: number, vw: number, { min, share = 0.6, cap = Infinity, less = 0 }: { min: number; share?: number; cap?: number; less?: number }) {
  return Math.round(Math.max(min, Math.min(w, vw * share - less, cap)));
}
