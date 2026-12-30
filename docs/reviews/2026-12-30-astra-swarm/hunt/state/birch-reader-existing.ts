// bun codex-out/state/birch-reader-existing.ts
// Both directions of the same identity error. One highlight in the real core either way.
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { addHighlight, readAnnotations, reviseAnnotation } from "../../packages/core/src/annotations";
import { highlights } from "../../apps/desktop/src/highlights";
import { History } from "../../apps/desktop/src/history";

process.env.ORE_DEVICE = "birch";
const tick = () => new Promise<void>(r => setImmediate(r));
let failures = 0;
for (const elsewhere of [true, false]) {
  const dir = mkdtempSync(join(import.meta.dir, "birch-reader-existing-"));
  try {
    const item = { dir, meta: { id: "book" }, body: "A short paragraph." } as never;
    const history = new History();
    const events: string[] = [];
    let release!: () => void;
    const delay = new Promise<void>(r => release = r);
    const hl = highlights({
      run: async <T>(...a: string[]) => {
        if (a[0] === "highlight") {
          const result = addHighlight(item, { exact: "short", intent: "keep", start: 2 });
          await delay;
          return result as T;
        }
        if (a[0] === "annotate" && a[2] === "--status" && a[3] === "deleted") {
          return reviseAnnotation(item, readAnnotations(item).find(h => h.id === a[1])!, { status: "deleted" }) as T;
        }
        throw Error("Unexpected command " + a.join(" "));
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
    // A different editor has just marked the same words, with a note. No wake yet.
    if (elsewhere) addHighlight(item, { exact: "short", intent: "keep", note: "The other editor's note" });
    const before = readAnnotations(item);
    hl.create(["highlight", "book", "--exact=short", "--intent", "keep", "--start", "2"],
      { id: hl.standIn(), rev: 0, item: "book", ts: "", intent: "keep", exact: "short", start: 2, end: 7, prefix: "", suffix: "", status: "open" }, {
        saved: (_a, was) => { events.push(was ? "assumed existing" : "assumed new"); },
        shown() {}, failed: e => { throw e; },
      });
    // In the second case this is genuinely our new highlight. A wake reads it after append but before our reply.
    if (!elsewhere) hl.read(readAnnotations(item), true, hl.reading());
    release();
    await hl.allSaved();
    await tick();
    const step = history.undo();
    await tick();
    const fresh = readAnnotations(item);
    console.log({ elsewhere, events, step: step?.message ?? null, before: before.map(a => a.note ?? "plain"), afterUndo: fresh.map(a => a.note ?? "plain") });
    if (JSON.stringify(before) !== JSON.stringify(fresh)) failures++;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
if (failures) throw Error(failures + " incorrect highlight ownership decisions");
