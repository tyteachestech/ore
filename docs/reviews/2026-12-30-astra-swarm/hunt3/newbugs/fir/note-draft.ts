// bun codex-out/newbugs/fir/note-draft.ts [base]
// One local exercise copied in Finder, its original temporarily unavailable.
// No model runs. Return a deterministic result through enrich's own schema and checker.
import { mkdtempSync, copyFileSync, renameSync, readFileSync } from "node:fs";
import { join, dirname, basename, relative } from "node:path";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
const base = process.argv[2] === "base";
const root = mkdtempSync(join(import.meta.dir, base ? "base-" : "head-"));
process.env.ORE_LIBRARY = root;
process.env.ORE_NO_ENRICH = "1";
process.env.ORE_AI = "disabled";
const loaded: string[] = [];
Bun.plugin({
  name: "source-versions",
  setup(b) {
    if (base) b.onLoad({filter: /\/packages\/core\/src\/(cards|notes|today|db)\.ts$/}, ({path}) => {
      const file = relative(process.cwd(), path);
      loaded.push(file);
      return {contents: execFileSync("git", ["show", "4e4f32f9b:"+file], {encoding:"utf8"}), loader: "ts"};
    });
    b.onLoad({filter: /\/packages\/core\/src\/ai\/adapter\.ts$/}, ({path}) => {
      const src = readFileSync(path, "utf8").replace("export async function runAgent<T>", "async function unusedAgent<T>");
      return {contents: src + "\nexport const runAgent = globalThis.fakeReply;\n", loader: "ts"};
    });
  },
});
const note = "Static friction resists starting motion. Kinetic friction opposes sliding.";
let calls = 0;
globalThis.fakeReply = async (_lib, task) => {
  calls++;
  assert.equal(task.prompt, "enrich");
  assert.equal(task.input.notes, note);
  const data = task.schema.parse({
    prequestions: ["What is friction?", "Why do shoes grip?"],
    skills:["learning"], suggested_skill:null,
    topics: [{slug:"friction", name:"Friction", summary:"Forces between surfaces"}],
    drafts: [{annotation:null, from_notes:true, prequestion:null, kind:"prompt", content_type:"concept",
      question:"How do static and kinetic friction differ?", answer:note, rubric:["Starting motion","Sliding motion"], topics:[]}],
  });
  assert.equal(task.check(data,undefined,1), null);
  return {data, ai:{vendor:"local",model:"fixture",prompt_version:"test"}, usage:{input_tokens:0,output_tokens:0}};
};
const {initLibrary} = await import("../../../packages/core/src/init.ts");
const {createItem,findItem} = await import("../../../packages/core/src/items.ts");
const {setNotes, pendingNotes, readNotes} = await import("../../../packages/core/src/notes.ts");
const {writeNewCard, listCards} = await import("../../../packages/core/src/cards.ts");
const {enrichItem, needsEnrich, enrichError} = await import("../../../packages/core/src/ai/enrich.ts");
if (base) assert(loaded.includes("packages/core/src/cards.ts"),"base cards module not loaded");
const lib = await initLibrary(root,[{id:"learning", name:"Learning", priority:"P1"}]);
const item = await createItem(lib, {type:"article",title:"Friction",body:note,skills:["learning"]});
const id = item.meta.id;
await setNotes(lib,id,note);
const existing = writeNewCard(lib, {kind:"card",item:id,skills:["learning"],topics:[],content_type:"fact",question:"What do we measure force in?",answer:"Newtons.",rubric:[]});
const file = existing.path, copy = file.replace(/\.md$/, " 2.md");
const waiting = join(dirname(file), "."+basename(file)+".icloud");
copyFileSync(file,copy);
renameSync(file,waiting);
const state = () => {
  const source = findItem(lib,id);
  const cards = listCards(lib);
  return {noteIntact:readNotes(source)===note, stamped:!!source.meta.notes_drafted, pending:!!pendingNotes(source), needsWork:needsEnrich(source,cards), exercisesFromNote:cards.filter(c=>c.meta.from==="notes").length, error:enrichError(lib,id)};
};
const before = state();
const run = () => enrichItem(lib,id).then(r=>r.skipped ?? ("created "+r.cards.length), e=>e.message);
const first = await run();
const refused = state();
renameSync(waiting,file);
const retry = await run();
const after = state();
console.log({version:base?"4e4f32f9b":"HEAD", loaded, before, first, refused, retry, after, calls});
assert(calls >= 1 && before.pending && after.noteIntact, "invalid setup");
assert.equal(after.exercisesFromNote,1,"the valid exercise should be present once at latest after the retry");
