import type { EditorView } from "@milkdown/kit/prose/view";
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { resizeDrag } from "../drag";
import { Hint } from "../Hint";
import { DotsSix, Plus } from "../icons";
import { MoreButton, WithMenu, type MenuAction } from "../Menu";
import type { EditorState, Transaction } from "@milkdown/kit/prose/state";
import { beforeDeletes, colMore, rowMore } from "./table-menu";
import { canEdit, editTable, moveLine, sizeOf, type TableEdit } from "./tables";

/** The table under the pointer, the cell it is on, and where the controls sit (in the note's box). */
type At = {
  table: number;
  row: number;
  col: number;
  rows: number;
  cols: number;
  rowGrip: { x: number; y: number } | null;
  colGrip: { x: number; y: number } | null;
  addRow: { x: number; y: number; w: number };
  addCol: { x: number; y: number; h: number } | null;
};

/** Notion's table controls, on the table under the pointer: a grip on the row's left edge and one on
 *  the column's top edge open their menus (insert, move, delete), and the + under and right of the
 *  table add a row or a column at the end. Each is one editor step, so ⌘Z takes it back. The header
 *  row has no grip: it stays on top. Not on the phone: no pointer to hover. */
export function TableControls({ view, host, menu }: { view: () => EditorView | undefined; host: RefObject<HTMLElement | null>; /** Set to what a right-click on a cell offers: its row's and its column's actions, named for each (Notion). */ menu?: { current: (cell: HTMLElement) => MenuAction[] } }) {
  const [at, setAt] = useState<At | null>(null);
  const [open, setOpen] = useState<"row" | "col" | null>(null);
  /** Where a dragged row or column would land: a line between two of them (BlockHandle's drop line). */
  const [line, setLine] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const dragging = useRef(false);
  const busy = useRef(false);
  busy.current = open !== null || dragging.current;
  const viewNow = useRef(view);
  viewNow.current = view;
  const now = useRef(at);
  now.current = at;

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const move = (e: MouseEvent) => {
      const v = viewNow.current();
      const t = e.target as HTMLElement;
      if (!v || busy.current || t.closest?.(".table-ctl")) return;
      const cell = t.closest?.("td, th") as HTMLTableCellElement | null;
      if (cell && v.dom.contains(cell)) return setAt(spot(v, el, cell));
      // The room around the table, where its + sit, keeps the controls.
      if (!t.closest?.(".note-table")) setAt(null);
    };
    const leave = () => !busy.current && setAt(null);
    // Scrolling the table sideways moves its cells under the controls.
    const scroll = () => {
      const v = viewNow.current();
      const a = now.current;
      if (v && a && !busy.current) setAt(again(v, el, a));
    };
    el.addEventListener("mousemove", move);
    el.addEventListener("mouseleave", leave);
    el.addEventListener("scroll", scroll, true);
    return () => {
      el.removeEventListener("mousemove", move);
      el.removeEventListener("mouseleave", leave);
      el.removeEventListener("scroll", scroll, true);
    };
  }, [host]);
  // The table grows under them too: a diagram in a row he moved is drawn a moment later, a cell he types in wraps.
  const table = at?.table;
  useEffect(() => {
    const v = viewNow.current();
    const el = host.current;
    const wrap = table !== undefined && v && tableAt(v, table) ? (v.nodeDOM(table) as HTMLElement | null) : null;
    const grid = wrap?.querySelector("table");
    if (!v || !el || !grid) return;
    const seen = new ResizeObserver(() => now.current && !busy.current && setAt(again(v, el, now.current)));
    seen.observe(grid);
    return () => seen.disconnect();
  }, [host, table]);

  const run = (edit: TableEdit, a: At, row = a.row, col = a.col) => () => {
    const v = view();
    const el = host.current;
    // The controls can outlive their table until the pointer moves: a press on one then lets go of them.
    if (v && !tableAt(v, a.table)) return setAt(null);
    const tr = v && editTable(v.state, a.table, row, col, edit);
    if (!v || !el || !tr) return;
    v.dispatch(tr);
    v.focus();
    // The controls stay on the table, so the + adds a run of rows (Notion).
    requestAnimationFrame(() => setAt(again(v, el, a)));
  };
  /** An action that makes its own editor step on the table under the pointer. */
  const act = (a: At) => (make: (s: EditorState, c: At) => Transaction | null) => () => {
    const v = view();
    const el = host.current;
    if (v && !tableAt(v, a.table)) return setAt(null);
    const tr = v && make(v.state, a);
    if (tr) v.dispatch(tr);
    v?.focus();
    if (v && el) requestAnimationFrame(() => setAt(again(v, el, a)));
  };
  const cols = (a: At, label: string) => {
    const v = view();
    return v && tableAt(v, a.table) ? colMore(v.state, a, act(a), label) : [];
  };
  const actions = (a: At, list: [TableEdit, string][]): MenuAction[] =>
    list.filter(([e]) => canEdit(a.rows, a.cols, a.row, a.col, e)).map(([e, label]) => ({ id: e, label, run: run(e, a), danger: e.endsWith("delete"), divider: e.endsWith("delete") }));
  if (menu)
    menu.current = (cell) => {
      const v = view();
      const a = v && host.current && v.dom.contains(cell) ? spot(v, host.current, cell as HTMLTableCellElement) : null;
      if (!a) return [];
      const list = actions(a, [["row-above", "Insert row above"], ["row-below", "Insert row below"], ["col-left", "Insert column left"], ["col-right", "Insert column right"], ["row-up", "Move row up"], ["row-down", "Move row down"], ["col-move-left", "Move column left"], ["col-move-right", "Move column right"], ["row-delete", "Delete row"], ["col-delete", "Delete column"]]);
      // One line before the two deletes, not one before each.
      return beforeDeletes(list, [...rowMore(act(a), "Duplicate row"), ...cols(a, "Duplicate column")]).map((x) => (x.id === "col-delete" && list.some((y) => y.id === "row-delete") ? { ...x, divider: false } : x));
    };
  if (!at) return null;
  const rowActions = () => beforeDeletes(actions(at, [["row-above", "Insert above"], ["row-below", "Insert below"], ["row-up", "Move up"], ["row-down", "Move down"], ["row-delete", "Delete row"]]), rowMore(act(at), "Duplicate"));
  const colActions = () => beforeDeletes(actions(at, [["col-left", "Insert left"], ["col-right", "Insert right"], ["col-move-left", "Move left"], ["col-move-right", "Move right"], ["col-delete", "Delete column"]]), cols(at, "Duplicate"));
  // A drag on a grip moves its row or column (Notion): press, move past 4 px, release where the line
  // shows; Esc cancels. A press that never moved is a click, which opens the menu.
  const onGripDown = (kind: "row" | "col") => (e: ReactPointerEvent<HTMLButtonElement>) => {
    const v = view();
    const el = host.current;
    const a = at;
    if (e.button !== 0 || !v || !el || !a) return;
    e.preventDefault();
    const table = (v.nodeDOM(a.table) as HTMLElement | null)?.querySelector("table");
    if (!table) return;
    const from = kind === "row" ? a.row : a.col;
    const start = { x: e.clientX, y: e.clientY };
    let to = from;
    const h = el.getBoundingClientRect();
    const onMove = (m: PointerEvent) => {
      if (!dragging.current) {
        if (Math.hypot(m.clientX - start.x, m.clientY - start.y) < 4) return;
        dragging.current = true;
      }
      const t = table.getBoundingClientRect();
      if (kind === "row") {
        const rects = [...table.rows].map((r) => r.getBoundingClientRect());
        // The row whose middle the pointer passed; never above the header.
        to = Math.min(Math.max(1, rects.findLastIndex((r) => m.clientY >= r.top)), rects.length - 1);
        const r = rects[to]!;
        const y = to > from ? r.bottom : r.top;
        setLine({ x: t.left - h.left, y: y - h.top - 1, w: t.width, h: 2 });
      } else {
        const rects = [...table.rows[0]!.cells].map((c) => c.getBoundingClientRect());
        to = Math.min(Math.max(0, rects.findLastIndex((c) => m.clientX >= c.left)), rects.length - 1);
        const c = rects[to]!;
        const x = to > from ? c.right : c.left;
        setLine({ x: x - h.left - 1, y: t.top - h.top, w: 2, h: t.height });
      }
    };
    const end = (drop: boolean) => {
      const was = dragging.current;
      dragging.current = false;
      setLine(null);
      if (!was) return void (drop ? setOpen(kind) : v.focus());
      const tr = drop ? moveLine(v.state, a.table, kind, from, to) : null;
      if (tr) v.dispatch(tr);
      v.focus();
      setAt(null);
    };
    resizeDrag(e, { move: onMove, end: (up) => end(!!up) });
  };
  const grip = (kind: "row" | "col", p: { x: number; y: number }, list: () => MenuAction[]) => (
    <div className={`table-ctl table-grip-at ${kind}s`} style={{ left: p.x, top: p.y }}>
      <WithMenu actions={list} keepFocus>
        <MoreButton
          label={kind === "row" ? "Row actions" : "Column actions"}
          className={`table-grip ${kind}s${open === kind ? " on" : ""}`}
          icon={<DotsSix size={14} aria-hidden="true" />}
          hint="Drag to move, click for more"
          align="start"
          keepFocus
          actions={list}
          open={open === kind}
          onPointerDown={onGripDown(kind)}
          onOpenChange={(o) => {
            setOpen(o ? kind : null);
            if (!o) view()?.focus();
          }}
        />
      </WithMenu>
    </div>
  );
  return (
    <>
      {line && <div className="block-drop" style={{ left: line.x, top: line.y, width: line.w, height: line.h }} />}
      {at.rowGrip && grip("row", at.rowGrip, rowActions)}
      {at.colGrip && grip("col", at.colGrip, colActions)}
      <Hint text="Add a row">
        <button className="table-ctl table-add rows" style={{ left: at.addRow.x, top: at.addRow.y, width: at.addRow.w }} aria-label="Add a row" onMouseDown={(e) => e.preventDefault()} onClick={run("row-below", at, at.rows - 1, 0)}>
          <Plus size={12} weight="bold" aria-hidden="true" />
        </button>
      </Hint>
      {at.addCol && (
        <Hint text="Add a column">
          <button className="table-ctl table-add cols" style={{ left: at.addCol.x, top: at.addCol.y, height: at.addCol.h }} aria-label="Add a column" onMouseDown={(e) => e.preventDefault()} onClick={run("col-right", at, 0, at.cols - 1)}>
            <Plus size={12} weight="bold" aria-hidden="true" />
          </button>
        </Hint>
      )}
    </>
  );
}

/** The table a cell is in, by where it starts in the note. */
function tableOf(v: EditorView, cell: HTMLElement): number | null {
  const $p = v.state.doc.resolve(v.posAtDOM(cell, 0));
  for (let d = $p.depth; d > 0; d--) if ($p.node(d).type.spec.tableRole === "table") return $p.before(d);
  return null;
}

function spot(v: EditorView, host: HTMLElement, cell: HTMLTableCellElement): At | null {
  const table = tableOf(v, cell);
  const row = cell.parentElement as HTMLTableRowElement | null;
  return table === null || !row ? null : measure(v, host, table, row.rowIndex, cell.cellIndex);
}

/** Whether a table still starts at `pos`. It may be gone (deleted with the pointer still on it): past the note's
 *  end, `nodeAt` throws (F650). */
const tableAt = (v: EditorView, pos: number) => pos < v.state.doc.content.size && v.state.doc.nodeAt(pos)?.type.spec.tableRole === "table";

/** The same table after an edit or a scroll, on the same cell or the nearest one left. */
function again(v: EditorView, host: HTMLElement, a: At): At | null {
  if (!tableAt(v, a.table)) return null;
  const { rows, cols } = sizeOf(v.state, a.table);
  return measure(v, host, a.table, Math.min(a.row, rows - 1), Math.min(a.col, cols - 1));
}

function measure(v: EditorView, host: HTMLElement, table: number, row: number, col: number): At | null {
  const wrap = v.nodeDOM(table) as HTMLElement | null;
  const el = wrap?.querySelector("table");
  const cell = el?.rows[row]?.cells[col];
  if (!wrap || !el || !cell) return null;
  const h = host.getBoundingClientRect();
  const w = wrap.getBoundingClientRect();
  const t = el.getBoundingClientRect();
  const r = el.rows[row]!.getBoundingClientRect();
  const c = cell.getBoundingClientRect();
  const { rows, cols } = sizeOf(v.state, table);
  // What of the table shows in its scroller: a control for a part scrolled out of sight hides.
  const left = Math.max(t.left, w.left);
  const right = Math.min(t.right, w.right - 18);
  const mid = c.left + c.width / 2;
  return {
    table,
    row,
    col,
    rows,
    cols,
    rowGrip: row > 0 && t.left >= w.left - 1 ? { x: t.left - h.left - 7, y: r.top + r.height / 2 - h.top - 11 } : null,
    colGrip: mid >= w.left && mid <= w.right - 18 ? { x: mid - h.left - 11, y: t.top - h.top - 7 } : null,
    addRow: { x: left - h.left, y: t.bottom - h.top + 3, w: Math.max(right - left, 40) },
    addCol: t.right <= w.right - 16 ? { x: t.right - h.left + 3, y: t.top - h.top, h: t.height } : null,
  };
}
