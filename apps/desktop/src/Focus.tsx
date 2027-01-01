import { useLayoutEffect, useRef, useState } from "react";
import { firstBelow, rectOf, slabsIn } from "./slabs";

// Keyboard highlighting (Readwise Reader): a focus that steps through the text one block at a time.
// The blocks are the rendered Markdown's innermost text blocks; nothing here touches that DOM.

const BLOCKS = "p, li, h1, h2, h3, h4, h5, h6, pre, blockquote, td, th";

/** The words of `el` itself, a transcript's timestamp left out: of a list item with items under it, its own line. */
function textsOf(el: HTMLElement): Text[] {
  const under = el.querySelector(BLOCKS);
  const out: Text[] = [];
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode() as Text | null; n && !under?.contains(n); n = walker.nextNode() as Text | null)
    if (n.data.trim() && !n.parentElement?.closest(".ts")) out.push(n);
  return out;
}

/** The text blocks of `doc` in reading order: those with words of their own (a list item's paragraph, not the item),
 *  and only those on the page (not a book's folded front matter). */
export function blocksOf(doc: HTMLElement): HTMLElement[] {
  return [...doc.querySelectorAll<HTMLElement>(BLOCKS)].filter((el) => (el.querySelector(BLOCKS) ? textsOf(el).length > 0 : !!el.textContent?.trim()) && !el.closest("[hidden]"));
}

/** Where a block's own words are on the page. */
export const boxOf = (el: HTMLElement): DOMRect => rectOf((el.querySelector(BLOCKS) && textRange(el, el)) || el);

/** Where he stopped reading. Start at the slab crossing the bottom of the view, not the end of the book. */
export function lastBlockBefore(doc: HTMLElement, edge: number): HTMLElement | undefined {
  const last = (root: HTMLElement) => blocksOf(root).findLast((b) => rectOf(b).top < edge);
  const slabs = slabsIn(doc);
  // A transcript or expanded front/back matter can have its own blocks outside the slabs.
  if (slabs.length < 2 || [...doc.children].some((el) =>
    !el.matches(".slab, [hidden]") && !el.querySelector(":scope > .front-body[hidden]"))) return last(doc);
  let i = firstBelow(slabs, edge);
  if (!slabs[i] || slabs[i]!.getBoundingClientRect().top > edge) return last(doc);
  for (; i >= 0; i--) {
    const block = last(slabs[i]!);
    if (block) return block;
  }
}

/** The block where the focus starts: the first one he can see that reaches past a third of the way down the view. */
export function startBlock(blocks: HTMLElement[], top: number, height: number): HTMLElement | null {
  const line = top + height / 3;
  return blocks.find((b) => boxOf(b).bottom > line && shown(b)) ?? blocks.findLast(shown) ?? null;
}

/** A range over the text of `first` through `last`, skipping a transcript's timestamps and the
 *  whitespace at either end, so it reads like a selection made with the mouse. */
export function textRange(first: HTMLElement, last: HTMLElement): Range | null {
  const a = textsOf(first)[0];
  const z = textsOf(last).at(-1);
  if (!a || !z) return null;
  const r = document.createRange();
  r.setStart(a, a.data.length - a.data.trimStart().length);
  r.setEnd(z, z.data.trimEnd().length);
  return r;
}

/** What VoiceOver is told he selected: the words of `first` through `last`, a covered cell as covered, not its answer. */
export function said(first: HTMLElement, last: HTMLElement): string {
  const r = textRange(first, last);
  if (!r) return "";
  const top = r.commonAncestorContainer;
  const walker = document.createTreeWalker(top, NodeFilter.SHOW_TEXT);
  let words = "";
  let was: Element | null | undefined;
  for (let n = top.nodeType === Node.TEXT_NODE ? top : walker.nextNode(); n; n = walker.nextNode()) {
    if (!r.intersectsNode(n)) continue;
    const block = n.parentElement!.closest(BLOCKS);
    const covered = block?.closest(".covered");
    if (block !== was) words += covered ? " Covered" : " ";
    was = block;
    if (!covered) words += (n as Text).data.slice(n === r.startContainer ? r.startOffset : 0, n === r.endContainer ? r.endOffset : undefined);
  }
  return words.replace(/\s+/g, " ").trim();
}

const cellOf = (el: Element) => el.closest<HTMLTableCellElement>("td, th");

/** The part of a table's own box `cell` can be seen in: under its header row and past its first column, which stay put (D305). */
function roomFor(cell: HTMLTableCellElement, table: HTMLTableElement) {
  const box = table.getBoundingClientRect();
  const head = table.tHead?.rows[0]?.cells[0], first = cell.parentElement!.firstElementChild!;
  // The first column stays at the side a line starts from.
  const ltr = getComputedStyle(table).direction !== "rtl", pinned = first !== cell ? first.getBoundingClientRect() : null;
  return {
    top: head && !table.tHead!.contains(cell) ? head.getBoundingClientRect().bottom : box.top,
    left: pinned && ltr ? pinned.right : box.left,
    right: pinned && !ltr ? pinned.left : box.left + table.clientWidth,
    bottom: box.top + table.clientHeight,
  };
}

/** Whether the table `block` is a cell of shows any of it, the table scrolled in its own box. Any other block: yes. */
export function shown(block: HTMLElement): boolean {
  const cell = cellOf(block), table = cell?.closest("table");
  if (!cell || !table) return true;
  const at = cell.getBoundingClientRect(), room = roomFor(cell, table);
  // A first column as wide as the box leaves the rest no room wherever it scrolls: nothing he did hid them.
  const wide = room.left >= room.right || (at.right > room.left && at.left < room.right);
  return wide && (room.top >= room.bottom || (at.bottom > room.top && at.top < room.bottom));
}

/** Scrolls a table that scrolls in its own box just enough to show the cell `block` is in. */
export function showCell(block: HTMLElement) {
  const cell = cellOf(block), table = cell?.closest("table");
  if (!cell || !table) return;
  const at = cell.getBoundingClientRect(), room = roomFor(cell, table);
  const by = (from: number, to: number, min: number, max: number) => (from < min ? from - min : Math.max(0, Math.min(to - max, from - min)));
  table.scrollLeft += by(at.left, at.right, room.left, room.right);
  table.scrollTop += by(at.top, at.bottom, room.top, room.bottom);
}

/** The focus box over blocks `from`…`to`, drawn beside the text like Marks and the section lines; within one row of a
 *  table, over its cells, as far as the table shows them. */
export function FocusBox({ from, to }: { from: HTMLElement; to: HTMLElement }) {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ top: number; left: number; width: number; height: number } | null>(null);
  useLayoutEffect(() => {
    const page = ref.current?.parentElement;
    const article = page?.querySelector<HTMLElement>("article.doc");
    if (!page || !article) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const p = page.getBoundingClientRect();
      const d = article.getBoundingClientRect();
      const a = boxOf(from);
      const z = boxOf(to);
      const one = cellOf(from), other = cellOf(to), table = one?.closest("table");
      if (one && other && table && one.parentElement === other.parentElement) {
        const b = one.getBoundingClientRect(), y = other.getBoundingClientRect(), room = roomFor(one, table);
        const left = Math.max(Math.min(b.left, y.left), room.left), right = Math.min(Math.max(b.right, y.right), room.right);
        const top = Math.max(b.top, room.top), bottom = Math.min(b.bottom, room.bottom);
        return setBox(right > left && bottom > top ? { top: top - p.top, left: left - p.left, width: right - left, height: bottom - top } : null);
      }
      const top = Math.min(a.top, z.top);
      // A little outside the text on every side, so the box frames it instead of touching it.
      setBox({ top: top - p.top - 4, left: d.left - p.left - 10, width: d.width + 20, height: Math.max(a.bottom, z.bottom) - top + 8 });
    };
    measure();
    const ro = new ResizeObserver(() => (frame ||= requestAnimationFrame(measure)));
    ro.observe(article);
    // A slab parked or laid out again (slabs.ts) moves the blocks without resizing the article.
    const moved = () => (frame ||= requestAnimationFrame(measure));
    article.addEventListener("slabs", moved);
    // A table scrolled in its own box moves its cells.
    article.addEventListener("scroll", moved, { capture: true, passive: true });
    return () => {
      article.removeEventListener("scroll", moved, true);
      article.removeEventListener("slabs", moved);
      ro.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [from, to]);
  return <div className="focus-box" ref={ref} aria-hidden="true" style={box ? { top: box.top, left: box.left, width: box.width, height: box.height } : { display: "none" }} />;
}
