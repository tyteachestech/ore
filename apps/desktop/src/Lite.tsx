import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";

/** True inside a list row that hasn't been near the screen yet. Its menus, hover hints and skill picker
 *  then render only their button, without Radix: a few Radix roots per row cost ~0.5 ms each, so a
 *  950-source list took 0.8 s to open, most of it for menus nobody can reach off screen. */
export const Lite = createContext(false);
export const useLite = () => useContext(Lite);

// One observer per scrolling list, reaching a screen's height past its edges, so a row has its menus
// before it scrolls into reach. It goes once it watches no row, so a list that mounts again (a screen
// switch) never leaves the old one holding its detached rows.
const observers = new Map<Element | null, { io: IntersectionObserver; rows: Set<Element> }>();
const waiting = new Map<Element, Set<() => void>>();
const scroller = (el: Element): Element | null => {
  for (let p = el.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowY)) return p;
  return null;
};
/** Stops watching a row; the list's observer goes with its last one. */
const stop = (root: Element | null, row: Element) => {
  const o = observers.get(root);
  waiting.delete(row);
  if (!o?.rows.delete(row)) return;
  o.io.unobserve(row);
  if (o.rows.size) return;
  o.io.disconnect();
  observers.delete(root);
};
const watch = (el: Element, on: () => void) => {
  const root = scroller(el);
  let o = observers.get(root);
  if (!o) {
    const io = new IntersectionObserver(
      (entries) => {
        // Replacing a plain row with its menus makes the browser check styles all the
        // way up the list. Prepare a few neighbours at once, so a held arrow key doesn't
        // pay that cost on each scroll. Ignore late entries from a disconnected observer.
        const active = observers.get(root);
        if (active?.io !== io) return;
        const { rows } = active;
        const reveal = (row: Element) => {
          if (!rows.has(row)) return;
          for (const f of waiting.get(row) ?? []) f();
          stop(root, row);
        };
        const prepare = () => {
          for (const e of entries) {
            if (!e.isIntersecting || !rows.has(e.target)) continue;
            reveal(e.target);
            for (const step of ["previousElementSibling", "nextElementSibling"] as const) {
              let row = e.target[step];
              for (let i = 0; row && i < 5; i++, row = row[step]) reveal(row);
            }
          }
        };
        // In WebKit, replacing the bottom rows can shorten the list during the swap.
        // Keep this one batch and its scroll correction together, before another wheel.
        if (!entries.some((e) => e.isIntersecting && rows.has(e.target))) return;
        if (!root?.matches(".list") || !root.scrollTop) return prepare();
        const top = root.scrollTop, height = root.scrollHeight;
        flushSync(prepare);
        if (root.isConnected && root.scrollHeight === height && root.scrollTop < top) root.scrollTop = top;
      },
      { root, rootMargin: "100% 0px" },
    );
    o = { io, rows: new Set() };
    observers.set(root, o);
  }
  const set = waiting.get(el) ?? new Set();
  set.add(on);
  waiting.set(el, set);
  o.rows.add(el);
  o.io.observe(el);
  return () => {
    set.delete(on);
    if (!set.size) stop(root, el);
  };
};

/** A row (`id` is its element's id) that renders Lite until it nears the screen, then in full for good.
 *  `full`: in full at once (the row under the cursor, being renamed or filed), so its state isn't lost to a late swap. */
export function OnScreen({ id, full = false, children }: { id: string; full?: boolean; children: ReactNode }) {
  const [shown, setShown] = useState(full || typeof IntersectionObserver === "undefined");
  useEffect(() => {
    if (shown) return;
    if (full) return setShown(true);
    const el = document.getElementById(id);
    if (!el) return setShown(true);
    return watch(el, () => setShown(true));
  }, [id, shown, full]);
  return <Lite.Provider value={!shown && !full}>{children}</Lite.Provider>;
}
