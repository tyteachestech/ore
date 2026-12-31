import { expect, test } from "bun:test";
import { Window } from "happy-dom";
import { editorViewCtx } from "@milkdown/kit/core";
import { TextSelection } from "@milkdown/kit/prose/state";
import { undo } from "@milkdown/kit/prose/history";

const w = new Window();
for (const k of ["window", "document", "HTMLElement", "Node", "MutationObserver", "getComputedStyle"] as const) {
  const v = w[k];
  (globalThis as Record<string, unknown>)[k] = k === "getComputedStyle" ? w.getComputedStyle.bind(w) : v;
}
(globalThis as Record<string, unknown>).requestAnimationFrame = (f: () => void) => setTimeout(f, 0);
const { createEditor, markdownOf } = await import("../src/editor/editor");
const { barAction, barState } = await import("../src/editor/kbbar");

for (const [md, after] of [
  ["- Keep"], ["1. Keep"], ["- [x] Keep"], ["> - Keep"],
  ["<details><summary>T</summary>\n\n- Keep\n\n</details>"],
  ["- Parent\n  - [x] Keep", "- Parent\n- [x] Keep"],
  ["- Parent\n\n  Keep", "- Parent\n\nKeep"],
] as const) {
  test(`phone Outdent lifts one level only: ${md.replaceAll("\n", " ")}`, async () => {
    const root = document.body.appendChild(document.createElement("div"));
    const editor = await createEditor(root, md, () => {});
    try {
      editor.action((ctx) => {
        const v = ctx.get(editorViewCtx);
        v.state.doc.descendants((n, p) => {
          if (n.text === "Keep") v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, p + 2)));
        });
        const tr = barAction(v.state, "outdent");
        expect(!!tr).toBe(!!after);
        expect(barState(v.state)).toMatchObject({ outdent: !!after });
        if (tr && after) {
          v.dispatch(tr);
          expect(markdownOf(editor).trim()).toBe(after);
          expect(v.state.selection.$from.parentOffset).toBe(2);
          expect(undo(v.state, v.dispatch)).toBe(true);
        }
        expect(markdownOf(editor).trim()).toBe(md);
      });
    } finally {
      await editor.destroy();
      root.remove();
    }
  });
}
