// bun codex-out/state/maple.ts pin|archive|status|skills
// Actual shared screen actions, ordering, store, list reads and history. Only the command transport and React setters are fakes.
import { createStore } from "../../apps/desktop/src/store";
import { sourceLists } from "../../apps/desktop/src/source-rows";
import { sourceActions } from "../../apps/desktop/src/list-actions";
import { History } from "../../apps/desktop/src/history";
import type { Item, Skill } from "../../apps/desktop/src/ore";
import type { Notify } from "../../apps/desktop/src/util";

const mode = process.argv[2] ?? "pin";
let seed = 42191;
const draw = (n: number) => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) >>> 8) % n;
const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
async function trial(fail: boolean[], skills: Skill[]) {
  const store = createStore(), history = new History();
  const writes: string[] = [];
  let active: Item[] = [], archive: Item[] = [];
  const disk = { id: "a", skills: [], title: "A", type: "article", status: "reading", captured_at: "2026-01-01T00:00:00Z" } as unknown as Item;
  const notify: Notify = (message, _, undo, redo) => {
    const step = { message, undo: undo!, redo };
    if (undo) history.push(step);
    return Object.assign(() => history.forget(step), { undo: () => { history.take(step); }, hold: (p: Promise<unknown>) => history.hold(step, p) });
  };
  let busy = 0;
  function ore<T>(...args: string[]): Promise<T> {
    const run = async () => {
      if (args[0] === "ls") {
        const items = [structuredClone(disk)];
        return args.includes("--ids") ? items : { items, unavailable: [] };
      }
      const i = writes.push(args.join(" ")) - 1;
      await pause(draw(4));
      if (fail[i]) throw Error("library busy");
      if (args[0] === "pin") disk.pinned_at = args.includes("--undo") ? undefined : args[3];
      else if (args[0] === "archive") disk.archived_at = args.includes("--undo") ? undefined : new Date().toISOString();
      else if (args[0] === "status") disk.status = args[2] as Item["status"];
      else if (args[0] === "edit" && args[2] === "--skills") disk.skills = args[3]!.split(",").filter(Boolean);
      else throw Error("unexpected command " + args);
      return structuredClone(disk);
    };
    busy++;
    const p = (run() as Promise<T>).finally(() => { busy--; });
    return args[0] === "ls" ? p : store.writing(["sources/a"], p);
  }
  const list = sourceLists({ store, ore,
    items: v => { active = typeof v === "function" ? v(active) : v; },
    archived: v => { archive = typeof v === "function" ? v(archive) : v; },
    error: message => { if (message) throw Error(message); },
  });
  const actions = sourceActions({ ore, skills, items: f => { active = f(active); }, archived: f => { archive = f(archive); },
    change: c => list.listChange(notify, c), reloadSkills() {} });
  await list.refresh();
  const act = (i: number) => {
    const row = active[0] ?? archive[0]!;
    if (mode === "pin") return actions.pin(row);
    if (mode === "archive") return row.archived_at ? actions.restore(row) : actions.archive(row);
    if (mode === "status") return actions.moveTo(row, row.status === "done" ? "reading" : "done");
    if (mode === "skills") return actions.fileUnder(row, skills[i]!);
    throw Error("unknown pair");
  };
  const first = act(0);
  await Promise.resolve(); // first is in flight before the second tap
  const ok = await Promise.all([first, act(1)]);
  await pause(0);
  const snapshot = (i: Item) => ({ pinned: !!i.pinned_at, archived: !!i.archived_at, status: i.status, skills: i.skills });
  const shown = () => snapshot((active[0] ?? archive[0])!);
  const fresh = async () => snapshot((await ore<Item[]>("ls", "--ids", "a"))[0]!);
  const beforeUndo = { shown: shown(), fresh: await fresh(), undo: history.undoName };
  const mismatch = JSON.stringify(beforeUndo.shown) !== JSON.stringify(beforeUndo.fresh);
  if (mode === "skills" && history.canUndo) {
    history.undo();
    do { await pause(0); } while (busy);
  }
  const after = { shown: shown(), fresh: await fresh(), undo: history.undoName };
  // Each successful tick adds one distinct skill. Undo removes the last successful tick.
  const expected = skills.filter((_, i) => ok[i]).slice(0, -1).map(k => k.id);
  const bad = mismatch || (mode === "skills" && (JSON.stringify(expected) !== JSON.stringify(after.fresh.skills) ||
    JSON.stringify(after.shown) !== JSON.stringify(after.fresh)));
  return { bad, ok, writes, beforeUndo, after, expectedSkills: mode === "skills" ? expected : undefined };
}

let failures = 0;
const counts = new Map<string, { trials: number; bad: number }>();
for (let i = 0; i < 32; i++) {
  const fail = i === 0 ? [true, mode !== "skills"] : [!!draw(2), !!draw(2)];
  const skills = (draw(2) ? ["x", "y"] : ["y", "x"]).map(id => ({ id, name: id, priority: "P2" as const }));
  const result = await trial(fail, skills);
  const key = result.ok.map(x => x ? "saved" : "refused").join("/");
  const rows = counts.get(key) ?? { trials: 0, bad: 0 };
  rows.trials++;
  if (result.bad) {
    if (rows.bad++ === 0) console.log(mode, JSON.stringify(result));
    failures++;
  }
  counts.set(key, rows);
}
console.log(mode, Object.fromEntries(counts));
if (failures) throw Error(mode + " disagrees with a fresh read or the saved changes after Undo in " + failures + "/32 trials");
