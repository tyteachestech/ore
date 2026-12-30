// bun codex-out/state/elm-use.ts
// In-process Tauri bridge handles the same flags as cmd-items.ts:597. No AI or CLI.
import { join } from "node:path";
import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import assert from "node:assert/strict";
import { initLibrary } from "../../packages/core/src/init";
import { addTry, listTries, markTried, planTry, tryView } from "../../packages/core/src/tries";

const root = mkdtempSync(join(import.meta.dir, "elm-lib-"));
process.env.ORE_LIBRARY = root;
process.env.ORE_NO_ENRICH = "1";
try {
  mkdirSync(join(root, ".git")); // initLibrary won't spawn git init
  const lib = await initLibrary(root, [{ id: "writing", name: "Writing", priority: "P2" }]);
  const { Window } = await import(Bun.resolveSync("happy-dom", import.meta.dir + "/../../apps/desktop"));
  const window = new Window();
  for (const k of ["window", "document", "HTMLElement", "Element", "Node", "navigator", "CSS", "localStorage",
    "MutationObserver", "ResizeObserver", "getComputedStyle", "requestAnimationFrame", "cancelAnimationFrame",
    "addEventListener", "removeEventListener", "matchMedia"]) {
    const v = window[k];
    Object.defineProperty(globalThis, k, { configurable: true, writable: true,
      value: typeof v === "function" && /^[a-z]/.test(k) ? v.bind(window) : v });
  }
  const { writeUse } = await import("../../apps/desktop/src/Forge");
  const { History } = await import("../../apps/desktop/src/history");
  let seed = 6931, failAt = 0, undos = 0;
  const random = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0);
  window.__TAURI_INTERNALS__ = { invoke: async (_: string, { args }: { args: string[] }) => {
    assert.equal(args[0], "tried");
    assert(!args.includes("--line"));
    await Bun.sleep(random() % 5);
    const flag = (k: string) => args.find(s => s.startsWith("--" + k + "="))?.slice(k.length + 3);
    const undo = args.includes("--undo");
    if (undo && ++undos === failAt) throw new Error("Disk full");
    const { item, tried } = await markTried(lib, args[1]!, {
      undo, reflection: flag("text"), next: flag("next"), again: args.includes("--again"),
      ifPlan: flag("if-plan"), at: flag("at"), last: flag("last"), mine: args.includes("--mine")
    });
    return tryView(item, tried);
  }};
  const bad: unknown[] = [];
  for (const mode of ["normal", "late use", "late plan", "failed second write"]) {
    undos = 0;
    failAt = mode === "failed second write" ? 2 : 0;
    const { tried: { id } } = await addTry(lib, { skill: "writing", plan: "Ask for feedback (" + mode + ")" });
    const read = () => listTries(lib, { skill: "writing" }).find(t => t.id === id)!;
    await markTried(lib, id, { again: true, reflection: "First use" });
    const before = read();
    const action = writeUse(before, "This use", false, "Ask for specifics");
    await action.run();
    if (mode === "late use") await markTried(lib, id, { again: true, reflection: "New use from other device" });
    if (mode === "late plan") await planTry(lib, id, { plan: "New plan from other device" });
    let finish!: (message: string) => void;
    const history = new History((_, e) => finish(String(e)), () => finish("success"));
    history.push({ message: action.msg, undo: action.undo, redo: action.run });
    const undo = () => new Promise<string>(res => { finish = res; assert(history.undo()); });
    const result = await undo();
    const inspect = () => {
      const t = read();
      return { status: t.status, plan: t.note, uses: t.uses?.map(u => u.reflection) ?? [], last: t.reflection };
    };
    const after = inspect();
    const retry = mode === "failed second write" && result.includes("Disk full") ? await undo() : undefined;
    const final = inspect();
    console.log({ mode, result, after, retry, final });
    const safe = mode === "late use" ? final.uses.includes("New use from other device")
      : mode === "late plan" ? final.plan === "New plan from other device"
      : final.status === "open" && final.plan === before.note && final.uses.join() === "First use";
    if (!safe) bad.push(mode);
  }
  await window.happyDOM.close();
  assert.deepEqual(bad, [], "Undo lost later work or changed an older use");
} finally {
  rmSync(root, { recursive: true, force: true });
}
