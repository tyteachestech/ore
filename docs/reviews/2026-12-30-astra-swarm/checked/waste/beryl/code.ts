// Exact syntax colouring path up to the CSS paint. Happy DOM supplies text nodes and ranges.
import { strict as assert } from "node:assert";
import { Window } from "../../../apps/desktop/node_modules/happy-dom/lib/index.js";
const w = new Window();
for (const k of ["document","NodeFilter","Range"]) Object.defineProperty(globalThis,k,{configurable:true,value:w[k]});
const raw=await Bun.file(import.meta.dir+"/../../../apps/desktop/src/Code.tsx").text();
const snippet=raw.slice(raw.indexOf("let lowlight:"),raw.indexOf("/** A code block in a source"))
  .replace('import("lowlight")','import("../../../apps/desktop/node_modules/lowlight/index.js")')
  .replace('function colour(', 'export function colour(')
  .replace("void loadLowlight()", "return loadLowlight()")
  .replace("new Map<Kind, Range[]>()", "new Measure()")
  .replace("blocks.set(code, byKind);","return byKind;").replace("repaint();","");
const deps=`
import { tokens } from "../../../apps/desktop/src/code-tokens";
class Measure extends Map {
  arrays = 0;
  copied = 0;
  set(k,v) {
    const previous=this.get(k);
    if (v!==previous) {
      this.arrays++;
      if(previous)this.copied+=previous.length;
    }
    return super.set(k,v);
  }
}
`;
const runs=[];
for(const fix of [false,true]){
  const path=import.meta.dir+(fix?"/colour-after.ts":"/colour-before.ts");
  const patched=snippet.replace("byKind.set(t.kind, [...(byKind.get(t.kind) ?? []), r]);","const group = byKind.get(t.kind); if(group) group.push(r); else byKind.set(t.kind,[r]);");
  assert.notEqual(patched,snippet);
  await Bun.write(path,deps+(fix?patched:snippet));
  runs.push((await import(path)).colour);
}
for(const rows of [128,1024]){
  const code=w.document.createElement("code");
  code.textContent=JSON.stringify(Array.from({length:rows},(_,i)=>({id:i,name:"line-"+i,score:i+1})),null,2);
  let previous;
  for(const colour of runs) {
    const got=await colour(code,"json",()=>true);
    const ranges=[...got].map(([k,rs])=>[k,rs.map((r:any)=>[r.startOffset,r.endOffset])]);
    const count=ranges.reduce((n,[k,arr])=>n+arr.length,0);
    assert(count>0);
    if(previous)assert.deepEqual(ranges,previous);
    console.log({rows,bytes:code.textContent.length,fix:!!previous,count,kinds:got.size,rangeArrays:got.arrays,priorRangeSlotsCopied:got.copied});
    previous=ranges;
  }
}
await w.happyDOM.close();
