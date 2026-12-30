import * as io from "node:fs"
import {join,resolve} from "node:path"
import {createRequire} from "node:module"
import {paired} from "./paired"
import assert from "node:assert/strict"
const lib={root:process.env.ORE_LIBRARY!}
const root=resolve(lib.root,"..")
assert(root.startsWith(import.meta.dir+"/bench-"))
const core=resolve("packages/core/src")+"/"
  const src=io.readFileSync(core+"cards.ts","utf8")
    .replace('from "zod"', 'from "'+createRequire(core+"cards.ts").resolve("zod")+'"')
    .replace('import { localMarkdownNames','import { fileStamp, localMarkdownNames')
    .replace('path: z.string(), mtime:', 'path: z.string(), stamp: z.string().optional(), mtime:')
    .replace('const fingerprint = { path, mtime:', 'const fingerprint = { path, stamp: fileStamp(stat), mtime:')
    .replace('if (had && had.mtime', 'if (had?.meta && had.stamp === fingerprint.stamp && had.mtime')
    .replace("const members = uniqueCards(", `
    const ids = files.flatMap(f => f.meta ? [f.meta.id] : []);
    if (new Set(ids).size !== ids.length) return listCards(lib).filter(c=>c.meta.item===item);
    const members = uniqueCards(`)
    .replaceAll('from "./','from "'+core);
  io.writeFileSync(join(root,"cards.ts"),src);
  const updated=await import(join(root,"cards.ts"));
  // Copy the actual selection, resolved ID, state and skill filters, and JSON
  // projection. Supply already validated options as simple function arguments.
  const command=io.readFileSync(resolve(core,"../../cli/src/cmd-study.ts"),"utf8");
  const select=command.slice(command.indexOf("const stateOf = cardStates(lib);"),command.indexOf("text: cards.length ? table("));
  const json=command.split("\n").find(x=>x.startsWith("const cardJson ="))!;
  assert.ok(select.includes("const cards = listCards(lib).filter("));
  const wrapper=(code:string,mod:string)=>`
    import {relative} from "node:path";
    import {cardStates,listCards} from "${mod}";
    import {findItem} from "${core}items.ts";
    ${json}
    const str=(s:string)=>s;
    export function read(lib,f) {
      const state=f.state;
      ${code}
      };
    }
  `;
  const revised=select.replace("const cards = listCards(lib).filter(","const cards = listCards(lib, item).filter(");
  for(const [file,code,mod] of [["before",select,core+"cards.ts"],["naive",revised,core+"cards.ts"],["safe",revised,join(root,"cards.ts")]])
    io.writeFileSync(join(root,file+".ts"),wrapper(code,mod));
  const before=(await import(join(root,"before.ts"))).read;
  const naive=(await import(join(root,"naive.ts"))).read;
  const safe=(await import(join(root,"safe.ts"))).read;
const {listCards}=await import(core+"cards.ts")
const cs=listCards(lib), item=cs[Math.floor(cs.length/2)].meta.item
console.log({exercises:cs.length,matching:before(lib,{item}).data.length})
const cache=join(lib.root,".index/cards-by-source.json")
const test=(name:string,prep?)=>paired(name,()=>before(lib,{item}),()=>safe(lib,{item}),11,1,prep)
test("02 cold membership",()=>io.rmSync(cache,{force:true}))
test("02 warm")
