import { Plugin, PluginKey, Selection, TextSelection, type EditorState } from "@milkdown/kit/prose/state";
import type { EditorView } from "@milkdown/kit/prose/view";
import { $prose } from "@milkdown/kit/utils";
import { blocksOf, BlockSelection, selectBlocks, type Block } from "./blockops";
import { folded } from "./blocksel";
import { besideAt, crossing, drawBox } from "../marquee";

// Notion's drag to select blocks (D188). A drag that starts beside the note (its gutter, the space
// around its blocks) draws a box and selects every block it passes; a drag that starts in a block's
// text selects text until it reaches another block, then selects whole blocks instead.

const mine = new PluginKey("drag-sel");
/** What a press on is never the start of a drag over blocks: controls, and a diagram (a drag pans it). */
const OWN = 'button, input, textarea, select, img, [contenteditable="false"], [role="button"], [role="menu"], [role="dialog"], .block-handle, .sel-bar';

type Span = { block: Block; top: number; bottom: number };

/** Each block and the height it takes on screen; a list item's own lines, not the items under it. */
function spans(view: EditorView): Span[] {
  return blocksOf(view.state.doc).flatMap((block) => {
    const el = view.nodeDOM(block.from) as HTMLElement | null;
    if (!el?.getBoundingClientRect || folded(view, block.from)) return [];
    const r = el.getBoundingClientRect();
    const under = block.item ? el.querySelector(":scope > ul, :scope > ol") : null;
    return [{ block, top: r.top, bottom: under ? under.getBoundingClientRect().top : r.bottom }];
  });
}

/** The blocks between two heights, selected from the one at `y0` to the one at `y1`; null when none are. */
function between(state: EditorState, all: Span[], y0: number, y1: number): BlockSelection | null {
  const hit = crossing(all, y0, y1);
  if (!hit.length) return null;
  const [a, h] = y0 <= y1 ? [hit[0]!, hit.at(-1)!] : [hit.at(-1)!, hit[0]!];
  return selectBlocks(state.doc, a.block.from, h.block.from);
}

export const dragSelPlugin = $prose(() => {
  /** A drag has selected blocks: the text selection the browser keeps dragging under it is not taken. */
  let held = false;
  return new Plugin({
    filterTransaction: (tr) => !held || !tr.selectionSet || tr.docChanged || tr.getMeta(mine) === true,
    view: (view) => {
      const host = () => (view.dom.closest(".note-editor") as HTMLElement | null) ?? (view.dom as HTMLElement);
      let drag: { x: number; y: number; from: number; text: boolean; page: boolean; on: boolean; box: HTMLElement | null } | null = null;

      const select = (y: number) => {
        if (!drag) return;
        // A note of one empty line has no block worth selecting: a press beside it that wobbles a few
        // pixels (a trackpad click) boxed the line, with no caret and typing ignored (F2269).
        const { doc } = view.state;
        if (doc.childCount === 1 && doc.firstChild!.isTextblock && !doc.firstChild!.content.size) return;
        const y0 = host().getBoundingClientRect().top + drag.from;
        // A few pixels into the next block before it counts, so a wobble along one line stays text.
        const sel = between(view.state, spans(view), y0, drag.text ? y - Math.sign(y - y0) * 4 : y);
        if (drag.text && !drag.on && (!sel || sel.a === sel.h)) return;
        if (!drag.on) {
          drag.on = held = true;
          host().classList.add("block-dragging");
          if (!view.hasFocus()) view.focus();
        }
        if (sel && !sel.eq(view.state.selection)) view.dispatch(view.state.tr.setSelection(sel).setMeta(mine, true));
      };

      const down = (e: MouseEvent) => {
        held = false;
        const t = e.target as HTMLElement | null;
        if (e.button !== 0 || e.shiftKey || e.metaKey || e.ctrlKey || e.altKey || !t?.closest || t.closest(OWN) || !view.editable) return;
        const h = host();
        const r = h.getBoundingClientRect();
        const text = view.dom.contains(t) && t !== view.dom;
        // Beside the note: the note's own empty space, or the bare column around it (never another part of the page).
        const beside = !text && (h.contains(t) || besideAt(e, t, h));
        if (!text && !beside) return;
        // `page`: on the bare page around the note, not on something of the note's own (a menu, a grip).
        drag = { x: e.clientX, y: e.clientY, from: e.clientY - r.top, text, page: !text && (t === h || !h.contains(t)), on: false, box: null };
      };

      const move = (e: MouseEvent) => {
        if (!drag) return;
        if (!(e.buttons & 1)) return up();
        if (!drag.on && !drag.text && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 4) return;
        select(e.clientY);
        if (drag.text || !drag.on) return;
        // The box he is dragging, from where he pressed (it moves with the note when it scrolls).
        const h = host();
        const r = h.getBoundingClientRect();
        drag.box = drawBox(drag.box, h, drag.x - r.left, drag.from, e.clientX - r.left, e.clientY - r.top);
        window.getSelection()?.removeAllRanges(); // words of the page around the note don't select with it
      };

      /** A click beside a line, in the page around the note: the caret goes to that line's near end, as in
       *  Notion (it went nowhere, and the note lost the keys). Under the last line it goes to the note's end. */
      const caretBeside = (e: MouseEvent) => {
        const all = spans(view);
        const at = all.find((s) => e.clientY < s.bottom) ?? null;
        const r = view.dom.getBoundingClientRect();
        const hit = at && view.posAtCoords({ left: Math.min(Math.max(e.clientX, r.left + 1), r.right - 1), top: Math.min(Math.max(e.clientY, at.top + 1), at.bottom - 1) });
        const sel = hit ? TextSelection.near(view.state.doc.resolve(hit.pos)) : Selection.atEnd(view.state.doc);
        view.dispatch(view.state.tr.setSelection(sel).setMeta(mine, true));
        view.focus();
      };

      const up = (e?: MouseEvent) => {
        if (drag?.page && !drag.on && e && e.button === 0 && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 4) caretBeside(e);
        drag?.box?.remove();
        host().classList.remove("block-dragging");
        drag = null;
      };
      // Any key or press after the drag lets the editor's own selection through again.
      const release = () => void (held = false);

      window.addEventListener("mousedown", down, true);
      window.addEventListener("mousemove", move);
      window.addEventListener("mouseup", up);
      window.addEventListener("keydown", release, true);
      window.addEventListener("pointerdown", release, true);
      return {
        destroy: () => {
          up();
          window.removeEventListener("mousedown", down, true);
          window.removeEventListener("mousemove", move);
          window.removeEventListener("mouseup", up);
          window.removeEventListener("keydown", release, true);
          window.removeEventListener("pointerdown", release, true);
        },
      };
    },
  });
});
