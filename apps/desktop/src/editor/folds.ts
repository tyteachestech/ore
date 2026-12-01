import { kept } from "../util";

/** The titles of the toggles he left closed in each note (by its `place`), in the note's order. */
const folds = kept<string[]>("ore.note-folds", 90 * 24 * 3600_000);

/** A toggle he closed stays closed when the note opens again, on this device (Notion; real-use rounds 8 to 13:
 *  after a reload every one was open). Markdown keeps no fold (D38), so it is remembered here, by title, and by which
 *  of that title it is. Every way of folding only sets the toggle's `closed`
 *  class (the caret, ⌘Enter, ⌘⌥T), so this watches the class instead of being told by each. Call the result to stop. */
export function keepFolds(root: HTMLElement, place: string): () => void {
  const toggles = () => [...root.querySelectorAll<HTMLElement>(".toggle")];
  const title = (t: HTMLElement) => t.querySelector(".toggle-summary")?.textContent ?? "";
  /** Each toggle's name: its title, and which of that title it is when it is not the first ("Example", then
   *  "Example\n1"). The first of two closed the wrong one: it was matched by title alone (real-use round 15). */
  const names = (ts: HTMLElement[]) => {
    const seen = new Map<string, number>();
    return ts.map((t) => {
      const n = seen.get(title(t)) ?? 0;
      seen.set(title(t), n + 1);
      return n ? `${title(t)}\n${n}` : title(t);
    });
  };
  let last = folds.get(place) ?? [];
  // Kept before folds knew which of a title was which: the title once for each closed, in order.
  const again = new Map<string, number>();
  last = last.map((n) => {
    if (n.includes("\n")) return n;
    const k = again.get(n) ?? 0;
    again.set(n, k + 1);
    return k ? `${n}\n${k}` : n;
  });
  const all = toggles(), want = new Set(last);
  names(all).forEach((n, i) => want.has(n) && all[i]!.classList.add("closed"));
  /** The toggles as last seen: each one's title, its words, and whether it was closed. */
  const look = (ts: HTMLElement[]) => ts.map((el) => ({ el, title: title(el), text: el.textContent ?? "", closed: el.classList.contains("closed") }));
  let seen = look(toggles());
  const watch = new MutationObserver(() => {
    const ts = toggles();
    // A block he moves is drawn again as a new element, open: it takes the fold of the one that left with its
    // title (of two with one title, the one with its words), so a closed toggle moved past its namesake stays
    // the closed one (real-use round 16). A different toggle put in its place takes nothing.
    const gone = seen.filter((p) => !ts.includes(p.el));
    const came = ts.filter((t) => !seen.some((p) => p.el === t));
    if (came.length && came.length === gone.length) {
      for (const t of came) {
        const same = gone.findIndex((g) => g.title === title(t) && g.text === (t.textContent ?? ""));
        const i = same >= 0 ? same : gone.findIndex((g) => g.title === title(t));
        if (i >= 0 && gone.splice(i, 1)[0]!.closed) t.classList.add("closed");
      }
    }
    seen = look(ts);
    const now = names(ts).filter((_, i) => ts[i]!.classList.contains("closed"));
    if (now.join("\n\n") === last.join("\n\n")) return;
    last = now;
    if (now.length) folds.set(place, now);
    else folds.delete(place);
  });
  // The class is the fold; text and nodes too, so a closed toggle he renames is still the closed one.
  watch.observe(root, { subtree: true, attributes: true, attributeFilter: ["class"], childList: true, characterData: true });
  return () => watch.disconnect();
}
