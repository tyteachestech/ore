// bun codex-out/state/maple-reader-changes.ts
import { highlights } from "../../apps/desktop/src/highlights";
import { History } from "../../apps/desktop/src/history";
import { MARKS, marksOf, hasMark, withMarks, type Mark } from "../../packages/core/src/marks";
import type { Annotation } from "../../apps/desktop/src/ore";
const tick = () => new Promise<void>(r => setTimeout(r, 0));
let seed = 811;
const random = (n: number) => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) >>> 8) % n;

async function trial(mode: "toggle" | "remove" | "undo", mark: Mark, fail: boolean[]) {
  let disk = {id:"a", rev:1, status:"open", intent:"keep", exact:"passage", start:0, end:7, marks:[]} as Annotation;
  if (mode !== "toggle") disk = withMarks(disk, [mark]);
  const history = new History();
  const pending: (()=>void)[] = [];
  let writes = 0;
  const hl = highlights({
    run: async <T>(...args: string[]) => {
      const at = writes++;
      await new Promise<void>(r => pending.push(r));
      if (fail[at]) throw Error("Save refused");
      if (args.includes("--mark")) {
        const target = args[args.indexOf("--mark")+1]! as Mark;
        const on = args[args.indexOf("--enabled")+1] === "true";
        disk = withMarks(disk, on ? [...marksOf(disk), target] : marksOf(disk).filter(m => m !== target));
      } else if (args.includes("--status")) disk = { ...disk, status: args.includes("deleted") ? "deleted" : "open" };
      else throw Error(args.join(" "));
      return structuredClone(disk) as T;
    },
    show() {}, landed() {}, label: s => s, page: () => ({on(){},off(){}}), unsaved:new Map(),
    notify: (message, _, undo, redo) => {
      const step = { message, undo: undo!, redo };
      if (undo) history.push(step);
      return Object.assign(() => history.forget(step), { undo() {}, hold(p: Promise<unknown>) { history.hold(step, p); } });
    },
  });
  hl.read([structuredClone(disk)], false);
  if (mode !== "toggle") {
    const remove = hl.remove("a");
    await tick();
    if (mode === "undo") { pending.shift()!(); await remove; history.undo(); await tick(); }
    const fresh = () => disk.status === "deleted" ? [] : [disk];
    // Finish.tsx:397–400 takes one count as soon as allSaved resolves.
    const count = () => [fresh().length, fresh().filter(a => hasMark(a,"question")).length];
    const atFinish = hl.allSaved().then(count);
    await tick();
    pending.shift()!();
    await tick();
    const shown = await atFinish;
    console.log({mode, shown, fresh:count()});
    return JSON.stringify(shown) === JSON.stringify(count());
  }
  const action = () => hl.setIntent("a", mark, !hasMark(hl.find("a")!, mark));
  const x = action();
  await tick();
  const y = action();
  for (let i = 0; i < random(3); i++) await tick();
  pending.shift()!(); await x; await tick();
  pending.shift()!(); await y;
  await hl.allSaved();
  const shown = marksOf(hl.find("a")!);
  return JSON.stringify(shown) === JSON.stringify(marksOf(disk));
}
const results: Record<string,{trials:number,bad:number}> = {};
for (let i = 0; i < 34; i++) {
  const mode = i === 0 ? "remove" : i === 1 ? "undo" : "toggle";
  const fail = i < 2 ? [] : [!!random(2),!!random(2)];
  const key = mode + " " + fail.map(f => f ? "refused" : "saved").join("/");
  const res = results[key] ??= {trials:0,bad:0};
  res.trials++;
  if (!await trial(mode, i < 2 ? "question" : MARKS[random(3)]!, fail)) res.bad++;
}
console.log(results);
if (Object.values(results).some(s=>s.bad)) throw Error("Reader disagreed with fresh marks or Finish counted before saves landed");
