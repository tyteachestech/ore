import { beforeAll, describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Window } from "happy-dom";

// The notes round-trip set: a note of every shape his library holds (fixtures/notes/, written for Ore: from Ore's own
// editor, Obsidian, a text editor, the phone), opened in the note editor the app uses and saved. Opening and saving
// must give the file back byte for byte, and an edit to one line must change that line and nothing else: a save that
// rewrote lines he never touched (F612) is found here, on every shape, not one sample (editor.test.ts). An image on
// a line with words is left out: the next edit anywhere moves it to a line of its own on purpose (D188).
const w = new Window();
for (const k of ["window", "document", "HTMLElement", "Node", "MutationObserver", "getComputedStyle"] as const) {
  const v = (w as unknown as Record<string, unknown>)[k];
  (globalThis as Record<string, unknown>)[k] = typeof v === "function" && /^[a-z]/.test(k) ? (v as (...a: unknown[]) => unknown).bind(w) : v;
}
(globalThis as Record<string, unknown>).requestAnimationFrame = (f: () => void) => setTimeout(f, 0);

let ed: typeof import("../src/editor/editor");
let core: typeof import("@milkdown/kit/core");
let keep: typeof import("../src/editor/preserve").keepUnedited;
beforeAll(async () => {
  ed = await import("../src/editor/editor");
  core = await import("@milkdown/kit/core");
  ({ keepUnedited: keep } = await import("../src/editor/preserve"));
});

const DIR = join(import.meta.dir, "fixtures/notes");
const NOTES = readdirSync(DIR).filter((f) => f.endsWith(".md") && f !== "README.md").sort();
const EDIT = "Plain line to edit.";

async function open(md: string) {
  const root = document.createElement("div");
  document.body.appendChild(root);
  const editor = await ed.createEditor(root as unknown as HTMLElement, md, () => {});
  return { editor, base: ed.markdownOf(editor) };
}

describe.each(NOTES)("notes round trip: %s", (name) => {
  const md = readFileSync(join(DIR, name), "utf8");

  test("opened and saved without an edit, it is the same bytes", async () => {
    expect(md).toContain(EDIT);
    const { base } = await open(md);
    expect(keep(md, base, base)).toBe(md);
  });

  test("a word typed into one line changes that line only", async () => {
    const { editor, base } = await open(md);
    editor.action((ctx) => {
      const view = ctx.get(core.editorViewCtx);
      let pos = -1;
      view.state.doc.descendants((n: { isText: boolean; text?: string }, p: number) => {
        if (pos < 0 && n.isText && n.text?.startsWith(EDIT)) pos = p;
      });
      expect(pos).toBeGreaterThan(-1);
      view.dispatch(view.state.tr.insertText("Edited: ", pos));
    });
    expect(keep(md, base, ed.markdownOf(editor))).toBe(md.replace(EDIT, `Edited: ${EDIT}`));
  });
});
