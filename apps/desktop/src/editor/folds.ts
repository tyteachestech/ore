import { kept } from "../util";

/** The titles of the toggles he left closed in each note (by its `place`), in the note's order. */
const folds = kept<string[]>("ore.note-folds", 90 * 24 * 3600_000);

/** A toggle he closed stays closed when the note opens again, on this device (Notion; real-use rounds 8 to 13:
 *  after a reload every one was open). Markdown keeps no fold (D38), so it is remembered here, by title: a second
 *  toggle of the same title is the second of that title. Every way of folding only sets the toggle's `closed`
 *  class (the caret, ⌘Enter, ⌘⌥T), so this watches the class instead of being told by each. Call the result to stop. */
export function keepFolds(root: HTMLElement, place: string): () => void {
  const toggles = () => [...root.querySelectorAll<HTMLElement>(".toggle")];
  const title = (t: HTMLElement) => t.querySelector(".toggle-summary")?.textContent ?? "";
  let last = folds.get(place) ?? [];
  const want = [...last];
  for (const t of toggles()) {
    const i = want.indexOf(title(t));
    if (i < 0) continue;
    want.splice(i, 1);
    t.classList.add("closed");
  }
  const watch = new MutationObserver(() => {
    const now = toggles().filter((t) => t.classList.contains("closed")).map(title);
    if (now.join("\n") === last.join("\n")) return;
    last = now;
    if (now.length) folds.set(place, now);
    else folds.delete(place);
  });
  // The class is the fold; text and nodes too, so a closed toggle he renames is still the closed one.
  watch.observe(root, { subtree: true, attributes: true, attributeFilter: ["class"], childList: true, characterData: true });
  return () => watch.disconnect();
}
