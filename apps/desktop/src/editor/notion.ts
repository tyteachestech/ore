import { InputRule, undoInputRule } from "@milkdown/kit/prose/inputrules";
import { keydownHandler, keymap } from "@milkdown/kit/prose/keymap";
import { lift, setBlockType } from "@milkdown/kit/prose/commands";
import { Fragment, Slice, type Node as PMNode, type ResolvedPos } from "@milkdown/kit/prose/model";
import { liftListItem, splitListItem } from "@milkdown/kit/prose/schema-list";
import { type Command, type EditorState, NodeSelection, Plugin, TextSelection, type Transaction } from "@milkdown/kit/prose/state";
import { Decoration, DecorationSet, type EditorView } from "@milkdown/kit/prose/view";
import { $inputRule, $prose } from "@milkdown/kit/utils";
import { blockAt, kindOf, turnAtCaret, type Kind } from "./blockops";
import { menuOpen } from "./tables";
import { PHONE } from "../ore";

// Notion's editing behaviours that Milkdown's presets lack or do otherwise, each one checked in
// test/notion-parity.test.ts (the checklist: docs/reviews/2026-11-06-notion-parity.md).

const inItem = ($p: ResolvedPos) => $p.depth > 1 && $p.node(-1).type.name === "list_item" && $p.index(-1) === 0;

/** A shortcut typed at the start of a list item's line turns the item, as Notion does: Milkdown's own
 *  rules only work on a line that is not in a list. Typed into the same kind it stays text. */
function turnTyped(state: EditorState, start: number, end: number, typed: string, kind: Kind, attrs?: Record<string, unknown>) {
  const tr = state.tr.delete(start, end);
  const next = state.apply(tr);
  const b = blockAt(next.doc, start);
  if (b && kindOf(next.doc, b) === kind) return state.tr.insertText(typed, end);
  const t = turnAtCaret(next, kind);
  if (!t) return null;
  for (const step of t.steps) tr.step(step);
  tr.setSelection(TextSelection.create(tr.doc, t.selection.from));
  if (attrs) tr.setNodeMarkup(tr.selection.$from.before(), undefined, attrs);
  return tr;
}

const listRule = (re: RegExp, kind: (m: RegExpMatchArray) => Kind, attrs?: (m: RegExpMatchArray) => Record<string, unknown>) =>
  $inputRule(
    () =>
      new InputRule(re, (state, m, start, end) =>
        inItem(state.doc.resolve(start)) ? turnTyped(state, start, end, m[0].slice(-1), kind(m), attrs?.(m)) : null,
      ),
  );

/** `#` to `###` in a list item turn it into a heading; typed in a heading they set its level (Milkdown
 *  adds the hashes to the level it has). */
const headingRule = $inputRule(
  () =>
    new InputRule(/^(#{1,6})\s$/, (state, m, start, end) => {
      const $s = state.doc.resolve(start);
      const level = m[1]!.length;
      if ($s.parent.type.name === "heading") return state.tr.delete(start, end).setNodeMarkup($s.before(), undefined, { ...$s.parent.attrs, level });
      return inItem($s) ? turnTyped(state, start, end, m[0].slice(-1), `h${Math.min(level, 3)}` as Kind) : null;
    }),
);

/** What `typed` turns a line of its own, or a list item's, into. */
const lineRule = (typed: RegExp, kind: Kind) => $inputRule(
  () =>
    new InputRule(typed, (state, m, start, end) => {
      const $s = state.doc.resolve(start);
      return $s.parent.type.name === "paragraph" && ($s.depth === 1 || inItem($s)) ? turnTyped(state, start, end, m[0].slice(-1), kind) : null;
    }),
);

/** `"` then a space makes a quote (Notion), on a line of its own or a list item's. */
const quoteRule = lineRule(/^"\s$/, "quote");

/** `>` then a space makes a toggle, as in Notion (`"` makes a quote): the line becomes its title. Where
 *  Turn into can't reach (a line in a toggle, quote or callout), the toggle is made in place. */
const toggleRule = $inputRule(
  () =>
    new InputRule(/^>\s$/, (state, m, start, end) => {
      const $s = state.doc.resolve(start);
      if ($s.parent.type.name !== "paragraph") return null;
      const turned = $s.depth === 1 || inItem($s) ? turnTyped(state, start, end, m[0].slice(-1), "toggle") : null;
      if (turned) return turned;
      const { toggle, toggle_summary: summary, paragraph } = state.schema.nodes;
      const tr = state.tr.delete(start, end);
      const $p = tr.doc.resolve(start);
      const title = $p.parent.textContent.trim();
      const node = toggle!.create({ level: 0 }, [summary!.create(null, title ? state.schema.text(title) : null), paragraph!.create()]);
      tr.replaceWith($p.before(), $p.after(), node);
      return tr.setSelection(TextSelection.create(tr.doc, $p.before() + 2));
    }),
);

/** A web address at the end of a line, after a space or on its own; a stop or bracket after it stays out of the link. */
const ADDRESS = /(?:^|\s)(https?:\/\/[^\s<>\ufffc]*[^\s<>\ufffc.,;:!?)\]'"])([.,;:!?)]*\s?)$/;

/** Links the web address that ends just before `pos`: false when there is none, or it already is a link. The words
 *  are read from the document `tr` has made, never counted from what was typed, which may be a letter or a whole line. */
function linkAddress(tr: Transaction, pos: number): boolean {
  const $p = tr.doc.resolve(pos);
  const link = $p.doc.type.schema.marks.link;
  const m = !$p.parent.isTextblock || $p.parent.type.spec.code ? null : ADDRESS.exec($p.parent.textBetween(0, $p.parentOffset, undefined, "\ufffc"));
  if (!m || !link) return false;
  const to = pos - m[2]!.length;
  const from = to - m[1]!.length;
  if (tr.doc.rangeHasMark(from, to, link)) return false;
  tr.addMark(from, to, link.create({ href: m[1] }));
  return true;
}

/** A web address typed then a space or Enter becomes a link, as Notion and every Mac text field do. A plugin and not
 *  an input rule: a rule is told only where its match would start, so an address that came in one go with its space
 *  (dictation, a text replacement) linked the words before it, and one Enter ended lost that Enter. */
export const autolink = $prose(() => {
  const plugin: Plugin = new Plugin({
    // As the input rules do, so ⌘Z right after takes back the link and leaves the words (`undoInputRule`).
    isInputRules: true,
    state: { init: () => null, apply: (tr, was) => tr.getMeta(plugin) ?? (tr.selectionSet || tr.docChanged ? null : was) },
    props: {
      handleTextInput(view, from, to, text) {
        if (view.composing || !/\s$/.test(text)) return false;
        const tr = view.state.tr.insertText(text, from, to);
        if (!linkAddress(tr, from + text.length)) return false;
        view.dispatch(tr.setMeta(plugin, { transform: tr, from, to, text }));
        return true;
      },
      // The link first, then Enter does what it does there. After a space the link was made then, or taken back with ⌘Z.
      handleKeyDown(view, e) {
        const { tr, selection: s } = view.state;
        if (e.key === "Enter" && !view.composing && s.empty && !/\s$/.test(s.$from.parent.textBetween(0, s.$from.parentOffset)) && linkAddress(tr, s.from)) view.dispatch(tr);
        return false;
      },
      // Text a composition wrote (dictation, an accent) never comes through `handleTextInput`.
      handleDOMEvents: {
        compositionend: (view) => void setTimeout(() => {
          const { selection: s, tr } = view.state;
          if (!view.isDestroyed && s.empty && /\s$/.test(s.$from.parent.textBetween(0, s.$from.parentOffset)) && linkAddress(tr, s.from)) view.dispatch(tr);
        }),
      },
    },
  });
  return plugin;
});

/** `a.` and `i.` then a space make a numbered list, as Notion's `1.` does, on a line of its own or a list item's.
 *  Markdown has only numbers, so the list reads 1, 2, 3. */
const letterRule = lineRule(/^[ai]\.\s$/, "number");

/** `[words](address)` typed out is that link, as in Notion and every Markdown editor. Not in code. */
const linkRule = $inputRule(
  () =>
    new InputRule(/(^|[^!\\])\[([^[\]\n]+)\]\(((?:https?:\/\/|ore:)[^\s()]+)\)$/, (state, m, start, end) => {
      const { link, inlineCode } = state.schema.marks;
      const from = start + m[1]!.length;
      if (!link || state.doc.resolve(start).parent.type.spec.code || (inlineCode && state.doc.rangeHasMark(from, end, inlineCode))) return null;
      const $from = state.doc.resolve(from);
      if (($from.parent.textBetween(0, $from.parentOffset).match(/`/g)?.length ?? 0) % 2) return null; // `code he hasn't closed yet
      const words = from + 1;
      return state.tr.delete(words + m[2]!.length, end).delete(from, words).addMark(from, from + m[2]!.length, link.create({ href: m[3]! })).removeStoredMark(link);
    }),
);

export const notionRules = [
  linkRule,
  headingRule,
  listRule(/^\s*([-+*])\s$/, () => "bullet"),
  listRule(/^(\d+)\.\s$/, () => "number"),
  letterRule,
  listRule(/^```([a-z]*)\s$/, () => "code", (m) => ({ language: m[1] ?? "" })),
  quoteRule,
  toggleRule,
].flat();

/** The caret at the start of its line, nothing selected. */
const atStart = (state: EditorState) => {
  const { selection: s } = state;
  return s instanceof TextSelection && s.empty && s.$from.parentOffset === 0 ? s.$from : null;
};

const run = (state: EditorState, dispatch: Parameters<Command>[1], kind: Kind) => {
  const tr = turnAtCaret(state, kind);
  if (tr && dispatch) dispatch(tr.scrollIntoView());
  return !!tr;
};

/** Backspace at the start of a heading, list item, to-do, quote, callout or toggle makes it text, as
 *  in Notion; a second one joins it to the block above. */
const backspace: Command = (state, dispatch) => pickImage(state, dispatch) || dropImage(state, dispatch) || toText(state, dispatch);

/** Backspace right after an image or diagram, or at the start of the line under one, selects it
 *  first, as Notion does; the second Backspace deletes it (`dropImage`). An empty line under it goes. */
const pickImage: Command = (state, dispatch) => {
  const { selection: s } = state;
  if (!(s instanceof TextSelection) || !s.empty) return false;
  const $c = s.$from;
  let at = -1;
  if ($c.nodeBefore?.type.name === "image") at = $c.pos - $c.nodeBefore.nodeSize;
  else if ($c.parentOffset === 0 && $c.index($c.depth - 1) > 0) {
    const above = $c.node($c.depth - 1).child($c.index($c.depth - 1) - 1);
    if (above.isTextblock && above.lastChild?.type.name === "image") at = $c.before() - 1 - above.lastChild.nodeSize;
  }
  if (at < 0) return false;
  if (dispatch) {
    const empty = $c.parentOffset === 0 && !$c.parent.content.size;
    const tr = empty ? state.tr.delete($c.before(), $c.after()) : state.tr;
    dispatch(tr.setSelection(NodeSelection.create(tr.doc, at)).scrollIntoView());
  }
  return true;
};

/** Backspace on a selected image that is its line's only content takes the whole line with it. */
const dropImage: Command = (state, dispatch) => {
  const { selection: s } = state;
  if (!(s instanceof NodeSelection) || s.node.type.name !== "image" || s.$from.parent.childCount !== 1 || s.$from.depth < 1) return false;
  dispatch?.(state.tr.delete(s.$from.before(), s.$from.after()).scrollIntoView());
  return true;
};

const toText: Command = (state, dispatch) => {
  const $c = atStart(state);
  if (!$c) return false;
  if ($c.parent.type.name === "heading") return setBlockType(state.schema.nodes.paragraph!)(state, dispatch);
  return $c.depth > 1 && run(state, dispatch, "text");
};

/** Enter in a quote starts a line of text below it (Shift-Enter breaks the line inside), as in Notion. */
const enterInQuote: Command = (state, dispatch) => {
  const { selection: s } = state;
  const $c = s.$from;
  if (!s.empty || $c.depth !== 2 || $c.node(1).type.name !== "blockquote" || !$c.parent.content.size || $c.index(1) !== $c.node(1).childCount - 1) return false;
  if (!dispatch) return true;
  const rest = $c.parent.content.cut($c.parentOffset);
  const tr = state.tr.delete($c.pos, $c.end());
  const at = tr.mapping.map($c.after(1));
  tr.insert(at, state.schema.nodes.paragraph!.create(null, rest));
  dispatch(tr.setSelection(TextSelection.create(tr.doc, at + 1)).scrollIntoView());
  return true;
};

/** The list item the caret is in, and where it starts. */
export function itemAt($p: ResolvedPos) {
  for (let d = $p.depth; d > 0; d--) if ($p.node(d).type.name === "list_item") return { node: $p.node(d), pos: $p.before(d) };
  return null;
}

/** Enter in a to-do starts an unticked one, however ticked the one above is. */
const enterInTodo: Command = (state, dispatch) => {
  const item = itemAt(state.selection.$from);
  if (item?.node.attrs.checked == null) return false;
  return splitListItem(state.schema.nodes.list_item!)(state, (tr) => {
    const next = itemAt(tr.selection.$from);
    if (next && next.pos !== item.pos && next.node.attrs.checked) tr.setNodeAttribute(next.pos, "checked", false);
    dispatch?.(tr.scrollIntoView());
  });
};

/** ⌘Enter ticks or unticks the caret's to-do. */
const tick: Command = (state, dispatch) => {
  const item = itemAt(state.selection.$from);
  if (item?.node.attrs.checked == null) return false;
  dispatch?.(state.tr.setNodeAttribute(item.pos, "checked", !item.node.attrs.checked));
  return true;
};

/** ⌘Enter in a toggle's title opens or closes it, as in Notion. Open or closed is the view's, never saved. */
const fold: Command = (state, dispatch, view) => {
  const $c = state.selection.$from;
  if ($c.parent.type.name !== "toggle_summary" || !view) return false;
  if (dispatch) (view.nodeDOM($c.before(-1)) as HTMLElement | null)?.classList.toggle("closed");
  return true;
};

/** The end of the title of the outermost toggle whose body holds `$p`, if any. */
function titleEnd($p: ResolvedPos): number | null {
  for (let d = 1; d < $p.depth; d++) {
    const n = $p.node(d);
    if (n.type.name !== "toggle") continue;
    return $p.depth === d + 1 && $p.index(d) === 0 ? null : $p.start(d) + n.firstChild!.nodeSize - 1;
  }
  return null;
}

/** ⌘⌥T closes every toggle in the note, or opens them all when all are closed (Notion). A selection
 *  reaching into a body it closes goes up to the end of that toggle's title, so a key never lands in hidden text. */
const foldAll: Command = (state, dispatch, view) => {
  if (!view) return false;
  const all: HTMLElement[] = [];
  state.doc.descendants((n, pos) => {
    const dom = n.type.name === "toggle" ? (view.nodeDOM(pos) as HTMLElement | null) : null;
    if (dom) all.push(dom);
  });
  if (!all.length) return false;
  if (!dispatch) return true;
  const close = all.some((t) => !t.classList.contains("closed"));
  for (const t of all) t.classList.toggle("closed", close);
  const { $from, $to } = state.selection;
  const to = close ? (titleEnd($from) ?? titleEnd($to)) : null;
  if (to != null) dispatch(state.tr.setSelection(TextSelection.create(state.doc, to)));
  return true;
};

/** Folding is the view's own, so the page around the note never hears these keys too (⌘↵ ends a
 *  chapter's block or saves a try, D115). */
const foldKeys = keydownHandler({ "Mod-Enter": fold, "Mod-Alt-t": foldAll });
export const foldPlugin = $prose(() => new Plugin({ props: { handleKeyDown: (view, e) => foldKeys(view, e) && (e.stopPropagation(), true) } }));

/** Tab in a code block indents the line. */
const tabInCode: Command = (state, dispatch) => {
  if (!state.selection.$from.parent.type.spec.code) return false;
  dispatch?.(state.tr.insertText("  "));
  return true;
};

/** The caret, when it sits at the very end of a code block; with `last`, only where no block follows it
 *  at any depth (it ends the note, in or out of a toggle, quote or item), so nothing below can take the caret. */
const codeEnd = (state: EditorState, last = false) => {
  const { $from, empty } = state.selection;
  if (!$from.parent.type.spec.code || !empty || $from.parentOffset !== $from.parent.content.size) return null;
  for (let d = $from.depth - 1; last && d >= 0; d--) if ($from.index(d) !== $from.node(d).childCount - 1) return null;
  return $from;
};

/** A line of text under the caret's code block, with the caret in it; `trim` drops that many
 *  characters from the block's end first. */
const lineUnder = (state: EditorState, $c: ResolvedPos, trim = 0) => {
  const tr = state.tr.delete($c.pos - trim, $c.pos);
  const after = tr.mapping.map($c.after());
  const text = state.schema.nodes.paragraph!.createAndFill()!;
  return tr.insert(after, text).setSelection(TextSelection.create(tr.doc, after + 1)).scrollIntoView();
};

/** ↓ at the end of a code block that ends the note makes a line under it, as Linear and GitHub do:
 *  without it only a click below got out (F434). With a block below, ↓ is the browser's own. */
const downOutOfCode: Command = (state, dispatch) => {
  const $c = codeEnd(state, true);
  if (!$c) return false;
  dispatch?.(lineUnder(state, $c));
  return true;
};

/** Enter on a second empty line at a code block's end leaves it, the empty lines gone (Notion, Tiptap). */
const enterOutOfCode: Command = (state, dispatch) => {
  const $c = codeEnd(state);
  if (!$c || !$c.parent.textContent.endsWith("\n\n")) return false;
  dispatch?.(lineUnder(state, $c, 2));
  return true;
};

/** Tab on a line of text or a heading nests it under the block above, as Notion does, where Markdown
 *  can hold it: in the last item of a list above (as more of that item), or at the end of a toggle's
 *  body. A list item's own first line is the list's Tab (indent). */
const nest: Command = (state, dispatch) => {
  const { $from } = state.selection;
  const block = $from.parent;
  if (!["paragraph", "heading"].includes(block.type.name) || $from.depth < 1) return false;
  const d = $from.depth;
  const parent = $from.node(d - 1);
  const i = $from.index(d - 1);
  if (parent.type.name === "list_item" && i === 0) return false;
  const prev = i > 0 ? parent.child(i - 1) : null;
  if (!prev) return false;
  const prevEnd = $from.before(d);
  let at: number;
  if (prev.type.name === "bullet_list" || prev.type.name === "ordered_list") at = prevEnd - 2;
  else if (prev.type.name === "toggle") at = prevEnd - 1;
  else return false;
  if (dispatch) {
    const tr = state.tr.delete($from.before(d), $from.after(d)).insert(at, block);
    // A line after an item's own list needs a blank line in the Markdown, or it reads as part of that list.
    const $at = tr.doc.resolve(at);
    if ($at.parent.type.name === "list_item") tr.setNodeAttribute($at.before(), "spread", true);
    dispatch(tr.setSelection(TextSelection.create(tr.doc, at + 1 + $from.parentOffset)).scrollIntoView());
  }
  return true;
};

/** Shift-Tab takes a nested line back out: from an item's later lines, or from a toggle's body. On an item
 *  that is not nested it does nothing, as in Notion: it never turns the item into text. */
export const unnest: Command = (state, dispatch) => {
  const { $from } = state.selection;
  if (inItem($from)) {
    if ($from.depth < 4 || $from.node(-3).type.name !== "list_item") return false;
    return liftListItem($from.node(-1).type)(state, dispatch);
  }
  if (!["paragraph", "heading"].includes($from.parent.type.name) || $from.depth < 2) return false;
  const parent = $from.node(-1);
  const i = $from.index(-1);
  const t = parent.type.name;
  if (!((t === "list_item" && i > 0) || (t === "toggle" && i > 0))) return false;
  return lift(state, dispatch);
};

/** Notion's ⌘⌥ keys: 0 text, 1 to 3 headings, 4 to-do, 5 bullet, 6 numbered, 7 toggle, 8 code. Inside a
 *  toggle, quote or callout the headings fall to Milkdown's own keys, which turn just the line. */
const KEYS: Kind[] = ["text", "h1", "h2", "h3", "todo", "bullet", "number", "toggle", "code"];
const turnKeys = Object.fromEntries(
  KEYS.map((kind, i): [string, Command] => [`Mod-Alt-${i}`, (state, dispatch) => run(state, dispatch, kind) || i > 3]),
);

/** Before Milkdown's keymaps, so these keys come first. */
export const notionKeys = $prose(() =>
  keymap({
    Backspace: backspace,
    Enter: (state, dispatch, view) => !!view && !menuOpen(view) && (enterOutOfCode(state, dispatch) || enterInQuote(state, dispatch) || enterInTodo(state, dispatch)),
    ArrowDown: downOutOfCode,
    "Mod-Enter": tick,
    Tab: (state, dispatch, view) => !!view && !menuOpen(view) && (tabInCode(state, dispatch) || nest(state, dispatch)),
    // Consume Shift-Tab even on a top-level item so Milkdown's fallback can't strip its marker.
    "Shift-Tab": (state, dispatch) => unnest(state, dispatch) || inItem(state.selection.$from),
    "Mod-z": undoInputRule,
    ...turnKeys,
  }),
);

/** Tab that no key handler used stays in the note, as in Notion, instead of moving focus out to the
 *  next control: on the editor's box, which hears the key after the editor itself. */
export function trapTab(root: HTMLElement) {
  root.addEventListener("keydown", (e) => {
    if (e.key === "Tab" && !e.defaultPrevented && !e.metaKey && !e.ctrlKey && !e.altKey) e.preventDefault();
  });
}

/** A web address pasted over selected text links it; pasted on its own it comes in as a link. */
export const pasteLink = $prose(
  () =>
    new Plugin({
      props: {
        handlePaste: (view, e) => {
          const text = e.clipboardData?.getData("text/plain").trim() ?? "";
          const link = view.state.schema.marks.link;
          const { selection: s } = view.state;
          // Boxes copied in a drawing are not text for a note: pasted before the drawing he opened was up (its
          // own clipboard guard starts with its canvas), they filled the note with raw drawing data (real-use
          // round 6). Dropped anywhere but a code block, where he may mean the text.
          if (text.startsWith('{"type":"excalidraw/clipboard"') && !s.$from.parent.type.spec.code) return true;
          if (!link || !/^https?:\/\/\S+$/.test(text) || s.$from.parent.type.spec.code) return false;
          const mark = link.create({ href: text });
          if (!s.empty && s.$from.sameParent(s.$to)) view.dispatch(view.state.tr.addMark(s.from, s.to, mark));
          else view.dispatch(view.state.tr.replaceSelectionWith(view.state.schema.text(text, [mark]), false));
          return true;
        },
      },
    }),
);

/** A line that starts a Markdown block (a list item, heading, quote, fence or table row): text holding one is
 *  Markdown, pasted as Markdown, whatever tabs it has (an Obsidian list is indented with them). */
const BLOCK = /^\s*(?:[-*+] |\d+[.)] |#{1,6} |>|```|~~~|\|)/;
/** A cell that starts a code comment: tab-aligned comments are code, not columns. */
const COMMENT = /^(?:\/\/|\/\*|# |-- )/;
const linesOf = (text: string) => text.replace(/\r\n?/g, "\n").replace(/\n+$/, "").split("\n");

/** Rows of tab-separated cells, as a spreadsheet's plain text gives them: two or more lines, each with
 *  the same number of tabs, none of them Markdown or code. Null for any other text. */
export function tsvRows(text: string): string[][] | null {
  const lines = linesOf(text);
  const tabs = (l: string) => l.split("\t").length - 1;
  if (lines.length < 2 || !tabs(lines[0]!) || lines.some((l) => tabs(l) !== tabs(lines[0]!) || BLOCK.test(l))) return null;
  // Every line starting with a tab is indentation (code, an outline), not a first column.
  if (lines.every((l) => l.startsWith("\t"))) return null;
  const rows = lines.map((l) => l.split("\t").map((c) => c.trim()));
  return rows.some((r) => r.some((c) => COMMENT.test(c))) ? null : rows;
}

/** Plain text the Markdown paste would garble (Codex sweep 5): tab-separated rows paste as a table (Notion,
 *  Google Docs); other lines indented with tabs, and no Markdown, paste as a code block, which keeps their
 *  lines and plain tabs in the file. In a table cell tabs and newlines go in on the cell's one line. Markdown, text
 *  with HTML or VS Code's data beside it, and a paste into code keep their own paste. */
export const pastePlain = $prose(
  () =>
    new Plugin({
      props: {
        handlePaste: (view, e, pasted) => {
          const text = e.clipboardData?.getData("text/plain") ?? "";
          const html = e.clipboardData?.getData("text/html") ?? "";
          // Copied cells keep the tables' own paste.
          const flat = html && !/<(?:table|tr|td|th)\b/i.test(html) ? oneLine(view.state, pasted) : null;
          if (flat) {
            // Over a word picked in the cell, that word; a selection that runs on into other cells ends with this
            // cell's words, so the cells after it keep theirs and the table stays whole (real-use round 12).
            const { $from, to } = view.state.selection;
            view.dispatch(view.state.tr.replaceRange($from.pos, Math.min(to, $from.end()), flat).scrollIntoView());
            return true;
          }
          const { schema, selection } = view.state;
          if (PROSE.has(vscodeMode(e.clipboardData)) && text && !selection.$from.parent.type.spec.code) {
            // A note open in VS Code: its text pasted as any text is (Markdown as blocks), never as VS Code's code block.
            const only = { getData: (t: string) => (t === "text/plain" ? text : "") };
            view.pasteText(text, Object.assign(new Event("paste"), { clipboardData: only }) as unknown as ClipboardEvent);
            return true;
          }
          const code = selection.$from.parent.type.spec.code || inTable(selection.$from) ? null : editorCode(e.clipboardData);
          if (code && schema.nodes.code_block) {
            if (!code.text.includes("\n")) return view.dispatch(view.state.tr.insertText(code.text).scrollIntoView()), true;
            // On an empty line it takes the line; in a line of words it goes below it, never splitting the line.
            const block = schema.nodes.code_block.create({ language: code.language }, schema.text(code.text));
            const { $from } = selection;
            const tr = !$from.parent.content.size ? view.state.tr.replaceSelectionWith(block) : view.state.tr.insert($from.after(), block);
            const at = $from.after(); // where the block went in, when it went under the line
            view.dispatch((!$from.parent.content.size ? tr : tr.setSelection(TextSelection.near(tr.doc.resolve(at + block.nodeSize - 1), -1))).scrollIntoView());
            return true;
          }
          if (!/[\t\r\n]/.test(text) || e.clipboardData?.getData("text/html") || e.clipboardData?.getData("vscode-editor-data") || selection.$from.parent.type.spec.code) return false;
          const lines = linesOf(text);
          if (inTable(selection.$from)) {
            view.dispatch(view.state.tr.insertText(lines.map((l) => l.trim()).filter(Boolean).join(" ")).scrollIntoView());
            return true;
          }
          if (!text.includes("\t")) return false;
          const n = schema.nodes;
          const rows = tsvRows(text);
          if (rows && n.table) {
            const para = (t: string) => n.paragraph!.create(null, t ? schema.text(t) : null);
            const row = (cells: string[], head: boolean) =>
              (head ? n.table_header_row : n.table_row)!.create(null, cells.map((c) => (head ? n.table_header : n.table_cell)!.create({ alignment: null }, para(c))));
            view.dispatch(view.state.tr.replaceSelectionWith(n.table.create(null, rows.map((r, i) => row(r, i === 0)))).scrollIntoView());
            return true;
          }
          if (!lines.some((l) => l.startsWith("\t")) || lines.some((l) => BLOCK.test(l)) || !n.code_block) return false;
          view.dispatch(view.state.tr.replaceSelectionWith(n.code_block.create(null, schema.text(lines.join("\n")))).scrollIntoView());
          return true;
        },
      },
    }),
);

/** Lines of code copied from a code editor: VS Code says so in its own data (and names the language); it and
 *  editors like it give HTML of one block drawn `white-space: pre` in a monospace font, whose spans would paste
 *  as paragraphs with their indentation lost. One line of it is words in the line. */
const PROSE = new Set(["markdown", "mdx", "plaintext"]);
/** The language VS Code names for what it copied, if it copied it. */
const vscodeMode = (data: DataTransfer | null | undefined) => {
  try {
    return String(JSON.parse(data?.getData("vscode-editor-data") || "{}").mode ?? "");
  } catch {
    return "";
  }
};
export function editorCode(data: DataTransfer | null | undefined): { text: string; language: string } | null {
  const text = data?.getData("text/plain").replace(/\r\n?/g, "\n").replace(/\n+$/, "") ?? "";
  if (!text) return null;
  const mode = vscodeMode(data);
  const html = data?.getData("text/html") ?? "";
  const pre = /^(?:<meta[^>]*>)?\s*<div style="[^"]*white-space:\s*pre[;"]/i.test(html) && /monospace|Menlo|Consolas|Courier/i.test(html.slice(0, 600));
  // A note or text file open in VS Code is prose: Markdown pastes as blocks, plain text as lines.
  if (PROSE.has(mode)) return null;
  if (!mode && !pre) return null;
  return { text, language: mode };
}

/** ⌘⇧V: the clipboard's text with nothing read into it (Notion's paste without formatting): each line a line of
 *  text, in a code block its own text, in a table cell the cell's one line. */
export function insertPlain(view: EditorView, text: string) {
  const { state } = view;
  const { schema, selection } = state;
  const lines = linesOf(text);
  const $f = selection.$from;
  let tr;
  if ($f.parent.type.spec.code) tr = state.tr.insertText(lines.join("\n"));
  else if (inTable($f)) tr = state.tr.insertText(lines.map((l) => l.trim()).filter(Boolean).join(" "));
  else if (lines.length === 1) tr = state.tr.insertText(lines[0]!);
  else tr = state.tr.replaceSelection(new Slice(Fragment.from(lines.map((l) => schema.nodes.paragraph!.create(null, l ? schema.text(l) : null))), 1, 1));
  view.dispatch(tr.scrollIntoView());
}

/** Reads the clipboard's text for ⌘⇧V: the Mac app asks AppKit, which raises no paste prompt; elsewhere the browser. */
const readText = async (): Promise<string> => {
  const tauri = (globalThis as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__;
  if (tauri) {
    const { invoke } = await import("@tauri-apps/api/core");
    const t = await invoke<string | null>("clipboard_text").catch(() => null);
    if (t != null) return t;
  }
  return (await navigator.clipboard?.readText().catch(() => "")) ?? "";
};

/** ⌘⇧V pastes the clipboard as plain text, as in Notion. */
export const plainPasteKey = $prose(
  () =>
    new Plugin({
      props: {
        handleKeyDown: (view, e) => {
          if (e.code !== "KeyV" || !e.shiftKey || e.altKey || !(e.metaKey || e.ctrlKey)) return false;
          e.preventDefault();
          void readText().then((t) => t && insertPlain(view, t));
          return true;
        },
      },
    }),
);

/** Formatted blocks pasted at a caret in a table cell (two paragraphs, a list): the tables' paste laid them over
 *  that cell and the ones after it, words and all (real-use round 11). They go in on the cell's one line, formatting
 *  kept. Null for one run of text, which the editor pastes itself. (The slice was parsed for a cell, so each
 *  paragraph already sits in a cell of its own.) */
function oneLine({ schema, selection }: EditorState, slice: Slice): Slice | null {
  if (!(selection instanceof TextSelection) || !selection.$from.parent.isTextblock || !inTable(selection.$from)) return null;
  const runs: PMNode[][] = [];
  slice.content.descendants((n) => {
    if (!n.isTextblock) return true;
    const run: PMNode[] = [];
    n.forEach((c) => void run.push(c.type.name === "hardbreak" ? schema.text(" ") : c));
    if (run.length) runs.push(run);
    return false;
  });
  if (runs.length < 2) return null;
  return new Slice(Fragment.from(schema.nodes.paragraph!.create(null, runs.flatMap((r, i) => (i ? [schema.text(" "), ...r] : r)))), 1, 1);
}

const inTable = ($p: ResolvedPos) => {
  for (let d = $p.depth; d > 0; d--) if ($p.node(d).type.name === "table") return true;
  return false;
};

/** What an empty block says while the caret is on it, as in Notion: the empty line that / turns, and
 *  the kind of an empty heading, list item, to-do, quote or toggle title. Shown only while the note
 *  has focus (CSS), never saved. */
export function hintFor(state: EditorState): string | null {
  const { selection: s, doc } = state;
  const $c = s.$from;
  const n = $c.parent;
  if (!s.empty || n.content.size || !n.isTextblock || n.type.spec.code) return null;
  // An empty note shows its own placeholder.
  if (doc.childCount === 1 && $c.depth === 1) return null;
  if (n.type.name === "heading") return `Heading ${Math.min(3, Number(n.attrs.level))}`;
  if (n.type.name === "toggle_summary") return "Toggle";
  if (n.type.name !== "paragraph") return null;
  const up = $c.depth > 1 ? $c.node(-1) : null;
  if (up?.type.name === "list_item" && $c.index(-1) === 0) return up.attrs.checked != null ? "To-do" : "List";
  if (up?.type.name === "blockquote" && up.childCount === 1) return "Quote";
  if (up?.type.name === "table_cell" || up?.type.name === "table_header") return null;
  // The iPhone has a + over its keyboard.
  return PHONE ? null : "Type / for blocks";
}

export const emptyHints = $prose(
  () =>
    new Plugin({
      props: {
        decorations: (state) => {
          const hint = hintFor(state);
          if (!hint) return null;
          const $c = state.selection.$from;
          return DecorationSet.create(state.doc, [Decoration.node($c.before(), $c.after(), { class: "empty-hint", "data-hint": hint })]);
        },
      },
    }),
);

/** Whether the caret sits after a backtick still open on its line: the words typed next are about to be inline code. */
export function tickOpen(state: EditorState): boolean {
  const { $from, empty } = state.selection;
  if (!empty || !$from.parent.isTextblock || $from.parent.type.spec.code) return false;
  let ticks = 0;
  $from.parent.nodesBetween(0, $from.parentOffset, (n, pos) => {
    if (n.isText && !n.marks.some((m) => m.type.name === "inlineCode")) ticks += (n.text!.slice(0, Math.max(0, $from.parentOffset - pos)).match(/`/g) ?? []).length;
  });
  return ticks % 2 === 1;
}

/** Inline code is typed as written (F1381): the Mac's autocorrect made `"x" -- y` between
 *  backticks into `“x” — y`, and went back over finished code too as he typed on along its line. So the caret's
 *  line says no to spelling, autocorrect and capitals, as a code block does, while a backtick is open on it or it
 *  holds inline code; prose on that line is typed as written too, and every other line stays the Mac's. WebKit
 *  reads this from the line, never from the `<code>`, so nothing finer holds. Tried in the real window and dropped:
 *  the line given back at the closing backtick (the Mac then corrected the new code), and refusing the Mac's
 *  replacements inside code, however exactly (it asks again at every key, and the spaces and marks typed next
 *  landed at the end of the line); before those, rewriting the words at the closing backtick. */
export const tickAsTyped = $prose(
  () =>
    new Plugin({
      props: {
        decorations: (state) => {
          const $c = state.selection.$from;
          if (!$c.parent.isTextblock || $c.parent.type.spec.code) return null;
          let code = false;
          $c.parent.forEach((n) => { if (n.marks.some((m) => m.type.name === "inlineCode")) code = true; });
          if (!code && !tickOpen(state)) return null;
          return DecorationSet.create(state.doc, [Decoration.node($c.before(), $c.after(), { spellcheck: "false", autocorrect: "off", autocapitalize: "off" })]);
        },
      },
    }),
);

/** Notion's click below the note: the caret on a new empty line at its end, or on the empty line it already ends in
 *  (so clicks never stack blank lines). A line left empty saves as nothing. */
export function lineAtEnd(state: EditorState) {
  const { doc, schema } = state;
  const last = doc.lastChild;
  const tr = state.tr;
  if (!(last && last.type === schema.nodes.paragraph && !last.content.size)) tr.insert(doc.content.size, schema.nodes.paragraph!.create());
  return tr.setSelection(TextSelection.atEnd(tr.doc));
}
