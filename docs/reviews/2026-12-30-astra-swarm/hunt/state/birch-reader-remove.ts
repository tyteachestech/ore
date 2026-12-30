// bun codex-out/state/birch-reader-remove.ts
// Only a scratch source, with the real core's annotation append and fresh read.
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { addHighlight, annotationRevs, readAnnotations, reviseAnnotation, type AnnotationPatch } from "../../packages/core/src/annotations";
import { type Mark, marksOf } from "../../packages/core/src/marks";
import { highlights } from "../../apps/desktop/src/highlights";
import { History } from "../../apps/desktop/src/history";

process.env.ORE_DEVICE = "birch";
const tick = () => new Promise<void>(r => setImmediate(r));
const scratch = mkdtempSync(join(import.meta.dir, "birch-reader-remove-"));
let bad = 0;
try {
  const item = { dir: scratch, meta: { id: "book" }, body: "A short paragraph." } as never;
  const orig = addHighlight(item, { exact: "short", intent: "keep", note: "Old note" });
  const history = new History();
  const calls: string[][] = [];
  let start!: () => void;
  const gate = new Promise<void>(r => start = r);
  const hl = highlights({
    run: async <T>(...args: string[]) => {
      if (args[0] !== "annotate" || args[1] !== orig.id) throw Error("Unexpected command");
      calls.push(args.slice(2));
      const opt = (name: string) => args.find(a => a.startsWith("--"+name+"="))?.slice(name.length + 3);
      const deleting = args[args.indexOf("--status") + 1] === "deleted";
      if (deleting) await gate;
      const patch: AnnotationPatch = { status: deleting ? "deleted" : "open" };
      if (opt("marks") !== undefined) patch.marks = opt("marks")!.split(",").filter(Boolean) as Mark[];
      const current = annotationRevs(scratch).at(-1)!;
      if (opt("note") !== undefined) {
        const note = opt("note")!;
        // Reproduce the CLI's --note-was guard for keep (cmd-items.ts:464-470).
        const merge = opt("note-was") !== undefined && current.note && current.note !== opt("note-was") && current.note !== note;
        patch.note = merge ? [current.note, note].filter(Boolean).join("\n\n") : note;
      }
      return reviseAnnotation(item, current, patch, args.includes("--field") ? "keep" : undefined) as T;
    },
    notify: (message, _kind, undo, redo) => {
      if (!undo) throw Error(message);
      const step = { message, undo, redo };
      history.push(step);
      return Object.assign(() => history.forget(step), { undo: () => { history.take(step); }, hold: (write: Promise<unknown>) => history.hold(step, write) });
    },
    show() {}, landed() {}, label: x => x, page: () => ({ off() {}, on() {} }), unsaved: new Map(),
  });
  hl.read(readAnnotations(item), false);
  // Another editor writes after this Reader last loaded. Delete itself preserves the newer note and mark.
  const newer = reviseAnnotation(item, orig, { note: "New correction", marks: ["card"] }, "keep");
  const remove = hl.remove(orig.id);
  await tick();
  let countAtFinish: number | undefined;
  const finish = hl.allSaved().then(() => { countAtFinish = readAnnotations(item).length; });
  await tick();
  const early = countAtFinish !== undefined;
  start();
  await Promise.all([remove, finish]);
  const deleted = annotationRevs(scratch).at(-1)!;
  if (deleted.note !== newer.note || deleted.status !== "deleted") throw Error("Bad deletion fixture");
  console.log("Finish", { early, countAtFinish, actual: readAnnotations(item).length });
  if (early || countAtFinish !== 0) bad++;
  if (!history.undo()) throw Error("Missing Undo");
  await tick();
  const restored = readAnnotations(item)[0]!;
  const view = (a: typeof orig) => ({ note: a.note, marks: marksOf(a) });
  console.log("Remove and Undo", { before: view(newer), fresh: view(restored), visible: view(hl.find(orig.id)!), calls });
  if (restored.note !== newer.note || !marksOf(restored).includes("card")) bad++;
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
if (bad) throw Error(bad + " mismatches with the real library");
