// bun codex-out/state/birch-reader-row.ts
import { readerSource } from "../../apps/desktop/src/reader-source";
import { sourceActions } from "../../apps/desktop/src/list-actions";
import { sourceLists } from "../../apps/desktop/src/source-rows";
import { createStore } from "../../apps/desktop/src/store";
import { History } from "../../apps/desktop/src/history";
import { stepMade, stepLanded } from "../../apps/desktop/src/util";
import type { Doc, Item } from "../../apps/desktop/src/ore";

let failures = 0;
const tick = () => new Promise<void>(r => setImmediate(r));
for (const action of ["pin", "status"]) for (const fail of [false, true]) {
  const store = createStore();
  const history = new History(undefined, stepLanded);
  const disk = { id: "a", status: "done", skills: [], title: "Book", body: "Words", enriched_at: "2026-12-01T01:00:00Z", finished_at: "2026-12-02T01:00:00Z" } as unknown as Doc;
  let rows: Item[] = [], doc: Doc | null = null;
  let checks = 0;
  const read = () => structuredClone(disk);
  const perform = async (...a: string[]) => {
    switch (a[0]) {
      case "show": return read();
      case "ls": return a.includes("--ids") ? [read()] : { items: [read()], unavailable: [] };
      case "opened": return;
    }
    if (a[0] !== action) throw Error("Unexpected command");
    if (fail) throw Error("Save refused");
    if (action === "pin") disk.pinned_at = a[2] === "--undo" ? undefined : a[3];
    else disk.status = a[2] as Doc["status"];
    return read();
  };
  const ore = ((...a: string[]) => a[0] === "ls" || a[0] === "show" ? perform(...a) : store.writing(["sources/a"], perform(...a))) as never;
  const list = sourceLists({
    store, ore, items: v => { rows = typeof v === "function" ? v(rows) : v; },
    archived() {}, error: m => { if (m) throw Error(m); },
  });
  const actions = sourceActions({ ore, skills: [], items: f => { rows = f(rows); }, archived() {}, reloadSkills() {},
    change: c => list.listChange(((message, _kind, undo, redo) => {
      if (!undo) return () => {};
      const step = { message, undo, redo };
      stepMade(step);
      history.push(step);
      return () => history.forget(step);
    }) as never, c) });
  const setDoc = (apply: (cur: Doc | null) => Doc | null) => { doc = apply(doc); };
  const reader = readerSource({
    store, run: ((...a: string[]) => { if (a[0] === "ls") checks++; return ore(...a); }) as never,
    recheck: async () => {}, highlights: { reading: () => 0, read() {}, setNote: async () => {} },
    show: setDoc, error: m => { if (m) throw Error(m); }, giveUp() {}, first() {}, drafts: new Map(),
  });
  await list.refresh();
  const leave = reader.open("a", { warn: m => { throw Error(m); }, reload() {}, changed() {} });
  await tick();
  checks = 0;
  const initial = doc!;
  // Reader.tsx:4235–4239 and 4393–4397 update their doc and delegate the original to App or PhoneApp.
  if (action === "pin") {
    setDoc(cur => cur && { ...cur, pinned_at: cur.pinned_at ? undefined : new Date().toISOString() });
    await actions.pin(initial);
  } else {
    setDoc(cur => cur && { ...cur, status: "reading" });
    await actions.moveTo(initial, "reading");
  }
  await tick();
  if (!fail && !history.undo()) throw Error("Missing undo");
  await tick();
  const visible = (a: Item) => ({ pinned: !!a.pinned_at, status: a.status });
  const fresh = visible(read());
  console.log(action, fail ? "failed" : "saved then undone", { reader: visible(doc!), sources: visible(rows[0]!), fresh, checks });
  if (JSON.stringify(visible(doc!)) !== JSON.stringify(fresh)) failures++;
  leave();
}
if (failures) throw Error(failures + " stale Reader menus");
