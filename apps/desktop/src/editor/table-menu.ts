import type { EditorState, Transaction } from "@milkdown/kit/prose/state";
import type { MenuAction } from "../Menu";
import { alignCol, alignOf, copyLine, sizeOf, sortRows, type Align } from "./tables";

type Cell = { table: number; row: number; col: number };
type Act = (make: (s: EditorState, c: Cell) => Transaction | null) => () => void;

/** What a row's menu offers past insert, move and delete, once for the Mac's grips and the iPhone's bar. */
export const rowMore = (act: Act, label: string): MenuAction[] => [{ id: "row-copy", label, run: act((s, c) => copyLine(s, c.table, "row", c.row)) }];

/** What a column's menu offers past insert, move and delete. */
export function colMore(state: EditorState, c: Cell, act: Act, label: string): MenuAction[] {
  const now = alignOf(state, c.table, c.col);
  return [
    { id: "col-copy", label, run: act((s, x) => copyLine(s, x.table, "col", x.col)) },
    ...(sizeOf(state, c.table).rows > 2
      ? [
          {
            id: "sort",
            label: "Sort by this column",
            run: () => {},
            sub: [
              { id: "sort-up", label: "A to Z, 1 to 9", run: act((s, x) => sortRows(s, x.table, x.col)) },
              { id: "sort-down", label: "Z to A, 9 to 1", run: act((s, x) => sortRows(s, x.table, x.col, true)) },
            ],
          },
        ]
      : []),
    {
      id: "align",
      label: "Align column",
      run: () => {},
      sub: (["left", "center", "right"] as Align[]).map((to) => ({ id: `align-${to}`, label: `${to[0]!.toUpperCase()}${to.slice(1)}`, checked: now === to, run: act((s, x) => alignCol(s, x.table, x.col, to)) })),
    },
  ];
}

/** The list with `more` before its deletes. */
export const beforeDeletes = (list: MenuAction[], more: MenuAction[]) => {
  const i = list.findIndex((x) => x.danger);
  return i < 0 ? [...list, ...more] : [...list.slice(0, i), ...more, ...list.slice(i)];
};
