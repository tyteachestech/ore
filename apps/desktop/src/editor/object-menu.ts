import type { Mark } from "@milkdown/kit/prose/model";
import { TextSelection } from "@milkdown/kit/prose/state";
import type { EditorView } from "@milkdown/kit/prose/view";
import type { MenuAction } from "../Menu";

// What a right-click on a link or an equation in a note offers (Notion's).

type LinkAt = { from: number; to: number; href: string; mark: Mark };

/** The link an anchor in the note draws: all of its words, bold parts too. */
export function linkIn(v: EditorView, a: HTMLElement): LinkAt | null {
  const $p = v.state.doc.resolve(v.posAtDOM(a, 0));
  const parent = $p.parent;
  const marked = (i: number) => parent.child(i).marks.find((m) => m.type.name === "link");
  let i = Math.min($p.index(), parent.childCount - 1);
  if (i < 0) return null;
  const mark = marked(i);
  if (!mark) return null;
  let j = i;
  while (i > 0 && marked(i - 1)?.eq(mark)) i--;
  while (j + 1 < parent.childCount && marked(j + 1)?.eq(mark)) j++;
  let from = $p.start();
  for (let k = 0; k < i; k++) from += parent.child(k).nodeSize;
  let to = from;
  for (let k = i; k <= j; k++) to += parent.child(k).nodeSize;
  return { from, to, href: String(mark.attrs.href ?? ""), mark };
}

export function linkMenu(v: EditorView, at: LinkAt, o: { open: (href: string) => void; edit: () => void }): MenuAction[] {
  const web = /^https?:/i.test(at.href);
  return [
    { id: "open", label: web ? "Open in browser" : "Open", run: () => o.open(at.href) },
    ...(web
      ? [
          { id: "copy", label: "Copy link", run: () => void navigator.clipboard.writeText(at.href) },
          {
            id: "edit",
            label: "Edit link…",
            run: () => {
              v.focus();
              v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, at.from, at.to)));
              o.edit();
            },
          },
        ]
      : []),
    {
      id: "unlink",
      label: "Remove link",
      divider: true,
      run: () => {
        v.dispatch(v.state.tr.removeMark(at.from, at.to, at.mark.type));
        v.focus();
      },
    },
  ];
}

export function mathMenu(v: EditorView, dom: HTMLElement, edit: (pos: number) => void): MenuAction[] {
  let pos = -1;
  v.state.doc.descendants((n, p) => {
    if (pos < 0 && n.type.name.startsWith("math_") && v.nodeDOM(p) === dom) pos = p;
    return pos < 0;
  });
  const node = pos < 0 ? null : v.state.doc.nodeAt(pos);
  if (!node) return [];
  return [
    { id: "edit", label: "Edit equation", run: () => edit(pos) },
    { id: "copy", label: "Copy as TeX", run: () => void navigator.clipboard.writeText(String(node.attrs.value)) },
    {
      id: "remove",
      label: "Remove from note",
      danger: true,
      divider: true,
      run: () => {
        v.dispatch(v.state.tr.delete(pos, pos + node.nodeSize));
        v.focus();
      },
    },
  ];
}
