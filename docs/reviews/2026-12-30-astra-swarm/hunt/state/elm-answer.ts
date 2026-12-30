// bun codex-out/state/elm-answer.ts
// The skill Questions tab, notes hook and real scratch note file. Simulate only
// the unrelated exercise request and question status, with no AI or CLI.
import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import { initLibrary } from "../../packages/core/src/init";
import { getNotes, setNotes, appendNote } from "../../packages/core/src/notes";
import { noteParts } from "../../packages/core/src/note-parts";

const dep = (s: string) => import(Bun.resolveSync(s, import.meta.dir + "/../../apps/desktop"));
const { Window } = await dep("happy-dom");
const w = new Window();
for (const k of ["window", "document", "HTMLElement", "HTMLTextAreaElement", "Element", "Node", "CustomEvent", "Event",
  "navigator", "CSS", "localStorage", "MutationObserver", "ResizeObserver", "getComputedStyle", "requestAnimationFrame",
  "cancelAnimationFrame", "addEventListener", "removeEventListener", "matchMedia"]) {
  const v = w[k];
  Object.defineProperty(globalThis, k, { configurable: true, writable: true,
    value: typeof v === "function" && /^[a-z]/.test(k) ? v.bind(w) : v });
}
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const { createElement: h, act } = await dep("react");
const { createRoot } = await dep("react-dom/client");
const { QuestionsView } = await import("../../apps/desktop/src/skill/QuestionsView");
const { useNotes } = await import("../../apps/desktop/src/Notes");
const { HintProvider } = await import("../../apps/desktop/src/Hint");
const root = mkdtempSync(join(import.meta.dir, "elm-note-"));
process.env.ORE_LIBRARY = root;
process.env.ORE_NO_ENRICH = "1";
const slot = document.createElement("div");
document.body.append(slot);
const app = createRoot(slot);
try {
  mkdirSync(join(root, ".git")); // avoid spawning git
  const skill = { id: "writing", name: "Writing", priority: "P2" } as const;
  const lib = await initLibrary(root, [skill]);
  const ref = { skill: skill.id };
  const sentence = "Open with a question.";
  const before = "## Openings\n\n- " + sentence;
  await setNotes(lib, ref, before);
  const q = { id: "q", item: "src", item_title: "Openings", typed: true, status: "open",
    exact: "What is a good first line?", answers: [], matches: [] };
  let undo: (() => Promise<void>) | undefined;
  let appends = 0;
  const noop = () => {};
  const notify = (msg: string, kind: string, back?: () => Promise<void>) => {
    if (kind === "error") throw Error(msg);
    if (msg.startsWith("Answered")) undo = back;
    return noop;
  };
  w.__TAURI_INTERNALS__ = { invoke: async (_: string, { args, stdin }: { args: string[], stdin: string }) => {
    const flag = (k: string) => args.find(s => s.startsWith("--" + k + "="))?.slice(k.length + 3);
    if (args[0] === "ls" || args[0] === "cards") return [];
    if (args[0] === "annotate") return q;
    if (args[0] === "answer") return { ...q, answers: flag("text") ? [{ text: flag("text"), ts: "2026-12-30T02:00:00Z" }] : [] };
    assert.equal(args[0], "notes");
    if (args.includes("--stdin")) {
      const { set, base } = JSON.parse(stdin);
      return setNotes(lib, ref, set, base);
    }
    if (flag("append")) {
      ++appends;
      return appendNote(lib, ref, flag("append")!, flag("heading")!, undefined, Number(flag("at")) - 1);
    }
    return getNotes(lib, ref);
  }};
  function Page() {
    const notes = useNotes(ref, notify);
    if (notes.text === null) return null;
    return h(QuestionsView, {
      one: true, skill, qs: { qs: [q], reload: noop }, edits: {}, open: q.id, onOpen: noop,
      noteText: notes.text, parts: noteParts(notes.text), cites: [[]],
      append: notes.append, strike: notes.strike, notify
    });
  }
  await act(async () => app.render(h(HintProvider, null, h(Page))));
  const field = slot.querySelector("textarea")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(w.HTMLTextAreaElement.prototype, "value")!.set!.call(field, sentence);
    field.dispatchEvent(new w.Event("input", { bubbles: true }));
  });
  await act(async () => { slot.querySelector<HTMLButtonElement>(".desk-write .pill-btn")!.click(); });
  assert.equal(appends, 1);
  assert(undo);
  console.log("After saving", getNotes(lib, ref).text);
  assert.equal(getNotes(lib, ref).text, before, "The duplicate append must be a no-op");
  await act(async () => { await undo!(); });
  const after = getNotes(lib, ref).text;
  console.log("After Undo", after);
  assert.equal(after, before, "Undo must keep the line that was already in the note");
} finally {
  await act(async () => app.unmount());
  await w.happyDOM.close();
  rmSync(root, { recursive: true, force: true });
}
