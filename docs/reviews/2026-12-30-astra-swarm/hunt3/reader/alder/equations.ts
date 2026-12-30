// Run from repo root with bun. Recreate Chunk's Markdown+KaTeX and mark a single list item.
// The same highlighting code serves both devices. Nothing is written.
import {createRequire} from "node:module";
import assert from "node:assert/strict";
const desktop = createRequire(process.cwd() + "/apps/desktop/package.json");
const {Window} = desktop("happy-dom");
const {createElement} = desktop("react");
const {renderToStaticMarkup} = desktop("react-dom/server");
const Markdown = desktop("react-markdown").default;
const gfm = desktop("remark-gfm").default;
const math = desktop("remark-math").default;
const katex = desktop("rehype-katex").default;
const win = new Window();
for (const k of ["document","NodeFilter","Node","Range"]) globalThis[k] = win[k];
const {indexText, sourceSkeleton, sourceQuote, rangeFor, wholeMath} = await import("../../../apps/desktop/src/text");
const {pastStamp, snapRange} = await import("../../../apps/desktop/src/snap");
const labels = ["Solve", "計算", "احسب"];
let failures = 0;
for (const phrase of labels) {
  const lines = Array.from({ length: 20 }, (_,i) => phrase + " $$x+" + (i+10) + "=37$$.");
  const body = lines.map(s => "- " + s).join("\n");
  const root = document.createElement("article");
  root.innerHTML = renderToStaticMarkup(createElement(Markdown, {remarkPlugins:[gfm,[math,{singleDollarTextMath:false}]],rehypePlugins:[[katex,{output:"htmlAndMathml",throwOnError:false}]],skipHtml:true},body));
  document.body.appendChild(root);
  const rows = Array.from(root.querySelectorAll("li"));
  const src = sourceSkeleton(body), index = indexText(root);
  assert.equal(src.chars, index.chars);
  assert.equal(root.querySelectorAll(".katex").length, 20);
  for (const i of [0, 7, 9]) {
    const row = rows[i], range = document.createRange();
    range.setStart(row.firstChild,0);
    range.setEnd(row.lastChild,row.lastChild.data.length);
    const selection = pastStamp(wholeMath(snapRange(range)));
    const expected = {exact:lines[i],start:body.indexOf(lines[i])};
    const saved = sourceQuote(src,body,index,selection);
    const ideal = rangeFor(index,src,body,{...expected,prefix:"",suffix:""});
    const actual = saved && rangeFor(index,src,body,{...saved,prefix:"",suffix:""});
    const locate = r => r ? rows.findIndex(li=>li.contains(r.startContainer))+1 : null;
    const bad = saved?.start !== expected.start || saved?.exact !== expected.exact || locate(ideal)!==i+1 || locate(actual)!==i+1;
    failures += Number(bad);
    console.log({row:i+1,expected,saved,paintCorrectQuoteOnRow:locate(ideal),reopenSavedOnRow:locate(actual),bad});
  }
  root.remove();
}
assert.equal(failures,0,"every equation must save and repaint on its own row");
