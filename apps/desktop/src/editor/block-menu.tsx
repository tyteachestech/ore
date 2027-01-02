import type { EditorState, Transaction } from "@milkdown/kit/prose/state";
import type { EditorView } from "@milkdown/kit/prose/view";
import type { MenuAction } from "../Menu";
import { kindIcon } from "./kind-icons";
import { COLORS, NAMES, paint, type Color, type Paint } from "./colors";
import { CALLOUTS, LANGUAGES, pictureIn, setAttr, tickedIn, untick, dropTicked } from "./block-extras";
import { BlockSelection, blockAt, duplicate, kindOf, KINDS, remove, selectBlocks, selectedBlock, turnInto, type Block } from "./blockops";

/** The colours on all of a block's text, as Notion's block menu ticks them: one where every letter has it, else none. */
export function blockColors(state: EditorState, b: Block): { text: Color | null; back: Color | null } {
  const { ore_text_color: fg, ore_highlight: bg } = state.schema.marks;
  let text: Color | null | undefined;
  let back: Color | null | undefined;
  state.doc.nodesBetween(b.from, b.to, (n) => {
    if (!n.isText) return;
    const t = (n.marks.find((m) => m.type === fg)?.attrs.color as Color | undefined) ?? null;
    const h = n.marks.find((m) => m.type === bg);
    const k = h ? ((h.attrs.color as Color | null) ?? "yellow") : null;
    text = text === undefined || text === t ? t : null;
    back = back === undefined || back === k ? k : null;
  });
  return { text: text ?? null, back: back ?? null };
}

/** A colour's swatch in a menu: an A in it for text, the colour behind for a background, struck through for Default. */
export const swatch = (c: Color | null, fg: boolean) => (
  <span className={`note-swatch menu-swatch ${c ? (fg ? "fg" : "bg") : "none"}`} data-color={c ?? undefined} aria-hidden="true">
    {fg && c ? "A" : ""}
  </span>
);

/** The ⋮⋮ menu of the block at the caret or the selected blocks, once for the Mac's handle and the iPhone's
 *  keyboard bar (Notion's block menu): Turn into, Color, Duplicate, each device's own Move, Delete. Each action is
 *  one editor step, so ⌘Z takes it back; `after` runs once it is done. */
export function blockMenu(v: EditorView, o: { move: MenuAction[]; duplicateHint?: string; after?: () => void; /** Asks for another picture, for the one at `pos`. */ replacePicture?: (pos: number) => void }): MenuAction[] {
  const b = selectedBlock(v.state);
  if (!b) return [];
  const run = (make: (b: Block) => Transaction | null) => () => {
    const now = selectedBlock(v.state);
    const tr = now && make(now);
    if (tr) v.dispatch(tr.scrollIntoView());
    v.focus();
    o.after?.();
  };
  const kind = kindOf(v.state.doc, b);
  const on = blockColors(v.state, b);
  const colour = (fg: boolean, c: Color | null, divider = false): MenuAction => ({
    id: `${fg ? "text" : "back"}-${c ?? "default"}`,
    label: c ? `${NAMES[c]} ${fg ? "text" : "background"}` : `Default ${fg ? "text" : "background"}`,
    icon: swatch(c, fg),
    checked: (fg ? on.text : on.back) === c,
    divider,
    run: run((x) => paint(v.state, x.from, x.to, { on: fg ? "text" : "back", color: c })),
  });
  const ticked = tickedIn(v.state.doc, b);
  const picture = pictureIn(b);
  // What the block is, past its kind: a callout's sign, a code block's language, a to-do list's ticks, a picture.
  const own: MenuAction[] = [
    ...(b.node.type.name === "callout" && kind
      ? [{ id: "callout", label: "Callout", run: () => {}, sub: CALLOUTS.map((c) => ({ id: c.kind, label: c.label, checked: b.node.attrs.kind === c.kind, run: run((x) => setAttr(v.state, x, "kind", c.kind)) })) }]
      : []),
    ...(b.node.type.name === "code_block" && kind
      ? [{ id: "language", label: "Language", run: () => {}, sub: LANGUAGES.map((l) => ({ id: l.id || "none", label: l.label, checked: (b.node.attrs.language ?? "") === l.id, run: run((x) => setAttr(v.state, x, "language", l.id)) })) }]
      : []),
    ...(ticked.length ? [{ id: "untick", label: "Untick all", run: run((x) => untick(v.state, x)) }, { id: "drop-ticked", label: ticked.length === 1 ? "Delete the ticked to-do" : `Delete the ${ticked.length} ticked to-dos`, run: run((x) => dropTicked(v.state, x)) }] : []),
    ...(picture !== null && o.replacePicture ? [{ id: "replace", label: "Replace picture…", run: () => o.replacePicture!(b.from + picture) }] : []),
  ];
  return [
    { id: "turn", label: "Turn into", run: () => {}, sub: KINDS.map((k) => ({ id: k.kind, label: k.label, icon: kindIcon(k.kind), checked: k.kind === kind, run: run((x) => turnInto(v.state, x, k.kind)) })) },
    {
      id: "color",
      label: "Color",
      run: () => {},
      sub: [colour(true, null), ...COLORS.map((c) => colour(true, c)), colour(false, null, true), ...COLORS.map((c) => colour(false, c))],
    },
    ...own,
    { id: "copy", label: "Copy", run: () => copyBlock(v) },
    { id: "duplicate", label: "Duplicate", hint: o.duplicateHint, run: run((x) => duplicate(v.state, x)) },
    ...o.move,
    { id: "delete", label: "Delete", danger: true, divider: true, run: run((x) => remove(v.state, x)) },
  ];
}

/** The block on the clipboard as ⌘C puts it there: its blocks for another note, Markdown for anywhere else. */
function copyBlock(v: EditorView) {
  const b = selectedBlock(v.state);
  const sel = b && !(v.state.selection instanceof BlockSelection) ? selectBlocks(v.state.doc, b.from, b.from) : null;
  if (sel) v.dispatch(v.state.tr.setSelection(sel));
  v.focus();
  document.execCommand("copy");
}

/** Paints all of the caret's block, as Notion's /red and /red background do. */
export function paintCaretBlock(state: EditorState, p: Paint): Transaction | null {
  const b = blockAt(state.doc, state.selection.from);
  return b && paint(state, b.from, b.to, p);
}
