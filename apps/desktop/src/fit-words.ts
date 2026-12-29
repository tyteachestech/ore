/** As small as a page's title goes for the sake of one word. */
const FLOOR = 24;

/** A ref for the row a page's title (`h1`) stands in. Steps the title down from its stylesheet size until its longest
 *  word fits whole: at the iPhone's 34 px "Organizational" broke before its last letter. A word too long even at the
 *  smallest breaks there, with a hyphen where the engine knows one. Again when the name, the row's width or iOS's
 *  text size changes; a rename keeps the size it began at. */
export function wordsFit(row: HTMLElement | null) {
  const title = row?.querySelector("h1");
  if (!row || !title) return;
  let width = 0;
  const fit = () => {
    if (title.querySelector("input")) return;
    width = row.clientWidth;
    title.style.fontSize = title.style.hyphens = "";
    // With no break allowed inside a word, one wider than the title's box runs out of it.
    title.style.overflowWrap = "normal";
    const box = title.querySelector("button") ?? title, words = document.createRange();
    words.selectNodeContents(box);
    const style = getComputedStyle(box);
    // The rename button's border takes a point too. Even a fraction past the content edge wraps a letter.
    const breaks = () => words.getBoundingClientRect().right > box.getBoundingClientRect().right - parseFloat(style.paddingRight) - parseFloat(style.borderRightWidth);
    for (let px = parseFloat(getComputedStyle(title).fontSize) - 2; breaks() && px >= FLOOR; px -= 2) title.style.fontSize = `${px}px`;
    if (breaks()) title.style.hyphens = "auto";
    title.style.overflowWrap = "";
  };
  fit();
  // The first layout can measure the fallback face. The row stays the same width when the real font arrives.
  void document.fonts?.ready.then(() => { if (row.isConnected) fit(); });
  // Each step changes the row's height: only a new width is worth another look.
  const column = new ResizeObserver(() => row.clientWidth !== width && fit());
  column.observe(row);
  const changes = new MutationObserver(fit);
  changes.observe(title, { childList: true, characterData: true, subtree: true });
  changes.observe(document.documentElement, { attributeFilter: ["style"] }); // --type, --bold
  return () => (column.disconnect(), changes.disconnect());
}
