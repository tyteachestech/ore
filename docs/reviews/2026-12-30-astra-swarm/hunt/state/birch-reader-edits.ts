// bun codex-out/state/birch-reader-edits.ts
import { addHighlight, readAnnotations, reviseAnnotation } from "../../packages/core/src/annotations";
import { hasMark, marksOf, markText, type Mark } from "../../packages/core/src/marks";
import { highlights } from "../../apps/desktop/src/highlights";
import { History } from "../../apps/desktop/src/history";
import { join } from "node:path";
import { mkdtempSync, rmSync } from "node:fs";
process.env.ORE_DEVICE = "birch";
globalThis.requestAnimationFrame ??= fn => Number(setTimeout(() => fn(0), 0));
const tick = () => new Promise<void>(r => setImmediate(r));
let seed = 27041;
const pick = (n: number) => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) >>> 4) % n;
const delay = async () => { for (let i = pick(4); i; i--) await tick(); };
async function trial(kind: "note" | "mark", failed: number) {
  const dir = mkdtempSync(join(import.meta.dir, "birch-reader-edit-"));
  try {
    const item = { dir, meta: { id: "book" }, body: "A short paragraph." } as never;
    const which: Mark = (["card", "question", "apply"] as const)[pick(3)]!;
    const orig = addHighlight(item, { exact: "short", intent: "keep", note: kind === "note" ? "Original" : undefined });
    const events: string[] = [], history = new History((_, e) => events.push(String(e)));
    let release!: () => void, count = 0;
    const gate = new Promise<void>(r => release = r);
    const hl = highlights({
      run: async <T>(...a: string[]) => {
        if (a[0] !== "annotate") throw Error("Unexpected command");
        const step = ++count;
        if (step === 1) await gate;
        await delay();
        events.push(a.slice(2).join(" "));
        if ((step === 1 && failed & 1) || (step === 2 && failed & 2)) throw Error("Refused " + step);
        const current = readAnnotations(item)[0]!;
        if (a[2] === "--mark") {
          const enabled = a[5] === "true";
          return reviseAnnotation(item, current, { marks: enabled ? [...marksOf(current), which] : marksOf(current).filter(k => k !== which) }) as T;
        }
        // Match the CLI merge for notes (cmd-items.ts:464–470).
        const note = a.find(x => x.startsWith("--note="))!.slice(7);
        const was = a.find(x => x.startsWith("--note-was="))!.slice(11);
        const stored = markText(current, "keep");
        const merged = !!stored && stored !== was && stored !== note;
        return { ...reviseAnnotation(item, current, { note: merged ? [stored, note].filter(Boolean).join("\n\n") : note }, "keep"), merged } as T;
      },
      notify: (message, _kind, undo, redo) => {
        if (!undo) events.push(message);
        const step = { message, undo: undo ?? (async () => {}), redo };
        if (undo) history.push(step);
        return Object.assign(() => history.forget(step), { undo: () => { history.take(step); }, hold: (write: Promise<unknown>) => history.hold(step, write) });
      },
      show() {}, landed() {}, label: x => x, page: () => ({ off() {}, on() {} }), unsaved: new Map(),
    });
    hl.read(readAnnotations(item), false);
    const a = kind === "note" ? hl.setNote(orig.id, "First") : hl.setIntent(orig.id, which, true);
    await delay();
    const b = kind === "note" ? hl.setNote(orig.id, "Second") : hl.setIntent(orig.id, which, false);
    release();
    await Promise.all([a, b]);
    const value = (r: typeof orig) => kind === "note" ? markText(r, "keep") : hasMark(r, which);
    const inspect = () => ({ visible: value(hl.find(orig.id)!), fresh: value(readAnnotations(item)[0]!) });
    const landed = inspect();
    if (!(failed & 2)) {
      history.undo();
      for (let n = 0; n < 7; n++) await tick();
    }
    const end = inspect();
    const expected = failed & 1 ? value(orig) : kind === "note" ? "First" : true;
    const bad = landed.visible !== landed.fresh || end.visible !== expected || end.fresh !== expected;
    return { bad, events, landed, end, expected };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
let n = 0;
for (const kind of ["mark", "note"] as const) for (const failed of [0,1,2,3]) {
  const rows = [];
  for (let i = 0; i < 8; i++) rows.push(await trial(kind, failed));
  const bad = rows.filter(x => x.bad);
  n += bad.length;
  console.log(kind, ["both save, Undo", "first refused, Undo", "second refused", "both refused"][failed], bad.length + "/8 wrong", JSON.stringify(bad[0] ?? {}));
}
if (n) throw Error(n + " wrong mark or note results");
