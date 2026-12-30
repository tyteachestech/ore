import {rmSync as removeScratch} from "node:fs";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { initLibrary } from "../../packages/core/src/init.ts";
import { TYLER_SKILLS } from "../../packages/core/src/skills.ts";
import { getNotes, setNotes, appendNote } from "../../packages/core/src/notes.ts";

process.env.ORE_NO_ENRICH = "1";
const folder = process.env.ORE_LIBRARY = mkdtempSync(join(import.meta.dir, "elm-notes-"));
process.on("exit", () => removeScratch(folder, {recursive:true, force:true}));
const lib = await initLibrary(folder, TYLER_SKILLS);
const ref = { skill: "learning" };
// No app or browser. As in notes-hook.test.ts, run the shared hook headlessly.
// The transport runs core's real writes, including the three-way merge.
const dep = createRequire(join(import.meta.dir, "../../apps/desktop/package.json"));
const { Window } = dep("happy-dom");
const w = new Window();
for (const k of ["window", "document", "HTMLElement", "Node", "MutationObserver", "getComputedStyle", "navigator", "localStorage", "CustomEvent"]) {
  const v = w[k];
  Object.defineProperty(globalThis, k, { configurable: true, writable: true,
    value: typeof v === "function" && /^[a-z]/.test(k) ? v.bind(w) : v });
}
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
w.__TAURI_INTERNALS__ = { invoke: async (_, { args, stdin }) => {
  assert.equal(args[0], "notes");
  assert.equal(args[1], "--skill=learning");
  if (args.includes("--stdin")) {
    const {set,base} = JSON.parse(stdin);
    return setNotes(lib,ref,set,base);
  }
  if (args[2]?.startsWith("--append=")) return appendNote(lib,ref,args[2].slice(9),args[3].slice(10),undefined,Number(args[4].slice(5))-1);
  return getNotes(lib,ref);
}};
const React = dep("react"), {act} = React;
const {createRoot} = dep("react-dom/client");
const {useNotes} = await import("../../apps/desktop/src/Notes.tsx");
let seed = 471;
const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2**32);
const totals = { merge: 0, duplicate: 0 }, lost = { merge: 0, duplicate: 0 };
try {
  for (let i=0;i<12;++i) {
    const kind = random() < .5 ? "merge" : "duplicate";
    const original = "## Recall\n\n- Retrieval beats restudy.\n\n## Example\n\nA classroom " + i;
    const external = original + "\n\nAnother window's lesson " + i;
    await setNotes(lib,ref,original);
    const steps = [];
    const notify = (message, kind, undo, redo) => {
      if (kind === "error") throw new Error(message);
      if (undo) steps.push({message,undo,redo});
      return Object.assign(() => {}, {hold() {}, undo() {}});
    };
    let notes;
    function Probe() { notes = useNotes(ref, notify); return null; }
    const root = createRoot(document.createElement("div"));
    await act(async () => { root.render(React.createElement(Probe)); await Promise.resolve(); });
    assert.equal(notes.text,original);
    let before;
    if (kind === "merge") {
      await act(async () => { notes.edit(original.replace("Retrieval", "Spaced retrieval")); });
      await setNotes(lib,ref,external,original);
      await act(async () => { assert.ok(await notes.flush()); });
      before = getNotes(lib,ref).text;
      assert.equal(before,external.replace("Retrieval", "Spaced retrieval"));
      await act(async () => { root.unmount(); });
      assert.equal(steps.at(-1)?.message, "Edited the note");
      await steps.at(-1).undo();
    } else {
      // Typed question with no citation, finish with words already in the note.
      // QuestionsView.tsx:130,140,145 call these two operations.
      const line = "- Retrieval beats restudy.";
      await act(async () => { assert.ok(await notes.append(line,"Example",1,true)); });
      before = getNotes(lib,ref).text;
      assert.equal(before,original);
      await act(async () => { await notes.strike(line); });
      await act(async () => { root.unmount(); });
    }
    const after = getNotes(lib,ref).text;
    totals[kind]++;
    if (after !== (kind === "merge" ? external : original)) {
      if (!lost[kind]++) console.log({kind,before,after});
    }
  }
} finally { await w.happyDOM.close(); }
console.log({totals,lost});
assert.deepEqual(lost, { merge:0, duplicate:0 }, "Undo must leave another writer's save and preexisting lines intact");
