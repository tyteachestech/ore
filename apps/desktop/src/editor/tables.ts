import { type Command, type EditorState, Plugin, TextSelection, type Transaction } from "@milkdown/kit/prose/state";
import { addColumnAfter, addColumnBefore, addRowAfter, addRowBefore, deleteColumn, deleteRow, goToNextCell, isInTable, moveTableColumn, moveTableRow, TableMap } from "@milkdown/kit/prose/tables";
import { tableSchema } from "@milkdown/kit/preset/gfm";
import { Fragment, type Node as PMNode, Slice } from "@milkdown/kit/prose/model";
import type { EditorView, ViewMutationRecord } from "@milkdown/kit/prose/view";
import { $nodeSchema, $prose, $remark, $view } from "@milkdown/kit/utils";

// Notion's simple tables in a note, saved as GFM tables: rows and columns added and taken out from
// the grips on a row and a column, the + under and beside the table, and Tab in the last cell.

export type TableEdit = "row-above" | "row-below" | "row-up" | "row-down" | "row-delete" | "col-left" | "col-right" | "col-move-left" | "col-move-right" | "col-delete";

/** Each edit: its command, and where the caret goes after it (the cell it made, moved or left beside). */
const EDITS: Record<TableEdit, { run: (table: number, row: number, col: number) => Command; to: (row: number, col: number) => [number, number]; rows?: number; cols?: number }> = {
  "row-above": { run: () => addRowBefore, to: (r, c) => [r, c], rows: 1 },
  "row-below": { run: () => addRowAfter, to: (r, c) => [r + 1, c], rows: 1 },
  "row-up": { run: (pos, r) => moveTableRow({ from: r, to: r - 1, select: false, pos: pos + 1 }), to: (r, c) => [r - 1, c] },
  "row-down": { run: (pos, r) => moveTableRow({ from: r, to: r + 1, select: false, pos: pos + 1 }), to: (r, c) => [r + 1, c] },
  "row-delete": { run: () => deleteRow, to: (r, c) => [r, c], rows: -1 },
  "col-left": { run: () => addColumnBefore, to: (r, c) => [r, c], cols: 1 },
  "col-right": { run: () => addColumnAfter, to: (r, c) => [r, c + 1], cols: 1 },
  "col-move-left": { run: (pos, _, c) => moveTableColumn({ from: c, to: c - 1, select: false, pos: pos + 1 }), to: (r, c) => [r, c - 1] },
  "col-move-right": { run: (pos, _, c) => moveTableColumn({ from: c, to: c + 1, select: false, pos: pos + 1 }), to: (r, c) => [r, c + 1] },
  "col-delete": { run: () => deleteColumn, to: (r, c) => [r, c], cols: -1 },
};

/** Whether the table can take the edit: the header row stays on top, and GFM keeps one row under
 *  it and one column. */
export function canEdit(rows: number, cols: number, row: number, col: number, edit: TableEdit): boolean {
  switch (edit) {
    case "row-above": return row > 0;
    case "row-up": return row > 1;
    case "row-down": return row > 0 && row < rows - 1;
    case "row-delete": return row > 0 && rows > 2;
    case "col-move-left": return col > 0;
    case "col-move-right": return col < cols - 1;
    case "col-delete": return cols > 1;
    default: return true;
  }
}

/** Where the cell at `row`, `col` of the table at `table` starts. */
export function cellAt(state: EditorState, table: number, row: number, col: number): number {
  const node = state.doc.nodeAt(table)!;
  const map = TableMap.get(node);
  return table + 1 + map.map[row * map.width + col]!;
}

/** The table's size, for which edits it allows: the header row, one row under it and the last column stay (GFM). */
export function sizeOf(state: EditorState, table: number) {
  const map = TableMap.get(state.doc.nodeAt(table)!);
  return { rows: map.height, cols: map.width };
}

/** One edit on the cell at `row`, `col`, as one editor step; the caret lands in the cell it made or
 *  moved, or the one beside what it took out. Null for an edit the table can't take. */
export function editTable(state: EditorState, table: number, row: number, col: number, edit: TableEdit): Transaction | null {
  const { rows, cols } = sizeOf(state, table);
  if (!canEdit(rows, cols, row, col, edit)) return null;
  const e = EDITS[edit];
  const at = state.apply(state.tr.setSelection(TextSelection.near(state.doc.resolve(cellAt(state, table, row, col) + 1))));
  let out: Transaction | null = null;
  e.run(table, row, col)(at, (tr) => void (out = tr));
  if (!out) return null;
  const tr = out as Transaction;
  const [r, c] = e.to(row, col);
  const now = state.apply(tr);
  const cell = cellAt(now, table, Math.min(r, rows + (e.rows ?? 0) - 1), Math.min(c, cols + (e.cols ?? 0) - 1));
  return tr.setSelection(TextSelection.near(tr.doc.resolve(cell + 1))).scrollIntoView();
}

/** A row or column dragged by its grip from `from` to `to` (Notion), as one editor step; the header
 *  row stays on top. The caret goes into the moved line. Null when it doesn't move. */
export function moveLine(state: EditorState, table: number, kind: "row" | "col", from: number, to: number): Transaction | null {
  const { rows, cols } = sizeOf(state, table);
  const n = kind === "row" ? rows : cols;
  const min = kind === "row" ? 1 : 0;
  if (from === to || from < min || to < min || from >= n || to >= n) return null;
  const move = kind === "row" ? moveTableRow({ from, to, select: false, pos: table + 1 }) : moveTableColumn({ from, to, select: false, pos: table + 1 });
  // As editTable: the command reads the table from a caret inside it.
  const at = state.apply(state.tr.setSelection(TextSelection.near(state.doc.resolve(cellAt(state, table, kind === "row" ? from : 0, kind === "row" ? 0 : from) + 1))));
  let out: Transaction | null = null;
  move(at, (tr) => void (out = tr));
  if (!out) return null;
  const tr = out as Transaction;
  const cell = cellAt(at.apply(tr), table, kind === "row" ? to : 0, kind === "row" ? 0 : to);
  return tr.setSelection(TextSelection.near(tr.doc.resolve(cell + 1))).scrollIntoView();
}

/** A table's rows as their cells, the header's first. */
const rowsOf = (table: PMNode): PMNode[][] => {
  const rows: PMNode[][] = [];
  table.forEach((r) => {
    const cells: PMNode[] = [];
    r.forEach((c) => void cells.push(c));
    rows.push(cells);
  });
  return rows;
};

/** The table at `table` with its rows' cells through `to`, as one editor step, the caret in the cell at `row`, `col`. */
function rebuilt(state: EditorState, table: number, rows: PMNode[], row: number, col: number): Transaction {
  const node = state.doc.nodeAt(table)!;
  const tr = state.tr.replaceWith(table, table + node.nodeSize, node.copy(Fragment.from(rows)));
  return tr.setSelection(TextSelection.near(tr.doc.resolve(cellAt(state.apply(tr), table, row, col) + 1))).scrollIntoView();
}

/** A row or a column made again under or beside itself (Notion's Duplicate). A copy of the header is a row like any other. */
export function copyLine(state: EditorState, table: number, kind: "row" | "col", at: number): Transaction {
  const node = state.doc.nodeAt(table)!;
  const cell = state.schema.nodes.table_cell!;
  const rows: PMNode[] = [];
  node.forEach((r, _, i) => {
    if (kind === "row") {
      rows.push(r);
      if (i !== at) return;
      const cells: PMNode[] = [];
      r.forEach((c) => void cells.push(cell.create(c.attrs, c.content)));
      return void rows.push(i ? r.copy(Fragment.from(cells)) : state.schema.nodes.table_row!.create(null, cells));
    }
    const cells: PMNode[] = [];
    r.forEach((c, __, j) => void (j === at ? cells.push(c, c) : cells.push(c)));
    rows.push(r.copy(Fragment.from(cells)));
  });
  return rebuilt(state, table, rows, kind === "row" ? at + 1 : 0, kind === "row" ? 0 : at + 1);
}

const byWords = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/** The rows under the header in the order of one column's words, numbers by size; rows with nothing there go last either way.
 *  Null when they are in that order already. */
export function sortRows(state: EditorState, table: number, col: number, down = false): Transaction | null {
  const node = state.doc.nodeAt(table)!;
  const words = (r: PMNode) => r.child(Math.min(col, r.childCount - 1)).textContent.trim();
  const body: PMNode[] = [];
  node.forEach((r, _, i) => void (i && body.push(r)));
  const sorted = [...body].sort((a, b) => {
    const [x, y] = [words(a), words(b)];
    if (!x || !y) return Number(!x) - Number(!y);
    return byWords.compare(x, y) * (down ? -1 : 1);
  });
  if (sorted.every((r, i) => r === body[i])) return null;
  return rebuilt(state, table, [node.firstChild!, ...sorted], 0, col);
}

export type Align = "left" | "center" | "right";
/** Which way a column's words stand, as its header says. */
export const alignOf = (state: EditorState, table: number, col: number): Align => (rowsOf(state.doc.nodeAt(table)!)[0]?.[col]?.attrs.alignment as Align | null) ?? "left";

/** A column's words to the left, the middle or the right: GFM keeps one way for the whole column. */
export function alignCol(state: EditorState, table: number, col: number, to: Align): Transaction {
  const tr = state.tr;
  const map = TableMap.get(state.doc.nodeAt(table)!);
  for (let r = 0; r < map.height; r++) tr.setNodeAttribute(cellAt(state, table, r, col), "alignment", to === "left" ? null : to);
  return tr;
}

/** GFM cells hold one paragraph and cannot store spans. Normalize clipboard tables before the
 *  schema parses them, keeping each value in its column. Existing notes are not rewritten here. */
function pasteTableHTML(html: string): string {
  if (!/<(?:td|th)\b/i.test(html)) return html;
  const root = document.createElement("div");
  root.innerHTML = html;
  for (const table of Array.from(root.querySelectorAll("table")).reverse()) {
    if (!table.querySelector("[rowspan], [colspan]")) continue;
    const rows = Array.from(table.rows);
    const grid: HTMLTableCellElement[][] = rows.map(() => []);
    rows.forEach((row, r) => {
      let col = 0;
      for (const cell of Array.from(row.cells)) {
        while (grid[r]![col]) col++;
        // A zero rowspan runs to the end of its row group (thead/tbody/tfoot).
        const groupEnd = rows.findIndex((next, i) => i > r && next.parentElement !== row.parentElement);
        const remaining = (groupEnd < 0 ? rows.length : groupEnd) - r;
        const height = Math.min(parseInt(cell.getAttribute("rowspan") ?? "", 10) === 0 ? remaining : Math.max(1, cell.rowSpan), remaining);
        const width = Math.max(1, cell.colSpan);
        for (let dr = 0; dr < height; dr++) {
          for (let dc = 0; dc < width; dc++) {
            const copy = cell.cloneNode(true) as HTMLTableCellElement;
            copy.removeAttribute("rowspan");
            copy.removeAttribute("colspan");
            grid[r + dr]![col + dc] = copy;
          }
        }
        col += width;
      }
    });
    rows.forEach((row, r) => row.replaceChildren(...grid[r]!));
  }
  // Unwrap block boundaries into spaces, retaining inline marks, links and images. Otherwise
  // the one-paragraph schema closes the cell at the second paragraph and creates another cell.
  for (const cell of Array.from(root.querySelectorAll("td, th")).reverse()) {
    const blocks = cell.querySelectorAll("p, div, h1, h2, h3, h4, h5, h6, blockquote, pre, ul, ol, li, dl, dt, dd, table, thead, tbody, tfoot, tr, td, th, hr, br");
    if (!blocks.length) continue;
    for (const block of Array.from(blocks).reverse()) {
      block.replaceWith(document.createTextNode(" "), ...Array.from(block.childNodes), document.createTextNode(" "));
    }
    const paragraph = document.createElement("p");
    paragraph.append(...Array.from(cell.childNodes));
    cell.replaceChildren(paragraph);
  }
  return root.innerHTML;
}

/** A pasted table keeps a centred or right column; left is how every column reads anyway. The schema reads a
 *  cell with no `text-align` as left (and writes left on every cell it copies), which saved each pasted table
 *  as `:-`, an alignment Notion's tables don't have. */
function noAlign(slice: Slice): Slice {
  const strip = (f: Fragment): Fragment => {
    const out: PMNode[] = [];
    f.forEach((n) => void out.push(n.type.spec.tableRole === "cell" || n.type.spec.tableRole === "header_cell" ? (n.attrs.alignment === "left" ? n.type.create({ ...n.attrs, alignment: null }, n.content, n.marks) : n) : n.isLeaf || n.isTextblock ? n : n.copy(strip(n.content))));
    return Fragment.from(out);
  };
  return new Slice(strip(slice.content), slice.openStart, slice.openEnd);
}

/** Whether the note's / or [[ menu is open on the editor (NoteEditor says so): its Enter picks a row, and the
 *  editor's own Enter and Tab, which come before the menu's, must leave those keys to it. */
const menus = new WeakSet<EditorView>();
export const menuOpen = (view: EditorView) => menus.has(view);
export const setMenuOpen = (view: EditorView, on: boolean) => void (on ? menus.add(view) : menus.delete(view));

/** Enter in a cell goes to the end of the cell below, as in a spreadsheet; in the last row it is GFM's own (a line under the
 *  table). Shift-Enter breaks the line in the cell (Notion), saved as `<br>`. */
function cellKeys(view: EditorView, e: KeyboardEvent): boolean {
  if (e.key !== "Enter" || e.metaKey || e.ctrlKey || e.altKey || menuOpen(view) || !isInTable(view.state)) return false;
  const c = caretCell(view.state);
  if (!c) return false;
  if (e.shiftKey) {
    const br = view.state.schema.nodes.cell_break;
    if (!br) return false;
    view.dispatch(view.state.tr.replaceSelectionWith(br.create()).scrollIntoView());
    return true;
  }
  const { rows } = sizeOf(view.state, c.table);
  if (c.row >= rows - 1) return false;
  const cell = cellAt(view.state, c.table, c.row + 1, c.col);
  const end = cell + view.state.doc.nodeAt(cell)!.nodeSize - 1;
  view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(end), -1)).scrollIntoView());
  return true;
}

/** Tab in the last cell adds a row and goes to it (Notion, Google Docs). Before the GFM keymap. */
export const tablePlugin = $prose(
  () =>
    new Plugin({
      props: {
        transformPastedHTML: pasteTableHTML,
        transformPasted: noAlign,
        handleKeyDown: (view, e) => {
          if (cellKeys(view, e)) return true;
          if (e.key !== "Tab" || e.shiftKey || e.metaKey || e.ctrlKey || e.altKey || !isInTable(view.state)) return false;
          if (goToNextCell(1)(view.state)) return false;
          const $c = view.state.selection.$from;
          let d = $c.depth;
          while (d > 0 && $c.node(d).type.spec.tableRole !== "table") d--;
          const table = $c.before(d);
          const { rows, cols } = sizeOf(view.state, table);
          const tr = editTable(view.state, table, rows - 1, cols - 1, "row-below");
          if (!tr) return false;
          view.dispatch(tr.setSelection(TextSelection.near(tr.doc.resolve(cellAt(view.state.apply(tr), table, rows, 0) + 1))));
          return true;
        },
      },
    }),
);

/** A table wider than the note scrolls sideways in place, faded at the edge with more to see
 *  (Notion); the widen button beside + gives it the whole page. */
export const tableView = $view(tableSchema.node, () => (node) => {
  const dom = document.createElement("div");
  dom.className = "note-table";
  const table = dom.appendChild(document.createElement("table"));
  const body = table.appendChild(document.createElement("tbody"));
  const fade = () => {
    dom.classList.toggle("more-left", dom.scrollLeft > 1);
    dom.classList.toggle("more-right", dom.scrollLeft + dom.clientWidth < dom.scrollWidth - 1);
  };
  dom.addEventListener("scroll", fade, { passive: true });
  const seen = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(fade);
  seen?.observe(dom);
  seen?.observe(table);
  return {
    dom,
    contentDOM: body,
    ignoreMutation: (m: ViewMutationRecord) => m.type === "attributes" && m.target === dom,
    update: (n) => n.type === node.type,
    destroy: () => seen?.disconnect(),
  };
});

/** The table the caret is in and its cell, for the phone's keyboard bar (no grips to hover): null outside a table. */
export function caretCell(state: EditorState): { table: number; row: number; col: number } | null {
  const { $from } = state.selection;
  for (let d = $from.depth; d > 0; d--) {
    if ($from.node(d).type.spec.tableRole !== "table") continue;
    if (d + 2 > $from.depth) return null;
    const table = $from.before(d);
    const map = TableMap.get($from.node(d));
    const cell = $from.before(d + 2) - (table + 1);
    const at = map.map.indexOf(cell);
    return at < 0 ? null : { table, row: Math.floor(at / map.width), col: at % map.width };
  }
  return null;
}

type MdNode = { type: string; value?: string; children?: MdNode[] };
const BR = /^<br\s*\/?>$/i;

/** `<br>` in the Markdown, the line break a GFM cell can hold (GitHub and Obsidian draw it): a break the editor
 *  shows as one, never the literal tag. */
export const remarkBreaks = $remark("oreBreaks", () => () => (tree: unknown) => {
  // Only among words: a `<br>` on a line of its own is a block of HTML, which stays as it was.
  const walk = (n: MdNode) => n.children?.forEach((c, i) => (c.type === "html" && PHRASING.has(n.type) && BR.test(c.value ?? "") ? (n.children![i] = { type: "oreBreak" }) : walk(c)));
  walk(tree as MdNode);
});
const PHRASING = new Set(["paragraph", "heading", "tableCell", "emphasis", "strong", "delete", "link", "oreColor"]);

/** A line break saved as `<br>`: Shift-Enter in a table cell, where Markdown's own break would end the row. */
export const htmlBreakSchema = $nodeSchema("cell_break", () => ({
  group: "inline",
  inline: true,
  selectable: false,
  parseDOM: [{ tag: "br.cell-break" }],
  toDOM: () => ["br", { class: "cell-break" }],
  leafText: () => "\n",
  parseMarkdown: { match: (n) => n.type === "oreBreak", runner: (state, _, type) => void state.addNode(type) },
  toMarkdown: { match: (n) => n.type.name === "cell_break", runner: (state) => void state.addNode("html", undefined, "<br>") },
}));
