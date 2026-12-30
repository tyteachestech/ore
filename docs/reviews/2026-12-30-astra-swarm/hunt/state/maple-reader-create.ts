// bun codex-out/state/maple-reader-create.ts
// Real annotation log. Reorder only another writer, a wake read and delivery of the highlight answer.
import { mkdtempSync, rmSync } from "node:fs";
import { addHighlight, addPoint, reviseAnnotation, readAnnotations, highlightMove } from "../../packages/core/src/annotations";
import type { Item } from "../../packages/core/src/items";
import { highlights } from "../../apps/desktop/src/highlights";
import { History } from "../../apps/desktop/src/history";
import type { Annotation } from "../../apps/desktop/src/ore";
process.env.ORE_DEVICE = "example";
Object.assign(globalThis, { requestAnimationFrame: (cb: Function) => setTimeout(() => cb(performance.now()), 0) });
const tick = () => new Promise<void>(r => setTimeout(r, 0));
type Mode = "new" | "extend" | "point";
async function trial(mode: Mode, crossing: boolean) {
  const dir = mkdtempSync(import.meta.dir + "/maple-reader-tmp-");
  try {
    const item = { dir, meta: { id: "book" }, body: "A passage to mark." } as Item;
    const history = new History();
    let reply!: () => void;
    const gate = new Promise<void>(r => { reply = r; });
    const hl = highlights({
      run: async <T>(...args: string[]) => {
        if (args[0] === "highlight") {
          const ann = mode === "point" ? addPoint(item, { at: 0, note: "thought", intent: "card" }) :
            addHighlight(item, { exact: "A passage to mark", intent: "keep" });
          await gate;
          return ann as T;
        }
        if (args[0] !== "annotate") throw Error(args.join(" "));
        const a = readAnnotations(item)[0]!;
        const move = args.find(v => v.startsWith("--exact="))?.slice(8);
        if (move) return reviseAnnotation(item, a, highlightMove(item, a, move, 0)!) as T;
        if (args.includes("deleted")) return reviseAnnotation(item, a, {status: "deleted"}) as T;
        throw Error(args.join(" "));
      },
      label: s => s, landed() {}, show() {}, unsaved: new Map(), page: () => ({ on() {}, off() {} }),
      notify: (message, _, undo, redo) => {
        const step = { message, undo: undo!, redo };
        if (undo) history.push(step);
        return Object.assign(() => history.forget(step), { undo() {}, hold: (p: Promise<unknown>) => history.hold(step, p) });
      },
    });
    const original = () => addHighlight(item, { exact: "A passage", note: "original thought", intent: "keep" });
    if (mode === "extend" && !crossing) original();
    hl.read(readAnnotations(item), false);
    if (mode === "extend" && crossing) original(); // another writer just before the drag
    const rows = () => readAnnotations(item).map(a => [a.id,a.exact,a.note]);
    const before = rows();
    const tmp = { id: hl.standIn(), rev: 0, intent: "keep", start: 0, end: 17, exact: "A passage to mark", status: "open" } as Annotation;
    const pending = mode === "point" ? hl.point(["highlight","book","--at","0","--note=thought"], { ...tmp, intent:"card", point:true, note:"thought" }) :
      hl.create(["highlight","book","--exact=A passage to mark","--intent","keep"], tmp, { saved() {}, shown() {}, failed(e) { throw e; } });
    // Another screen wakes the Reader after the file changed but before the first call returned.
    if (crossing && mode !== "extend") hl.read(readAnnotations(item), true, hl.reading());
    reply();
    await pending;
    await hl.allSaved();
    const shown = hl.list().length, fresh = rows().length, step = history.undoName;
    history.undo();
    await tick();
    const afterUndo = rows();
    console.log(JSON.stringify({ mode, crossing, shown, fresh, step, before, afterUndo }));
    return shown === fresh && JSON.stringify(before) === JSON.stringify(afterUndo);
  } finally { rmSync(dir, {recursive:true,force:true}); }
}
const errors: string[] = [];
for (const m of ["new", "extend", "point"] as const) for (const cross of [false, true]) if (!await trial(m,cross)) errors.push(m + "/" + cross);
if (errors.length) throw Error("Wrong count or Undo after save in " + errors.join(", "));
