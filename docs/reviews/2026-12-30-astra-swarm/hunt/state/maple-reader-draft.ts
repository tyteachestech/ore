// bun codex-out/state/maple-reader-draft.ts
// Only the command transport and browser storage API are fakes. Reader.tsx:4999-5007 records each keystroke.
import { highlights, draftKey, type Field } from "../../apps/desktop/src/highlights";
import { readerSource } from "../../apps/desktop/src/reader-source";
import { kept, flushKept } from "../../apps/desktop/src/util";
import { markText, withMarkText } from "../../packages/core/src/marks";
import type { Annotation } from "../../apps/desktop/src/ore";

const storage = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
  getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => storage.set(k, v),
} });
Object.assign(globalThis, { window: { setTimeout }, addEventListener() {},
  requestAnimationFrame: (cb: Function) => setTimeout(() => cb(performance.now()), 0) });
const tick = () => new Promise<void>(ok => setTimeout(ok, 0));

async function trial(field: Field, slow: boolean) {
  const storageKey = "ore.highlight-note-unsaved-" + field + "-" + slow;
  const key = draftKey("saved", field);
  type Draft = { note: string; was: string };
  const drafts = kept<Draft>(storageKey);
  let disk = { id: "saved", exact: "words", start: 0, end: 5, marks: ["question","apply"], intent: "question", status: "open" } as Annotation;
  let send!: () => void, started!: () => void;
  const gate = new Promise<void>(ok => { send = ok; });
  const writing = new Promise<void>(ok => { started = ok; });
  const run = async <T>(...args: string[]) => {
    if (args[0] === "annotate") {
      const text = args.find(v => v.startsWith("--note="))!.slice(7);
      started();
      await gate;
      disk = withMarkText(disk, field, text);
      return structuredClone(disk) as T;
    }
    if (args[0] === "show") return { id: "book", body: "words", title: "Book", skills: [], annotations: [structuredClone(disk)] } as T;
    if (args[0] !== "opened") throw Error(args.join(" "));
    return undefined as T;
  };
  const reader = (unsaved: typeof drafts) => highlights({ run, unsaved, show() {}, landed() {}, label: i => i,
    notify: () => Object.assign(() => {}, { undo() {}, hold() {} }), page: () => ({ off() {}, on() {} }) });
  const hl = reader(drafts);
  hl.read([structuredClone(disk)], false);
  drafts.set(key, { was: "", note: "A" });
  const save = hl.setNote("saved", "A", field);
  await writing;
  if (!slow) { send(); await save; }
  // Reopen on the value now shown, keep typing, leave the popup open.
  drafts.set(key, { was: markText(hl.find("saved")!, field), note: "A plus new thought" });
  if (slow) { send(); await save; }
  await flushKept();
  const reopened = kept<Draft>(storageKey);
  const after = reader(reopened);
  const source = readerSource({ run, highlights: after, drafts: reopened, recheck: async () => {},
    error(e) { if (e) throw Error(e); }, giveUp() {}, first() {}, show() {} });
  const close = source.open("book", { warn() {}, reload() {}, changed() {} });
  await tick();
  await after.allSaved();
  close();
  const result = { field, slow, shownAfterReopen: markText(after.find("saved")!, field), savedAfterReopen: markText(disk, field) };
  console.log(JSON.stringify(result));
  return result.savedAfterReopen === "A plus new thought" && result.shownAfterReopen === result.savedAfterReopen;
}
let failures = 0;
for (const f of ["keep", "question", "apply"] as const) for (const slow of [false, true]) if (!await trial(f, slow)) failures++;
if (failures) throw Error("A previous save lost newer typed words in " + failures + " of 6 trials");
