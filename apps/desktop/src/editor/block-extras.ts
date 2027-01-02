import type { Node as PMNode } from "@milkdown/kit/prose/model";
import { type EditorState, TextSelection, type Transaction } from "@milkdown/kit/prose/state";
import { diagramName } from "./blocks";
import type { Block } from "./blockops";

// What a block's menu offers past its kind: a callout's sign, a code block's language, a to-do list's ticks.

/** The callouts he can pick, saved as `> [!tip]` (Obsidian's names; GitHub draws the first four). */
export const CALLOUTS = [
  { kind: "note", label: "Note" },
  { kind: "tip", label: "Tip" },
  { kind: "important", label: "Important" },
  { kind: "warning", label: "Warning" },
  { kind: "question", label: "Question" },
  { kind: "example", label: "Example" },
];

/** The languages a code block can be coloured as, by the name its fence takes. */
export const LANGUAGES = [
  { id: "", label: "Plain text" },
  { id: "bash", label: "Shell" },
  { id: "css", label: "CSS" },
  { id: "go", label: "Go" },
  { id: "html", label: "HTML" },
  { id: "java", label: "Java" },
  { id: "javascript", label: "JavaScript" },
  { id: "json", label: "JSON" },
  { id: "markdown", label: "Markdown" },
  { id: "python", label: "Python" },
  { id: "rust", label: "Rust" },
  { id: "sql", label: "SQL" },
  { id: "swift", label: "Swift" },
  { id: "typescript", label: "TypeScript" },
  { id: "yaml", label: "YAML" },
];

export const setAttr = (state: EditorState, b: Block, name: string, value: string): Transaction => state.tr.setNodeAttribute(b.from, name, value);

/** Where the picture of a block that is only a picture stands in it, or null. A drawing has its own menu. */
export function pictureIn(b: Block): number | null {
  const img = b.node.childCount === 1 ? b.node.firstChild! : null;
  return b.node.type.name === "paragraph" && img?.type.name === "image" && !diagramName(String(img.attrs.src ?? "")) ? 1 : null;
}

/** The list a block is, or is an item of: a to-do's menu works on the whole of its list. */
function listOf(doc: PMNode, b: Block): { from: number; node: PMNode } | null {
  if (b.item) {
    const $p = doc.resolve(b.from);
    return { from: $p.before(), node: $p.parent };
  }
  return b.node.type.name === "bullet_list" ? { from: b.from, node: b.node } : null;
}

/** The ticked to-dos of the list the block is in, nested ones too, by where they start; one inside another counts once. */
export function tickedIn(doc: PMNode, b: Block): { from: number; to: number }[] {
  const list = listOf(doc, b);
  const out: { from: number; to: number }[] = [];
  list?.node.descendants((n, pos) => {
    if (n.type.name !== "list_item" || n.attrs.checked !== true) return true;
    const from = list.from + 1 + pos;
    out.push({ from, to: from + n.nodeSize });
    return false;
  });
  return out;
}

/** Every to-do in the list unticked, for a checklist he uses again. */
export function untick(state: EditorState, b: Block): Transaction | null {
  const list = listOf(state.doc, b);
  if (!list) return null;
  const tr = state.tr;
  list.node.descendants((n, pos) => void (n.type.name === "list_item" && n.attrs.checked === true && tr.setNodeAttribute(list.from + 1 + pos, "checked", false)));
  return tr;
}

/** The ticked to-dos out of the list; a list left with nothing goes whole, leaving an empty line. */
export function dropTicked(state: EditorState, b: Block): Transaction | null {
  const list = listOf(state.doc, b);
  if (!list) return null;
  const gone = tickedIn(state.doc, b);
  let tr = state.tr;
  for (const g of [...gone].reverse()) {
    const $g = tr.doc.resolve(g.from);
    // The last item of a list takes the list with it, and so on up, never leaving an empty list behind.
    if ($g.parent.childCount > 1) tr = tr.delete(g.from, g.to);
    else if ($g.depth <= 1) tr = tr.replaceWith($g.before(), $g.after(), state.schema.nodes.paragraph!.create());
    else tr = tr.delete($g.before(), $g.after());
  }
  return tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(list.from + 1, tr.doc.content.size))));
}
