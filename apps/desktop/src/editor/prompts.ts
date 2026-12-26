import { keydownHandler } from "@milkdown/kit/prose/keymap";
import { Plugin, PluginKey, TextSelection, type Command } from "@milkdown/kit/prose/state";
import { DecorationSet } from "@milkdown/kit/prose/view";

/** The scaffold's lines, as node decorations mapped through his edits: the heading first, then the
 *  prompt lines, each carrying its prompt. */
export const ghosts = new PluginKey<DecorationSet>("ore-ghosts");

/** ↵ at the end of a prompt's line goes to the next prompt while that one is still empty, as in a form: a new
 *  paragraph there stacked every answer under the first prompt. Shift-↵ breaks the line; the last prompt's ↵ is
 *  the note's own. */
export const nextPrompt: Command = (state, dispatch) => {
  const { $from, empty } = state.selection;
  if (!empty || $from.depth !== 1 || $from.parentOffset < $from.parent.content.size) return false;
  const lines = ghosts.getState(state)?.find().sort((a, b) => a.from - b.from) ?? [];
  const at = lines.findIndex((d) => d.from === $from.before());
  const next = at < 0 ? undefined : lines[at + 1];
  if (!next || state.doc.nodeAt(next.from)?.content.size) return false;
  dispatch?.(state.tr.setSelection(TextSelection.create(state.doc, next.from + 1)).scrollIntoView());
  return true;
};

export const ghostPlugin = () =>
  new Plugin<DecorationSet>({
    key: ghosts,
    state: {
      init: () => DecorationSet.empty,
      apply: (tr, set) => tr.getMeta(ghosts) ?? set.map(tr.mapping, tr.doc),
    },
    props: { decorations: (state) => ghosts.getState(state) ?? null, handleKeyDown: keydownHandler({ Enter: nextPrompt }) },
  });
