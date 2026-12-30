// bun codex-out/state/maple-reader-remove.ts
// Actual annotation log, UI history and locked command's patch / reply. One synthetic source per trial, no CLI process.
import { mkdtempSync, rmSync } from "node:fs";
import { addHighlight, reviseAnnotation, readAnnotations, annotationRevs, type AnnotationPatch } from "../../packages/core/src/annotations";
import { marksOf, markText, type Mark, type MarkField } from "../../packages/core/src/marks";
import type { Item } from "../../packages/core/src/items";
import { highlights } from "../../apps/desktop/src/highlights";
import { History } from "../../apps/desktop/src/history";

process.env.ORE_DEVICE = "example";
const snapshot = (a: ReturnType<typeof addHighlight>) => ({ note: markText(a, "keep"), marks: marksOf(a) });
async function trial(stale: boolean) {
  const dir = mkdtempSync(import.meta.dir + "/maple-reader-tmp-");
  try {
    const item = { dir, body: "A passage to mark.", meta: { id: "book" } } as Item;
    const a = addHighlight(item, { exact: "A passage", intent: "keep", note: "original" });
    const history = new History();
    const calls: string[][] = [];
    const hl = highlights({
      run: async <T>(...args: string[]) => {
        if (args[0] !== "annotate" || args[1] !== a.id) throw Error(args.join(" "));
        calls.push(args.slice(2));
        // Only the flags exercised by highlights.step (cmd-items.ts:452–479).
        const row = annotationRevs(dir).at(-1)!;
        const val = (flag: string) => args.includes("--" + flag) ? args[args.indexOf("--" + flag) + 1] :
          args.find(v => v.startsWith("--" + flag + "="))?.slice(flag.length + 3);
        const patch: AnnotationPatch = { status: val("status") as AnnotationPatch["status"] };
        const field = val("field") as MarkField | undefined;
        if (val("marks") !== undefined) patch.marks = val("marks")!.split(",").filter(Boolean) as Mark[];
        if (val("note") !== undefined) {
          const old = markText(row, field ?? "keep");
          const note = val("note")!;
          const merged = val("note-was") !== undefined && old && old !== val("note-was") && old !== note;
          patch.note = (merged ? [old, note].filter(Boolean).join("\n\n") : note) || undefined;
        }
        return reviseAnnotation(item, row, patch, field) as T;
      },
      show() {}, landed() {}, label: s => s, unsaved: new Map(), page: () => ({ on() {}, off() {} }),
      notify: (message, _, undo, redo) => {
        const step = { message, undo: undo!, redo };
        if (undo) history.push(step);
        return Object.assign(() => history.forget(step), { undo() {}, hold: (p: Promise<unknown>) => history.hold(step, p) });
      },
    });
    hl.read(readAnnotations(item), false);
    // A second writer changes the passage between the Reader's last read and Remove.
    reviseAnnotation(item, a, { marks: ["card"], note: "new thought" }, "keep");
    if (!stale) hl.read(readAnnotations(item), true);
    const before = snapshot(readAnnotations(item)[0]!);
    await hl.remove(a.id);
    if (readAnnotations(item).length) throw Error("missing removal");
    const deletionReceipt = snapshot(annotationRevs(dir).at(-1)!);
    history.undo();
    await new Promise<void>(ok => setTimeout(ok, 0));
    const actual = snapshot(readAnnotations(item)[0]!);
    const screen = snapshot(hl.find(a.id)!);
    console.log(JSON.stringify({ stale, before, deletionReceipt, calls, actual, screen }));
    return JSON.stringify(before) === JSON.stringify(actual) && JSON.stringify(actual) === JSON.stringify(screen);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
for (const stale of [false,true]) if (!await trial(stale)) throw Error("Undo Remove discarded a newer note and mark");
