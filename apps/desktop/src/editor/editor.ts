import { defaultValueCtx, Editor, editorViewCtx, remarkStringifyOptionsCtx, rootCtx, serializerCtx } from "@milkdown/kit/core";
import type { MilkdownPlugin } from "@milkdown/kit/ctx";
import { history } from "@milkdown/kit/plugin/history";
import { clipboard } from "@milkdown/kit/plugin/clipboard";
import { listener, listenerCtx } from "@milkdown/kit/plugin/listener";
import { bulletListSchema, codeBlockAttr, commonmark, inlineCodeInputRule, inlineCodeSchema, linkAttr, linkSchema, remarkPreserveEmptyLinePlugin } from "@milkdown/kit/preset/commonmark";
import { gfm } from "@milkdown/kit/preset/gfm";
import { markRule } from "@milkdown/kit/prose";
import { InputRule } from "@milkdown/kit/prose/inputrules";
import { findWrapping } from "@milkdown/kit/prose/transform";
import { Plugin } from "@milkdown/kit/prose/state";
import { $inputRule, $prose } from "@milkdown/kit/utils";
import { calloutSchema, remarkBlocks, toggleSchema, toggleSummarySchema } from "./blocks";
import { highlightSchema, remarkColors, stringifyColor, textColorSchema, underlineSchema } from "./colors";
import { alonePlugin } from "./alone";
import { blockSelPlugin } from "./blocksel";
import { tickedPlugin } from "./ticked";
import { dragSelPlugin } from "./dragsel";
import { tablePlugin, tableView } from "./tables";
import { mathBlockSchema, mathInlineSchema, mathRule, remarkNoteMath } from "./math";
import { emptyHints, foldPlugin, notionKeys, notionRules, pasteLink, pastePlain, trapTab } from "./notion";

const AS_TYPED = { spellcheck: "false", autocorrect: "off", autocapitalize: "off" };

/** Inline code is typed as written too. The attributes that do it for a code block can't: on a `<code>` in a
 *  paragraph, WebKit stops correcting the prose beside it (seen in the real window). So the Mac's own
 *  replacement (autocorrect, a curly quote, a long dash: each comes as `insertReplacementText`) is refused where it
 *  lands in inline code, or after a backtick still open on the line: those words are code once it closes. */
const codeAsTyped = $prose(() => new Plugin({
  props: {
    handleDOMEvents: {
      beforeinput(view, e) {
        const input = e as InputEvent;
        if (input.inputType !== "insertReplacementText") return false;
        // WebKit can send it with no target range: then it is for the word at the caret.
        const range = input.getTargetRanges?.()[0];
        let pos = view.state.selection.from;
        try { if (range) pos = view.posAtDOM(range.startContainer, range.startOffset); } catch { /* the caret then */ }
        const $pos = view.state.doc.resolve(pos);
        if ($pos.parent.type.spec.code) return false; // a code block says no by itself (AS_TYPED)
        const code = (n: { marks: readonly { type: { spec: { code?: boolean } } }[] } | null | undefined) => !!n?.marks.some((m) => m.type.spec.code);
        const open = ($pos.parent.textBetween(0, $pos.parentOffset).match(/`/g)?.length ?? 0) % 2 === 1;
        if (!open && !code($pos.nodeAfter) && !(code($pos.nodeBefore) && $pos.textOffset > 0)) return false;
        e.preventDefault();
        return true;
      },
    },
  },
}));


const PLAIN: Record<string, string> = { "\u201c": '"', "\u201d": '"', "\u2018": "'", "\u2019": "'", "\u2014": "--", "\u2013": "-", "\u2026": "..." };

/** Milkdown's own rule for `code` between backticks, and one thing more: until the closing backtick the words
 *  are prose, so the Mac has curled their quotes and joined their dashes by then. They go back to what he typed. */
const codeRule = $inputRule((ctx) =>
  markRule(/(?:`)([^`]+)(?:`)$/, inlineCodeSchema.type(ctx), {
    beforeDispatch: ({ match, start, tr }) => {
      const typed = match[1] ?? "";
      const plain = typed.replace(/[\u201c\u201d\u2018\u2019\u2014\u2013\u2026]/g, (c) => PLAIN[c]!);
      if (plain === typed || tr.doc.textBetween(start, start + typed.length) !== typed) return;
      const marks = tr.doc.resolve(start + 1).marks();
      const stored = tr.storedMarks;
      tr.replaceWith(start, start + typed.length, tr.doc.type.schema.text(plain, marks)).setStoredMarks(stored);
    },
  }),
);

/** A Milkdown editor over one note. `onChange` gets the editor's own Markdown after each edit. */
export async function createEditor(root: HTMLElement, markdown: string, onChange: (md: string) => void, plugins: MilkdownPlugin[] = []): Promise<Editor> {
  return Editor.make()
    .config((ctx) => {
      ctx.set(rootCtx, root);
      ctx.set(defaultValueCtx, markdown);
      // The style of his existing notes and of the CLI's appends.
      ctx.update(remarkStringifyOptionsCtx, (o) => ({ ...o, bullet: "-" as const, rule: "-" as const, handlers: { ...o.handlers, oreColor: stringifyColor as never } }));
      // Milkdown empties an `ore:` href in the DOM (an unknown scheme), and copy and Markdown paste both
      // go through that DOM, so the link keeps its destination in `data-ore-href` and is read back from it.
      ctx.set(linkAttr.key, (mark) => (isOre(mark.attrs.href) ? { class: "ore-link", "data-ore-href": mark.attrs.href } : {}));
      // Code is typed as written: without this the Mac's autocorrect turns `"x" -- y` into `“x” — y` and
      // capitalises the first word (found in the real window). Inline code is `codeAsTyped`'s.
      ctx.set(codeBlockAttr.key, () => ({ pre: AS_TYPED, code: {} }));
      ctx.update(linkSchema.key, (prev) => (c) => {
        const spec = prev(c);
        const ore = { tag: "a[data-ore-href]", getAttrs: (dom: HTMLElement) => { const href = dom.getAttribute("data-ore-href"); return isOre(href) ? { href, title: dom.getAttribute("title") } : false; } };
        return { ...spec, parseDOM: [ore, ...(spec.parseDOM ?? [])] };
      });
      ctx.get(listenerCtx).updated((c) => onChange(c.get(serializerCtx)(c.get(editorViewCtx).state.doc)));
    })
    .use(remarkBlocks)
    .use(remarkColors)
    .use(remarkNoteMath)
    // Before the keymaps, so selected blocks get their keys first.
    .use(codeAsTyped)
    .use(blockSelPlugin)
    .use(dragSelPlugin)
    .use(tickedPlugin)
    .use(tablePlugin)
    .use(foldPlugin)
    .use(notionKeys)
    // Before the presets' own rules, which would take a shortcut first and do it otherwise.
    .use(notionRules)
    // Before the tables' own paste, which spreads lines pasted in a cell over the cells after it.
    .use(pastePlain)
    // Without it an empty paragraph saves as nothing, not as a `<br />` line.
    .use(codeRule)
    .use(commonmark.filter((p) => !remarkPreserveEmptyLinePlugin.includes(p) && p !== inlineCodeInputRule))
    .use(gfm)
    .use(tableView)
    .use([toggleSummarySchema, toggleSchema, calloutSchema, highlightSchema, textColorSchema, underlineSchema, mathInlineSchema, mathBlockSchema].flat())
    .use(taskRule)
    .use(mathRule)
    .use(history)
    .use(listener)
    .use(alonePlugin)
    .use(emptyHints)
    .use(pasteLink)
    .use(clipboard)
    .use(plugins)
    .create()
    .then((e) => (trapTab(root), e));
}

const isOre = (href: unknown): href is string => typeof href === "string" && href.startsWith("ore:");

/** Notion's to-do shortcut: `[]`, `[ ]` or `[x]` then a space at the start of a line makes a
 *  checkbox item, also outside a list (GFM's own rule only works inside one). Saves as `- [ ]`. */
const taskRule = $inputRule((ctx) =>
  new InputRule(/^\[([ xX]?)\]\s$/, (state, match, start, end) => {
    const checked = match[1]!.toLowerCase() === "x";
    const $start = state.doc.resolve(start);
    for (let d = $start.depth; d > 0; d--) {
      const node = $start.node(d);
      if (node.type.name !== "list_item") continue;
      if (node.attrs.checked != null) return null;
      return state.tr.delete(start, end).setNodeMarkup($start.before(d), undefined, { ...node.attrs, checked });
    }
    const tr = state.tr.delete(start, end);
    const range = tr.doc.resolve(start).blockRange();
    const wrap = range && findWrapping(range, bulletListSchema.type(ctx));
    if (!range || !wrap) return null;
    tr.wrap(range, wrap);
    const item = tr.doc.nodeAt(range.start + 1)!;
    return tr.setNodeMarkup(range.start + 1, undefined, { ...item.attrs, checked });
  }),
);

export type Trigger = { kind: "link" | "slash" | "date"; query: string; /** Characters typed for it, trigger included. */ typed: number };

/** The menu the text before the caret opens: `[[` for links, `/` for blocks, `@` for dates. `/` opens
 *  at a line start, after a space, or right after an inline node such as a diagram ("￼", the
 *  placeholder `textBetween` gives a leaf), which is where the caret lands after ⌃End. */
export function menuTrigger(before: string): Trigger | null {
  const link = before.match(/\[\[([^[\]\n]{0,40})$/);
  if (link) return { kind: "link", query: link[1]!, typed: link[0].length };
  // Words after the slash take single spaces, as Notion's do ("/heading 2"), and a hyphen or a dot inside
  // them ("/to-do", "/1.", F435); "/ " and a double space close it, and the note closes it
  // once no row answers a query with a space or such a mark in it, so "/etc folder" stays prose.
  const slash = before.match(/(?:^|[\s￼])\/((?:[a-z0-9#][a-z0-9#.-]*(?: [a-z0-9#][a-z0-9#.-]*)* ?)?)$/i);
  if (slash && slash[1]!.length <= 24) return { kind: "slash", query: slash[1]!, typed: slash[1]!.length + 1 };
  // @ at the start of a word: Notion's dates (an email address has a letter before it).
  const date = before.match(/(?:^|[\s([{])@([a-z0-9 -]{0,16})$/i);
  return date ? { kind: "date", query: date[1]!, typed: date[1]!.length + 1 } : null;
}

/** Whether a `/` menu row answers what was typed after the slash: a part of its label (letters and digits
 *  only, so "todo" finds "To-do list"), or the start of one of the names Notion takes (`/h1`, `/#`, `/hr`). */
export function slashMatch(label: string, names: readonly string[], query: string): boolean {
  const q = query.toLowerCase().replace(/[^a-z0-9#]/g, "");
  return !q || label.toLowerCase().replace(/[^a-z0-9]/g, "").includes(q) || names.some((n) => n.startsWith(q));
}

/** The editor's Markdown for its current document. */
export const markdownOf = (editor: Editor): string => editor.action((ctx) => ctx.get(serializerCtx)(ctx.get(editorViewCtx).state.doc));
