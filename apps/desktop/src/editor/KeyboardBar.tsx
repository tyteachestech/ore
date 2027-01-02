import { BAR_OPEN } from "../keys";
import { NodeSelection, Selection } from "@milkdown/kit/prose/state";
import type { EditorView } from "@milkdown/kit/prose/view";
import { useEffect, useReducer, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Check, DotsSix, Image, Keyboard, LinkSimple, ListBullets, Plus, Square, Table, TextT } from "../icons";
import { MoreButton, type MenuAction } from "../Menu";
import { blockMenu } from "./block-menu";
import { BlockSelection, moveBy, selectBlocks, selectedBlock } from "./blockops";
import { canEdit, caretCell, editTable, sizeOf, type TableEdit } from "./tables";
import { beforeDeletes, colMore, rowMore } from "./table-menu";
import { barAction, barState, type BarAction } from "./kbbar";
import type { LinkTarget } from "./NoteEditor";
import { SelectionBar } from "./SelectionBar";

const BUTTONS: { a: BarAction; label: string; icon: ReactNode }[] = [
  { a: "block", label: "Add a block", icon: <Plus size={16} weight="bold" /> },
  { a: "todo", label: "To-do", icon: <Square size={16} /> },
  { a: "bullet", label: "Bulleted list", icon: <ListBullets size={16} /> },
  { a: "heading", label: "Heading", icon: <TextT size={16} /> },
  { a: "link", label: "Link to a source or skill", icon: <LinkSimple size={16} /> },
  { a: "indent", label: "Indent", icon: <ArrowRight size={16} /> },
  { a: "outdent", label: "Outdent", icon: <ArrowLeft size={16} /> },
];

/** A table's edits on the phone, where there are no grips to hover (TableControls on the Mac). */
const TABLE: [TableEdit, string][] = [
  ["row-above", "Insert row above"], ["row-below", "Insert row below"], ["row-up", "Move row up"], ["row-down", "Move row down"], ["row-delete", "Delete row"],
  ["col-left", "Insert column left"], ["col-right", "Insert column right"], ["col-move-left", "Move column left"], ["col-move-right", "Move column right"], ["col-delete", "Delete column"],
];

/** Fades the bar's right edge while more buttons sit past it. */
/** Sent by the note editor (`barWatch`) after its selection or text changes (F52). */
export const EDITOR_UPDATE = "ore:editor-update";

const more = (el: HTMLElement | null) => void el?.toggleAttribute("data-more", el.scrollLeft + el.clientWidth < el.scrollWidth - 1);

/** The iPhone's bar over the keyboard while he writes a note (Notion, Bear): + opens the / menu,
 *  then to-do, bullet, heading, [[ link, a picture, indent and outdent, and a key that puts the keyboard away.
 *  Indent and outdent show only in a list, where they do something. In a table, the table's edits take the place of the block kinds. A tap keeps the keyboard up (no blur), and
 *  acts as one editor step. Over selected text it is the format bar. Move (from ⋮⋮) picks the block up: the bar
 *  becomes ↑ ↓ Done, one step a tap (D235). */
export function KeyboardBar({ view, targets, onPicture, replacePicture }: { replacePicture: (pos: number) => void; view: () => EditorView | undefined; targets: LinkTarget[]; onPicture: () => void }) {
  const [on, setOn] = useState(false);
  // The block menu takes focus from the note while open; the bar stays under it.
  const [menu, setMenu] = useState(false);
  const [moving, setMoving] = useState(false);
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    // After the editor has read the change: its own selectionchange handler may run after this one.
    const check = () =>
      setTimeout(() => {
        const v = view();
        // A menu of the format bar (Turn into's sheet, a link field, the colours) takes the focus from the note: the
        // bar stays under it, as the Mac's does, or the menu went with its bar the moment it opened (F1370).
        const inMenu = !!document.activeElement?.closest(".sel-pop, .action-sheet");
        setOn((was) => !!v && (v.hasFocus() || (was && inMenu)));
        redraw();
      });
    document.addEventListener("focusin", check);
    document.addEventListener("focusout", check);
    document.addEventListener("selectionchange", check);
    document.addEventListener(EDITOR_UPDATE, check);
    return () => {
      document.removeEventListener(EDITOR_UPDATE, check);
      document.removeEventListener("focusin", check);
      document.removeEventListener("focusout", check);
      document.removeEventListener("selectionchange", check);
    };
  }, [view]);
  const v = view();
  const open = (on || menu) && !!v;
  useEffect(() => void (open && document.dispatchEvent(new Event(BAR_OPEN))), [open]);
  // A tap into the text, or leaving the note, puts the block down: ↑ ↓ never carry another one.
  const carrying = moving && !!v && v.hasFocus() && v.state.selection instanceof BlockSelection;
  if (moving && !carrying) queueMicrotask(() => setMoving(false));
  if (!open) return null;
  if (carrying) {
    const step = (dir: -1 | 1) => {
      const b = selectedBlock(v.state);
      const tr = b && moveBy(v.state, b, dir);
      if (tr) v.dispatch(tr);
      redraw();
    };
    const done = () => {
      setMoving(false);
      // The caret goes back into the block it moved, at its start, so he types on.
      const s = v.state.selection;
      v.dispatch(v.state.tr.setSelection(Selection.near(v.state.doc.resolve(s.from + 1))));
      v.focus();
    };
    const b = selectedBlock(v.state);
    return createPortal(
      <div className="kb-bar moving" role="toolbar" aria-label="Move block" onMouseDown={(e) => e.preventDefault()}>
        <button className="kb-btn" aria-label="Move up" disabled={!b || !moveBy(v.state, b, -1)} onMouseDown={(e) => e.preventDefault()} onClick={() => step(-1)}>
          <ArrowUp size={16} />
        </button>
        <button className="kb-btn" aria-label="Move down" disabled={!b || !moveBy(v.state, b, 1)} onMouseDown={(e) => e.preventDefault()} onClick={() => step(1)}>
          <ArrowDown size={16} />
        </button>
        <button className="kb-btn" aria-label="Done moving" onMouseDown={(e) => e.preventDefault()} onClick={done}>
          <Check size={16} />
        </button>
      </div>,
      document.body,
    );
  }
  // Selected text gets the Mac's format bar here instead, one tap per mark or colour (Notion's iOS app).
  const { from, to, empty } = v.state.selection;
  // A tapped diagram or picture (a NodeSelection) is no text to format; picked-up blocks get the block bar.
  if (!empty && !(v.state.selection instanceof BlockSelection) && !(v.state.selection instanceof NodeSelection))
    return createPortal(
      <div className="kb-bar" onMouseDown={(e) => e.preventDefault()}>
        <SelectionBar key={`${from}-${to}`} view={view} sel={{ from, to, x: 0, y: 0 }} targets={targets} onDone={redraw} docked />
      </div>,
      document.body,
    );
  const s = barState(v.state);
  // The ⋮⋮ menu of the Mac, for the caret's block: a finger can't drag inside text iOS selects on a long-press.
  const blockActions = (): MenuAction[] =>
    blockMenu(v, {
      replacePicture,
      move: [
        {
          id: "move",
          label: "Move",
          run: () => {
            // Picked up whole (the Mac's ⋮⋮ selection): typing can't change it, and ↑ ↓ carry it.
            const b = selectedBlock(v.state);
            const sel = b && selectBlocks(v.state.doc, b.from, b.from);
            if (sel) v.dispatch(v.state.tr.setSelection(sel).scrollIntoView());
            setMoving(true);
            v.focus();
          },
        },
      ],
    });
  const cell = caretCell(v.state);
  const tableActions = (): MenuAction[] => {
    const c = caretCell(v.state);
    if (!c) return [];
    const { rows, cols } = sizeOf(v.state, c.table);
    const act: Parameters<typeof rowMore>[0] = (make) => () => {
      const now = caretCell(v.state);
      const tr = now && make(v.state, now);
      if (tr) v.dispatch(tr);
      v.focus();
    };
    const list = TABLE.filter(([e]) => canEdit(rows, cols, c.row, c.col, e)).map(([e, label]) => ({
      id: e,
      label,
      danger: e.endsWith("delete"),
      divider: e === "col-left" || e.endsWith("delete"),
      run: () => {
        const now = caretCell(v.state);
        const tr = now && editTable(v.state, now.table, now.row, now.col, e);
        if (tr) v.dispatch(tr);
        v.focus();
      },
    }));
    const col = list.findIndex((x) => x.id === "col-left");
    return [...beforeDeletes(list.slice(0, col), rowMore(act, "Duplicate row")), ...beforeDeletes(list.slice(col), colMore(v.state, c, act, "Duplicate column"))];
  };
  const active = (a: BarAction) => (a === "todo" && s.on === "todo") || (a === "bullet" && s.on === "bullet") || (a === "heading" && s.on === "h2");
  const tap = (a: BarAction) => {
    const tr = barAction(v.state, a);
    if (tr) v.dispatch(tr.scrollIntoView());
    redraw();
  };
  return createPortal(
    <div className="kb-bar" role="toolbar" aria-label="Note blocks" onMouseDown={(e) => e.preventDefault()}>
      {/* Wider than a phone in a list: the rest scrolls under a fade, and Hide stays put at the right (Notion). */}
      <div className="kb-scroll" ref={(el) => more(el)} onScroll={(e) => more(e.currentTarget)}>
      {(cell ? BUTTONS.filter((b) => b.a === "link") : BUTTONS.filter((b) => b.a === "outdent" ? s.outdent : b.a !== "indent" || s.inList)).map((b) => (
        <button
          key={b.a}
          className={`kb-btn${active(b.a) ? " on" : ""}`}
          aria-label={b.label}
          aria-pressed={b.a === "todo" || b.a === "bullet" || b.a === "heading" ? active(b.a) : undefined}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => tap(b.a)}
        >
          {b.icon}
        </button>
      ))}
      {cell && (
        <MoreButton
          label="Table actions"
          className="kb-btn"
          icon={<Table size={16} aria-hidden="true" />}
          keepFocus
          actions={tableActions}
          open={menu}
          onOpenChange={(o) => {
            setMenu(o);
            if (!o) v.focus();
          }}
        />
      )}
      {/* iOS's own sheet: Photo Library, Take Photo or Choose File. */}
      <button className="kb-btn" aria-label="Add a picture" onMouseDown={(e) => e.preventDefault()} onClick={onPicture}>
        <Image size={16} />
      </button>
      {!cell && <MoreButton
        label="Block actions"
        className="kb-btn"
        icon={<DotsSix size={16} aria-hidden="true" />}
        keepFocus
        actions={blockActions}
        open={menu}
        onOpenChange={(o) => {
          setMenu(o);
          if (!o) v.focus();
        }}
      />}
      </div>
      <button className="kb-btn kb-hide" aria-label="Hide the keyboard" onMouseDown={(e) => e.preventDefault()} onClick={() => v.dom.blur()}>
        <Keyboard size={16} />
      </button>
    </div>,
    document.body,
  );
}
