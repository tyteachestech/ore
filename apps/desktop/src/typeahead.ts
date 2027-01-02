/** Finder's type-select: letters typed within `TYPE_GAP` ms of each other make a prefix, and the row whose
 *  title starts with it takes the selection. The same letter typed again steps to the next row starting with
 *  it (as a list box does), so "s s s" walks the S rows. Case and accents
 *  are ignored, as in Finder. Returns the index to select, or -1 when no row matches (the selection stays). */
export const TYPE_GAP = 1000;

/** The press that goes to a list's first (-1) or last (1) row: Home and End, or ⌥↑ and ⌥↓ as in a Mac's own lists; 0 for any other. */
export const toEnd = (e: { key: string; altKey: boolean; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean }): -1 | 0 | 1 =>
  e.metaKey || e.ctrlKey || e.shiftKey ? 0
  : e.key === "Home" || (e.altKey && e.key === "ArrowUp") ? -1
  : e.key === "End" || (e.altKey && e.key === "ArrowDown") ? 1 : 0;

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trimStart();

export function typeJump(titles: string[], typed: string, from: number): number {
  const p = fold(typed);
  if (!p) return -1;
  const n = titles.length;
  const starts = (i: number, prefix: string) => fold(titles[i]!).startsWith(prefix);
  const any = (prefix: string) => titles.some((_, i) => starts(i, prefix));
  // One letter, or one letter repeated that no title starts with ("ss" with no "Ssh"): step to the next row
  // starting with that letter, after the selected one.
  if ([...p].every((c) => c === p[0]) && (p.length === 1 || !any(p))) {
    for (let k = 1; k <= n; k++) {
      const i = (((from < 0 ? -1 : from) + k) % n + n) % n;
      if (starts(i, p[0]!)) return i;
    }
    return -1;
  }
  // A longer prefix: the selected row if it still matches, else the first that does.
  if (from >= 0 && from < n && starts(from, p)) return from;
  for (let i = 0; i < n; i++) if (starts(i, p)) return i;
  return -1;
}

/** Whether a key press types a letter of a title: a printable character with no ⌘, ⌃ or ⌥. Space counts
 *  only inside a prefix already begun ("New York"), as in Finder. */
export const typesTitle = (e: { key: string; metaKey: boolean; ctrlKey: boolean; altKey: boolean }, begun: boolean) =>
  !e.metaKey && !e.ctrlKey && !e.altKey && [...e.key].length === 1 && (e.key !== " " || begun);

/** One list's type-select (Finder): feed it each key press with the rows' titles and the selected row. Returns the
 *  row to select, -1 when the letters match none (the selection stays), or null when the key types no title
 *  letter (it then ends the prefix, and the key is the list's to handle). */
export function typeSelect() {
  let text = "";
  let at = 0;
  return (e: { key: string; metaKey: boolean; ctrlKey: boolean; altKey: boolean }, titles: string[], from: number): number | null => {
    const now = Date.now();
    const begun = now - at < TYPE_GAP && text !== "";
    if (!typesTitle(e, begun)) return (text = ""), null;
    text = (begun ? text : "") + e.key;
    at = now;
    return typeJump(titles, text, from);
  };
}

/** Finder's ⇧-click and ⇧↑↓: the ids from the anchor to `to`, or from `to` alone when the anchor has left the list. */
export function pickRun(ids: string[], anchor: string | null, to: string): string[] {
  const b = ids.indexOf(to);
  const a = anchor && ids.includes(anchor) ? ids.indexOf(anchor) : b;
  return ids.slice(Math.min(a, b), Math.max(a, b) + 1);
}
