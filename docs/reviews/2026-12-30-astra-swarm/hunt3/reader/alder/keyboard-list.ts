import {createRequire} from "node:module";
import assert from "node:assert/strict";
const desktop = createRequire(process.cwd() + "/apps/desktop/package.json");
const {Window} = desktop("happy-dom");
const {createElement} = desktop("react");
const {renderToStaticMarkup} = desktop("react-dom/server");
const Markdown = desktop("react-markdown").default;
const gfm = desktop("remark-gfm").default;
const win = new Window();
for (const k of ["document","NodeFilter","Node","Range","HTMLElement"]) globalThis[k] = win[k];
const {blocksOf,textRange}=await import("../../../apps/desktop/src/Focus");
const {paragraphRange}=await import("../../../apps/desktop/src/snap");
let count=0;
for (const gap of ["","\n"]) for(const label of ["Retrieval", "復習","اختبار"]) {
  const body = "Intro.\n\n- "+label+"\n"+gap+"  - Practice\n  - Feedback\n- End.";
  const root=document.createElement("article");
  root.innerHTML=renderToStaticMarkup(createElement(Markdown,{remarkPlugins:[gfm],skipHtml:true},body));
  document.body.appendChild(root);
  const keyboard=blocksOf(root).map(el=>textRange(el,el)?.toString());
  const parentText = root.querySelector("li p")?.firstChild ?? root.querySelector("li").firstChild;
  const byTap=paragraphRange(parentText)?.toString();
  console.log({loose:!!gap,label,byTap,keyboard});
  assert.equal(byTap,label);
  assert.ok(keyboard.includes("Practice")&&keyboard.includes("Feedback"));
  if(!keyboard.includes(label))count++;
  root.remove();
}
assert.equal(count,0,"D86: every visible text block must be individually selectable with arrows and H");
