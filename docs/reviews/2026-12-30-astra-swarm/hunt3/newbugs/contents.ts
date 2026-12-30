// VITE_PHONE=1 bun codex-out/newbugs/contents.ts
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { noteParts } from "../../packages/core/src/note-parts";
const { Window } = await import(Bun.resolveSync("happy-dom", import.meta.dir + "/../../apps/desktop"));
const w = new Window();
for (const key of ["window","document","HTMLElement","Element","Node","MutationObserver","getComputedStyle","KeyboardEvent","DOMParser","NodeFilter","CSS","localStorage","dispatchEvent","CustomEvent","Event","addEventListener","removeEventListener","requestAnimationFrame","cancelAnimationFrame","matchMedia"]) {
  const value = w[key];
  globalThis[key] = typeof value === "function" && /^[a-z]/.test(key) ? value.bind(w) : value;
}
const { createEditor, markdownOf } = await import("../../apps/desktop/src/editor/editor");
const { mathViews } = await import("../../apps/desktop/src/editor/math");
const { headingsOf, plain } = await import("../../apps/desktop/src/skill/Margin");
const note = "## Introduction\n\nRead the proof.\n\n## Area $$r^2$$\n\nSquare the radius.\n\n## [Spacing](https://example.org/wiki/Spacing_(learning))\n\nRecall it later.\n\n## Conclusion\n\nCompare the examples.";
const page = document.body.appendChild(document.createElement("div"));
const host = page.appendChild(document.createElement("div"));
host.className = "note-editor";
const ed = await createEditor(host, note, () => {}, mathViews(()=>{}));
const parts = noteParts(markdownOf(ed));
const drawn = [...host.querySelectorAll("h2")];
assert.equal(parts.length, 4);
assert.equal(drawn.length, 4);
let landed = -1;
drawn.forEach((h,i)=>h.scrollIntoView=()=>{landed=i;});
console.log("Saved headings", parts.map(p=>p.heading), "drawn words", drawn.map(h=>h.textContent));
const ts = new Bun.Transpiler({loader:"ts"});
const result = {};
for (const rev of ["4e4f32f9b","HEAD"]) {
  const src = execFileSync("git",["show",rev+":apps/desktop/src/SkillPage.tsx"],{encoding:"utf8"});
  // Same extraction as the patch's skill-contents.test.ts. On a note already open, a tap runs toPart immediately.
  const code = src.slice(src.indexOf("const parts = useMemo(() => noteParts_"),src.indexOf("const cites = useMemo"));
  const view = new Function("box","noteParts_","headingsOf","plain",ts.transformSync(`
    const pageRef={current:box}, noteCol=pageRef, useMemo=fn=>fn(), onNote=true;
    const pinned={}, setPart=()=>{};
    ${code}
    return {parts,toPart};`))(page,parts,headingsOf,plain);
  result[rev]=view.parts.map((p,i)=>{landed=-1; view.toPart(i);return [p.text,landed];});
}
console.log(result, "(0-based scroll target, -1 means no jump)");
await ed.destroy();
await w.happyDOM.close();
assert.deepEqual(result["4e4f32f9b"].map(p=>p[1]), [0,1,2,3]);
assert.deepEqual(result.HEAD.map(p=>p[1]), [0,1,2,3], "Contents must reach each section, including an equation and a Wikipedia-style link");
