// bun codex-out/check-parity/pine-notes.ts
// bun codex-out/check-parity/pine-notes.ts link
// In-memory editor as in apps/desktop/test/{kbbar,notion-parity}.test.ts.
import { strict as assert } from "node:assert";
const src = new URL("../../apps/desktop/src/editor/", import.meta.url);
const pkg = (id: string) => import(Bun.resolveSync(id, src.pathname));
const { Window } = await pkg("happy-dom");
const w = new Window();
for (const k of ["window", "document", "HTMLElement", "Node", "MutationObserver", "getComputedStyle", "KeyboardEvent", "DOMParser"]) {
  const v = w[k];
  (globalThis as any)[k] = typeof v === "function" && /^[a-z]/.test(k) ? v.bind(w) : v;
}
(globalThis as any).requestAnimationFrame = (f: () => void) => setTimeout(f, 0);
const { TextSelection } = await pkg("@milkdown/kit/prose/state");
const { editorViewCtx } = await pkg("@milkdown/kit/core");
const { createEditor, markdownOf } = await import("../../apps/desktop/src/editor/editor");
const { barAction, barState } = await import("../../apps/desktop/src/editor/kbbar");
const toolbar = await Bun.file(new URL("KeyboardBar.tsx", src)).text();
const buttons = new Function("s", "cell", "BUTTONS",
  "return (" + toolbar.match(/\{\(cell \? (BUTTONS\.filter[^\n]+)\)\.map\(\(b\) =>/)![0]
    .slice(2).split(").map((b) =>")[0] + ");");

async function edit(md: string, action: "Shift-Tab" | "outdent" | "link") {
  const root = document.createElement("div");
  document.body.appendChild(root);
  const editor = await createEditor(root, md, () => {});
  try {
    editor.action((ctx) => {
      const v: any = ctx.get(editorViewCtx);
      let pos = -1;
      v.state.doc.descendants((node: any, p: number) => {
        if (node.isText && node.text.includes("Keep")) pos = p + node.text.indexOf("Keep") + 4;
      });
      assert(pos > 0);
      v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, pos)));
      if (action === "Shift-Tab") {
        const e = new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, cancelable: true });
        assert(v.someProp("handleKeyDown", (f: any) => f(v, e)));
      } else {
        if (action === "link") assert(v.state.selection.$from.parent.type.spec.code);
        const s = barState(v.state);
        if (!buttons(s, false, [{ a: action }]).length) return;
        const tr = barAction(v.state, action);
        if (tr) v.dispatch(tr);
      }
    });
    return markdownOf(editor).trim();
  } finally {
    await editor.destroy();
    root.remove();
  }
}
if (Bun.argv[2] === "link") {
  const plugin = await Bun.file(new URL("NoteEditor.tsx", src)).text();
  assert.match(plugin, /\$from\.parent\.type\.spec\.code\) return show\(null\)/);
  const md = "```js\nconst Keep = 1\n```";
  const after = await edit(md, "link");
  console.log({ before: md, after });
  assert.equal(after, md, "Link cannot open the picker in a code block and must leave the code untouched");
} else {
  const lines = ["- Parent\n  - Keep", "- Keep", "- [x] Keep", "1. Keep"];
  const results = [];
  for (const before of lines) {
    results.push({ before, mac: await edit(before, "Shift-Tab"), iphone: await edit(before, "outdent") });
  }
  console.log(results);
  assert.equal(results[0].mac, "- Parent\n- Keep");
  assert.equal(results[0].iphone, results[0].mac);
  assert.deepEqual(results.slice(1).map(r => r.mac), lines.slice(1));
  assert.deepEqual(results.map(r => r.iphone), results.map(r => r.mac), "Outdent must preserve a top-level item including its checkbox");
}
