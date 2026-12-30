// A quoted heading is drawn in the editor but is not a part of his own note.
import assert from "node:assert/strict";
import { noteParts } from "../../packages/core/src/note-parts";
const src = (f: string) => Bun.file(new URL("../../apps/desktop/src/" + f + ".tsx", import.meta.url)).text();
const phone = await src("SkillPage"), mac = await src("skill/SkillDesk"), helper = await src("skill/Margin");
const { Window } = await import(Bun.resolveSync("happy-dom", import.meta.dir + "/../../apps/desktop"));
const w = new Window();
for (const k of ["window", "document", "HTMLElement", "Node", "MutationObserver", "getComputedStyle", "KeyboardEvent", "DOMParser"]) {
  const value = w[k];
  (globalThis as any)[k] = typeof value === "function" && /^[a-z]/.test(k) ? value.bind(w) : value;
}
(globalThis as any).requestAnimationFrame = (f: () => void) => setTimeout(f, 0);
const { createEditor } = await import("../../apps/desktop/src/editor/editor");
const text = "## First\n\n> ## Quoted heading\n> Excerpt from a book\n\n## **Second**\n\nMy conclusion.";
const parts = noteParts(text);
const box = document.body.appendChild(document.createElement("div"));
const host = box.appendChild(document.createElement("div"));
host.className = "note-editor";
const editor = await createEditor(host, text, () => {});
const drawn = [...box.querySelectorAll<HTMLElement>(".note-editor :is(h1,h2,h3)")];
let landed = "";
for(const h of drawn) h.scrollIntoView = () => {landed=h.textContent ?? ""};
const code = helper.slice(helper.indexOf("export const plain"), helper.indexOf("const cited")).replaceAll("export ","");
const ts = new Bun.Transpiler({loader:"ts"});
const run = new Function("box","parts","results",ts.transformSync(`
  ${code}
  const i = 1, pageRef = {current:box}, noteParts_ = parts, noteCol = pageRef;
  const pinned = {}, setPart = () => {};
  const openNote = cb => cb();
  ${phone.match(/const headings = .*;/)![0]}
  ${phone.match(/const toPart = \(i: number\) => openNote[\s\S]*?\n  \}\);/)![0]}
  ${mac.match(/const h = box && \(headingsOf\(box, parts\)\[i\].*;/)![0]}
  results.mac = {label:${mac.match(/<Contents parts=\{parts.map\(.*?text: (.*?) \}/)![1]!.replace("p.heading","parts[i].heading")}, target:h.textContent};
  const p = parts[i];
  results.phone = {label:${phone.match(/noteParts_\.map\(.*?text: (.*?) \}/)![1]}};
  toPart(i);
`));
const results:any = {};
run(box,parts,results);
await editor.destroy();
await w.happyDOM.close();
results.phone.target = landed;
console.log({parts:parts.map(p=>p.heading),drawn:drawn.map(h=>h.textContent),...results});
assert.deepEqual(results.mac,{label:"Second",target:"Second"});
assert.deepEqual(results.phone,results.mac,"A tap on the second Contents row should reach the second part, not a quotation");
