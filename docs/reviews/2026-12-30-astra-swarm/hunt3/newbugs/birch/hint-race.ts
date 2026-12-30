// Two live stores, as in Review and Quick Quiz. Local storage shared, in-memory maps independent.
import { Window } from "../../../apps/desktop/node_modules/happy-dom/lib/index.js";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
const base = process.argv[2] === "base";
if(base) Bun.plugin({name:"base", setup(b) {
  b.onLoad({filter:/\/apps\/desktop\/src\/(util|review-drafts)\.ts$/},({path})=>({
    loader:"ts",contents:execFileSync("git",["show","4e4f32f9b:"+path.slice(process.cwd().length+1)],{encoding:"utf8"})
  }));
}});
const w = new Window();
Object.assign(globalThis,{window:w,document:w.document,localStorage:w.localStorage,addEventListener:w.addEventListener.bind(w)});
const {reviewDrafts} = await import("../../../apps/desktop/src/review-drafts.ts");
const {kept,flushKept} = await import("../../../apps/desktop/src/util.ts");
const c = {id:"same",question:"Why does retrieval work?"}, source = "Practice recalling";
const typed = "My answer in Quick Quiz";
const results = [];
try {
  for (const mode of ["blank","existing","control"]) {
    const key = "ore.review-drafts-"+mode;
    const newWindow = () => reviewDrafts(kept(key));
    const updated = () => w.dispatchEvent(Object.assign(new w.Event("storage"), {key}));
    const quiz = newWindow(), review = newWindow();
    assert.equal(typeof review.hint === "function", !base);
    if (mode==="existing") {
      quiz.keep(c,"Old words");
      await flushKept(false);
      updated();
    }
    review.open(c,source); quiz.open(c,source);
    quiz.keep(c,typed);
    if (mode==="control") { await flushKept(false); updated(); }
    // Before the 300 ms save in the first two trials, after it in the control.
    await Bun.sleep(20);
    // The base Hint only changes component state, with no draft write.
    review.hint?.(c,source,1);
    await Bun.sleep(310);
    updated();
    await flushKept();
    const stored = newWindow().open(c,source);
    results.push({mode,saved:stored?.text,level:stored?.cue?.level});
  }
  console.log(base?"4e4f32f9b":"HEAD",results);
  assert.equal(results.filter(r=>r.saved===typed).length,3,"A hint alone must leave all three drafts intact");
} finally {
  await w.happyDOM.close();
}
