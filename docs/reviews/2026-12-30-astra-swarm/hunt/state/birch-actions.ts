// bun codex-out/state/birch-actions.ts [filing|pin|status|archive]
// Only the ore calls are simulated. A fresh list reads from the same saved rows as a write.
import { sourceActions } from "../../apps/desktop/src/list-actions";
import { sourceLists } from "../../apps/desktop/src/source-rows";
import { createStore } from "../../apps/desktop/src/store";
import { History } from "../../apps/desktop/src/history";
import type { Item, Skill } from "../../apps/desktop/src/ore";
import type { Notify } from "../../apps/desktop/src/util";

const tick = () => new Promise<void>((r) => setImmediate(r));
let seed = 12345;
const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
const delay = async () => { for (let n = Math.floor(rand() * 4); n; n--) await tick(); };
const state = (r: Item) => ({ status: r.status, title: r.title, skills: r.skills, pinned: !!r.pinned_at, archived: !!r.archived_at });
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
async function trial(action: string, failSecond: boolean) {
  const store = createStore();
  const original = { id: "a", title: "Original", status: "reading", skills: ["x"], captured_at: "2025-01-01T00:00:00Z" } as Item;
  const disk = structuredClone(original);
  const skills = ["x","y"].map(id => ({ id, name: id, priority: "P2" }) as Skill);
  const history = new History();
  const notify: Notify = ((message, _kind, undo, redo) => {
    if (!undo) return () => {};
    const step = { message, undo, redo };
    history.push(step);
    return () => history.forget(step);
  }) as Notify;
  let release!: () => void;
  const first = new Promise<void>(r => release = r);
  const calls: string[][] = [];
  const read = () => structuredClone(disk);
  const perform = async (...args: string[]) => {
    const [command, , key, val] = args;
    if (command === "ls") {
      const rows = [read()];
      await delay();
      return args.includes("--ids") ? rows : { items: rows, unavailable: [] };
    }
    const at = calls.push(args);
    if (at === 1) await first;
    await delay();
    if (at === 1 || (failSecond && at === 2)) throw new Error("Write refused");
    if (command === "edit" && key === "--skills") disk.skills = val ? val.split(",") : [];
    else if (command === "pin") disk.pinned_at = key === "--undo" ? undefined : val;
    else if (command === "status") disk.status = key as Item["status"];
    else throw Error("Unexpected write " + args.join(" "));
    return read();
  };
  const ore = ((...a: string[]) => a[0] === "ls" ? perform(...a) : store.writing(["sources/a"], perform(...a))) as never;
  let rows: Item[] = [], archived: Item[] = [];
  const lists = sourceLists({
    store, ore, items: v => { rows = typeof v === "function" ? v(rows) : v; },
    archived: v => { archived = typeof v === "function" ? v(archived) : v; }, error: m => { if (m) throw Error(m); },
  });
  const actions = sourceActions({ ore, skills, items: f => { rows = f(rows); }, archived: f => { archived = f(archived); },
    reloadSkills() {}, change: c => lists.listChange(notify, c) });
  await lists.refresh();
  const a = action === "filing" ? actions.fileUnder(rows[0]!, skills[0]!) :
    action === "pin" ? actions.pin(rows[0]!) :
    action === "archive" ? actions.retitle("a", "Original", "Never saved") :
    actions.moveTo(rows[0]!, "done");
  await delay();
  const b = action === "filing" ? actions.fileUnder(rows[0]!, skills[1]!) :
    action === "pin" ? actions.pin(rows[0]!) :
    action === "archive" ? actions.archive(rows[0]!) :
    actions.moveTo(rows[0]!, "reading");
  release();
  const saved = await Promise.all([a,b]);
  if (!same(saved, [false,!failSecond])) throw Error("Unexpected save results " + JSON.stringify(saved));
  for (let i = 0; i < 6; i++) await tick();
  const visible = () => state((rows[0] ?? archived[0])!);
  const beforeUndo = { visible: visible(), fresh: state(read()) };
  if (!failSecond) {
    if (!history.undo()) throw Error("Missing successful step");
    for (let i = 0; i < 10; i++) await tick();
  }
  const end = { visible: visible(), fresh: state(read()), canUndo: history.canUndo };
  const expected = state(original);
  const bad = !same(end.visible, expected) || !same(end.fresh, expected) || end.canUndo;
  return { bad, action, saved, calls, beforeUndo, end, expected };
}

let count = 0;
for (const mode of ["filing", "pin", "status", "archive"]) {
  if (process.argv[2] && process.argv[2] !== mode) continue;
  for (const failSecond of mode === "archive" ? [true] : [true, false]) {
    const samples = [];
    for (let n = 0; n < 8; n++) samples.push(await trial(mode, failSecond));
    const bad = samples.filter(s => s.bad);
    count += bad.length;
    console.log(mode, failSecond ? "both failed" : "first failed, second saved and undone", bad.length + "/8 wrong", JSON.stringify(bad[0] ?? {}));
  }
}
if (count) throw Error(count + " runs did not return to the saved original");
