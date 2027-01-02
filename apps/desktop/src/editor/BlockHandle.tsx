import type { EditorView } from "@milkdown/kit/prose/view";
import type { Transaction } from "@milkdown/kit/prose/state";
import { useEffect, useRef, useState, type RefObject } from "react";
import { resizeDrag } from "../drag";
import { DotsSix } from "../icons";
import { label, useKeymap } from "../keys";
import { MoreButton, WithMenu, type MenuAction } from "../Menu";
import { blockMenu } from "./block-menu";
import { folded } from "./blocksel";
import { blockAt, BlockSelection, gaps, moveBy, moveTo, selectBlocks, selectedBlock, type Block, type Gap } from "./blockops";

type Line = { x: number; y: number; w: number };
export type Spot = { gap: Gap; y: number; left: number; right: number };

/** Notion's ⋮⋮ beside the block under the pointer, a line in a toggle or under a list item too: drag it to move the
 *  block (a line shows where it lands, in a toggle's body or under an item as it reaches right; held near the pane's
 *  edge the note scrolls; ⌥ as it drops leaves a copy; Esc cancels), click it or right-click it for the block's menu (Turn into, Color, Duplicate, Move,
 *  Delete). A click selects the block; ⇧-click takes in the blocks up to it; on a selected block, the
 *  drag and the menu act on all of them. Each action is one editor step, so ⌘Z takes it back. Not
 *  on the phone: no pointer to hover. */
export function BlockHandle({ view, host, replacePicture }: { replacePicture: (pos: number) => void; view: () => EditorView | undefined; host: RefObject<HTMLElement | null> }) {
  const keys = useKeymap();
  const viewNow = useRef(view);
  viewNow.current = view;
  /** The block the handle is on, by the position it starts at, and where the handle sits. */
  const [at, setAt] = useState<{ from: number; handle: { x: number; y: number } } | null>(null);
  const [open, setOpen] = useState(false);
  const [line, setLine] = useState<Line | null>(null);
  const busy = useRef(false); // a drag or an open menu keeps the handle where it is
  busy.current = open || line !== null;

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const move = (e: MouseEvent) => {
      const v = viewNow.current();
      if (!v || busy.current || dragging.current) return;
      const r = v.dom.getBoundingClientRect();
      if (e.clientY < r.top || e.clientY > r.bottom) return setAt(null);
      // The block on the pointer's line, read at least halfway across: left of the text (a list's bullets, the
      // gutter on the way to the handle) the editor answers with the list's first item, so the handle jumped there.
      const hit = v.posAtCoords({ left: Math.min(Math.max(e.clientX, r.left + r.width / 2), r.right - 1), top: e.clientY });
      const b = hit && blockAt(v.state.doc, hit.pos);
      setAt(b ? place(v, el, b) : null);
    };
    const leave = () => !busy.current && !dragging.current && setAt(null);
    el.addEventListener("mousemove", move);
    el.addEventListener("mouseleave", leave);
    return () => {
      el.removeEventListener("mousemove", move);
      el.removeEventListener("mouseleave", leave);
    };
  }, [host]);

  // A drag: press on the handle, move past 4 px, release over a gap. A press that never moved is a click.
  const dragging = useRef(false);
  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    const v = view();
    const el = host.current;
    if (e.button !== 0 || !v || !el || !at) return;
    e.preventDefault(); // the menu opens on the click, not the press
    if (e.shiftKey && v.state.selection instanceof BlockSelection) {
      v.dispatch(v.state.tr.setSelection(selectBlocks(v.state.doc, v.state.selection.a, at.from) ?? v.state.selection));
      return v.focus();
    }
    pickHandle(v);
    const b = selectedBlock(v.state);
    if (!b) return;
    const start = { x: e.clientX, y: e.clientY };
    let spots: Spot[] | null = null;
    let to: Spot | null = null;
    let last = start;
    const measure = () => (spots = gaps(v.state.doc, b).flatMap((g) => spot(v, g) ?? []));
    const show = () => {
      const h = el.getBoundingClientRect();
      to = spots && nearest(spots, last.x, last.y);
      setLine(to ? { x: to.left - h.left, y: to.y - h.top - 1, w: to.right - to.left } : null);
    };
    // Held near the top or bottom of the pane, the note scrolls under the block, faster nearer the edge (Notion).
    const pane = scroller(v.dom);
    let frame = 0, then = 0, owed = 0;
    const edge = (now: number) => {
      // So many pixels a 60th of a second, whatever the screen's rate; what is under a pixel waits for the next frame.
      const sixtieths = then ? Math.min(3, (now - then) * 0.06) : 1;
      frame = then = 0;
      if (!dragging.current || !pane) return;
      const r = pane.getBoundingClientRect();
      const top = Math.max(r.top, 0), bottom = Math.min(r.bottom, window.innerHeight);
      const by = last.y < top + EDGE ? -(top + EDGE - last.y) : last.y > bottom - EDGE ? last.y - (bottom - EDGE) : 0;
      if (!by) return void (owed = 0);
      then = now;
      owed += Math.sign(by) * Math.min(24, Math.ceil(Math.abs(by) / 3)) * sixtieths;
      const px = Math.trunc(owed);
      owed -= px;
      const was = pane.scrollTop;
      pane.scrollTop += px;
      if (pane.scrollTop !== was) (measure(), show());
      frame = requestAnimationFrame(edge);
    };
    const onMove = (m: PointerEvent) => {
      last = { x: m.clientX, y: m.clientY };
      if (!spots) {
        if (Math.hypot(m.clientX - start.x, m.clientY - start.y) < 4) return;
        dragging.current = true;
        measure();
      }
      show();
      if (!frame) frame = requestAnimationFrame(edge);
    };
    const end = (up: PointerEvent | null) => {
      const was = dragging.current;
      dragging.current = false;
      cancelAnimationFrame(frame);
      setLine(null);
      if (!was) return void (up ? setOpen(true) : v.focus());
      if (up && to) {
        // ⌥ held as it drops leaves a copy there, the block where it was (Notion's ⌥-drag).
        v.dispatch(moveTo(v.state, b, to.gap, up.altKey));
        v.focus();
      }
      setAt(null);
    };
    resizeDrag(e, { move: onMove, end });
  };

  const actions = (): MenuAction[] => {
    const v = view();
    if (!v || !at) return [];
    const run = (make: (b: Block) => Transaction | null) => () => {
      const now = selectedBlock(v.state);
      const tr = now && make(now);
      if (tr) v.dispatch(tr);
      v.focus();
      setAt(null);
    };
    return blockMenu(v, {
      replacePicture,
      duplicateHint: label(keys["block-duplicate"]),
      after: () => setAt(null),
      move: [
        { id: "up", label: "Move up", hint: label(keys["block-up"]), run: run((x) => moveBy(v.state, x, -1)) },
        { id: "down", label: "Move down", hint: label(keys["block-down"]), run: run((x) => moveBy(v.state, x, 1)) },
      ],
    });
  };

  /** The handle's block becomes the selection, unless it is one of the selected blocks already. */
  const pickHandle = (v: EditorView) => {
    const s = v.state.selection;
    if (!at || (s instanceof BlockSelection && at.from >= s.from && at.from < s.to)) return;
    const sel = selectBlocks(v.state.doc, at.from, at.from);
    if (sel) v.dispatch(v.state.tr.setSelection(sel));
  };

  if (!at) return null;
  return (
    <>
      {line && <div className="block-drop" style={{ left: line.x, top: line.y, width: line.w }} />}
      <div
        className="block-handle"
        style={{ left: at.handle.x, top: at.handle.y }}
        onContextMenuCapture={() => {
          const v = view();
          if (v) pickHandle(v);
        }}
      >
        <WithMenu actions={actions} keepFocus>
          <MoreButton
            label="Block actions"
            className={`block-grip${open ? " on" : ""}`}
            icon={<DotsSix size={16} aria-hidden="true" />}
            hint={<>Drag to move<br />Click for the menu</>}
            align="start"
            keepFocus
            actions={actions}
            open={open}
            onOpenChange={(o) => {
              setOpen(o);
              if (o) return;
              setAt(null);
              view()?.focus(); // the blocks stay selected, for the keys
            }}
            onPointerDown={onPointerDown}
          />
        </WithMenu>
      </div>
    </>
  );
}

/** Where the handle sits for a block: left of its bullet or text, centred on its first line. */
function place(v: EditorView, host: HTMLElement, b: Block) {
  const h = host.getBoundingClientRect();
  const own = v.nodeDOM(b.from) as HTMLElement | null;
  // An item's handle sits left of its bullet, which is drawn in its list's padding.
  const edge = (b.item ? (v.nodeDOM(v.state.doc.resolve(b.from).before()) as HTMLElement | null) : own) ?? own;
  if (!own?.getBoundingClientRect || !edge?.getBoundingClientRect) return null;
  const r = own.getBoundingClientRect();
  let first = b.node.isTextblock ? b.from + 1 : -1;
  if (first < 0)
    b.node.descendants((n, p) => {
      if (first < 0 && n.isTextblock && n.content.size) first = b.from + 1 + p + 1;
      return first < 0;
    });
  const c = first >= 0 ? v.coordsAtPos(first) : { top: r.top, bottom: r.top + 24 };
  return {
    from: b.from,
    handle: { x: edge.getBoundingClientRect().left - h.left - 28, y: (c.top + c.bottom) / 2 - h.top - 12 },
  };
}

/** How near the pane's top or bottom a drag must be held to scroll it. */
const EDGE = 48;

/** The note's scrolling pane: the nearest box around it that scrolls. */
function scroller(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY;
    if ((o === "auto" || o === "scroll") && p.scrollHeight > p.clientHeight) return p;
  }
  return (document.scrollingElement as HTMLElement | null) ?? null;
}

/** A gap's line: halfway between the blocks on either side, as wide as the list, body or note it is in; null where a
 *  block beside it has no box to measure or is folded away. */
export function spot(v: EditorView, gap: Gap): Spot | null {
  const $p = v.state.doc.resolve(gap.pos);
  const rect = (pos: number) => {
    const el = v.nodeDOM(pos) as HTMLElement | null;
    return el?.getBoundingClientRect ? el.getBoundingClientRect() : null;
  };
  // Nowhere in a closed toggle's body: its lines are out of sight (and measure nothing).
  if (($p.nodeBefore && folded(v, gap.pos - $p.nodeBefore.nodeSize)) || ($p.nodeAfter && folded(v, gap.pos))) return null;
  const before = $p.nodeBefore ? rect(gap.pos - $p.nodeBefore.nodeSize) : null;
  const after = $p.nodeAfter ? rect(gap.pos) : null;
  if (!before && !after) return null;
  const y = before && after ? (before.bottom + after.top) / 2 : before ? before.bottom + 3 : after!.top - 3;
  const outer = v.dom.getBoundingClientRect();
  const left = $p.depth === 0 ? outer.left : (after ?? before)!.left;
  return { gap, y, left, right: outer.right };
}

/** The gap nearest the pointer; of gaps at about the same height, the deepest one left of the pointer
 *  (Notion's indent by moving right). */
export function nearest(spots: Spot[], x: number, y: number): Spot | null {
  if (!spots.length) return null;
  const best = Math.min(...spots.map((s) => Math.abs(s.y - y)));
  const close = spots.filter((s) => Math.abs(s.y - y) <= best + 8);
  const under = close.filter((s) => s.left <= x);
  return (under.length ? under : close).reduce((a, s) => (s.left > a.left ? s : a));
}
