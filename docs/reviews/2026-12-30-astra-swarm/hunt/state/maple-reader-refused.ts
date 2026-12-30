// bun codex-out/state/maple-reader-refused.ts
// Reader retries a failed save on reopen if the draft still names the note on disk.
import { highlights, draftKey, type Field } from "../../apps/desktop/src/highlights";
import { readerSource } from "../../apps/desktop/src/reader-source";
import { markText, withMarkText } from "../../packages/core/src/marks";
import type { Annotation } from "../../apps/desktop/src/ore";
Object.assign(globalThis, { requestAnimationFrame: (cb: Function) => setTimeout(() => cb(performance.now()), 0) });
const tick = () => new Promise<void>(ok => setTimeout(ok, 0));
async function trial(field: Field, failFirst: boolean) {
  let disk = { id: "a", exact: "words", start: 0, end: 5, marks: ["question","apply"], intent: "question", status: "open" } as Annotation;
  const drafts = new Map<string,{was:string;note:string}>();
  const messages: string[] = [];
  let n = 0, release!: () => void;
  const gate = new Promise<void>(r => { release = r; });
  const run = async <T>(...a: string[]) => {
    if (a[0] === "show") return { id:"book", title:"Book", body:"words", skills:[], annotations:[structuredClone(disk)] } as T;
    if (a[0] === "opened") return undefined as T;
    if (a[0] !== "annotate") throw Error(a.join(" "));
    const at = ++n;
    await gate;
    if ((failFirst && at === 1) || at === 2) throw Error("write refused");
    disk = withMarkText(disk, field, a.find(flag => flag.startsWith("--note="))!.slice(7));
    return structuredClone(disk) as T;
  };
  const open = () => highlights({ run, unsaved:drafts, show() {}, landed() {}, label: s => s,
    notify: (msg,kind) => {
      if (kind === "error") messages.push(msg);
      return Object.assign(() => {}, {undo() {},hold() {}});
    }, page: () => ({ on() {}, off() {} }) });
  const initial = open();
  initial.read([structuredClone(disk)], false);
  const save = (note: string) => {
    drafts.set(draftKey("a", field), { was: markText(initial.find("a")!, field), note });
    return initial.setNote("a", note, field);
  };
  const first = save("first");
  await tick();
  const second = save("second");
  release();
  await Promise.all([first,second]);
  const before = { disk: markText(disk,field), screen: markText(initial.find("a")!,field), draft: drafts.get(draftKey("a",field)) };
  const next = open();
  const source = readerSource({ run, highlights: next, drafts, recheck: async () => {}, show() {}, error() {}, giveUp() {}, first() {} });
  const close = source.open("book", { warn() {}, reload() {}, changed() {} });
  await tick(); await next.allSaved(); close();
  const after = { disk:markText(disk,field), screen:markText(next.find("a")!,field) };
  console.log(JSON.stringify({ field,failFirst,before,after,message:messages.at(-1) }));
  return after.disk === "second" && after.screen === "second";
}
let failed = 0;
for (const field of ["keep","question","apply"] as const) for (const fail of [false,true]) if (!await trial(field,fail)) failed++;
if (failed) throw Error("Lost the last draft on reopening after refused writes in " + failed + "/6 trials");
