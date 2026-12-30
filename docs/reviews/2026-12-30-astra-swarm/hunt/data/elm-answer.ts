import {rmSync as removeScratch} from "node:fs";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { initLibrary } from "../../packages/core/src/init.ts";
import { createItem } from "../../packages/core/src/items.ts";
import { addHighlight, findAnnotation } from "../../packages/core/src/annotations.ts";
import { answerQuestion, listQuestions } from "../../packages/core/src/questions.ts";
import { History } from "../../apps/desktop/src/history.ts";

process.env.ORE_NO_ENRICH = "1";
const folder = process.env.ORE_LIBRARY = mkdtempSync(join(import.meta.dir, "elm-answer-"));
process.on("exit", () => removeScratch(folder, {recursive:true, force:true}));
const lib = await initLibrary(folder);
const dep = createRequire(join(import.meta.dir, "../../apps/desktop/package.json"));
const { Window } = dep("happy-dom");
const w = new Window();
for (const k of ["window", "document", "HTMLElement", "Node", "MutationObserver", "getComputedStyle", "navigator", "localStorage", "CustomEvent"]) {
  const v = w[k];
  Object.defineProperty(globalThis, k, { configurable: true, writable: true,
    value: typeof v === "function" && /^[a-z]/.test(k) ? v.bind(w) : v });
}
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
w.__TAURI_INTERNALS__ = { invoke: async (_, { args }) => {
  if (args[0] === "cards") return [];
  assert.equal(args[0], "answer");
  const values = Object.fromEntries(args.slice(2).map(a => a.slice(2).split("=")));
  return (await answerQuestion(lib, args[1],values)).question;
}};
const React = dep("react"), {act} = React;
const {createRoot} = dep("react-dom/client");
const {useAnswer,announce} = await import("../../apps/desktop/src/Questions.tsx");
let seed = 211;
const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2**32);
const totals = { edit:0, add:0, external:0 }, bad = { edit:0, add:0, external:0 };
try {
  for (let i=0;i<12;++i) {
    const kind = (["edit","add","external"] as const)[Math.floor(random()*3)]!;
    const item = await createItem(lib, { type: "markdown", title: "Recall " + i, body: "What helps memory?" });
    const {id} = addHighlight(item,{exact:item.body.trim(),intent:"question"});
    const original = "Test after class", revised = "Test before class", later = "Test after lunch";
    const saved = (await answerQuestion(lib,id,{text:original})).question;
    const ts = saved.answers![0]!.ts;
    const q = listQuestions(lib).find(q => q.id === id)!;
    const errors = [];
    let drained;
    const h = new History((s,e) => {errors.push(String(e)); drained.resolve();}, () => drained.resolve());
    const notify = (message, kind, undo, redo) => {
      if (kind === "error") throw new Error(message);
      const s = { message,undo,redo };
      h.push(s);
      return Object.assign(() => h.forget(s), {hold() {}, undo() {h.take(s);}});
    };
    let a;
    function Probe() { a = useAnswer({q,notify,onSaved(){}}); return null; }
    const root = createRoot(document.createElement("div"));
    await act(async () => { root.render(React.createElement(Probe)); });
    const edit = text => act(async () => {assert.ok(await a.piece(a.answers[0]).onSave(text));});
    const undo = async () => {
      drained = Promise.withResolvers<void>();
      await act(async () => {assert.ok(h.undo()); await drained.promise;});
    };
    if (kind === "add") announce(q,{question:saved,added:ts,again:["answer",id,"--text="+original]},"contribution",notify,()=>{});
    else await edit(revised);
    if (kind === "external") await answerQuestion(lib,id,{edit:ts,text:later});
    else {
      await edit("");
      await Bun.sleep(3); // a person pressing Undo later than the millisecond of the first write
      await undo();
      assert.equal(findAnnotation(lib,id).annotation.answers?.length,1);
    }
    await undo();
    const result = findAnnotation(lib,id).annotation.answers?.map(x=>x.text) ?? [];
    const expected = kind === "add" ? [] : [kind === "external" ? later : original];
    totals[kind]++;
    if (JSON.stringify(result) !== JSON.stringify(expected)) {
      if (!bad[kind]++) console.log({kind,result,expected,errors,nextUndo:h.undoName});
    }
    await act(async () => { root.unmount(); });
  }
} finally { await w.happyDOM.close(); }
console.log({totals,bad});
assert.deepEqual(bad,{edit:0,add:0,external:0},"Undo must follow a piece through restoration and respect another writer's later edit");
