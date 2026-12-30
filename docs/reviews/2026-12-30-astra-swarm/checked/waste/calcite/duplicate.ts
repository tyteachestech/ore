// bun codex-out/check-waste/calcite/item.ts
// Run the actual core selection from cards --item before and after using the
// existing per-source list. Includes cache build cost and safe reuse controls.
import {mock} from "bun:test";
import * as fs from "node:fs";
import {join,resolve} from "node:path";
import {createRequire} from "node:module";
import assert from "node:assert/strict";
const root=fs.mkdtempSync(join(import.meta.dir,"items-"));
process.env.ORE_LIBRARY=root;
process.env.ORE_NO_ENRICH="1";
const core=resolve(import.meta.dir,"../../../packages/core/src")+"/", lib={root};
const io={...fs}, cache=join(root,".index","cards-by-source.json");
const exercise=(p:string)=>typeof p==="string" && p.startsWith(root+"/cards/") && p.endsWith(".md");
const empty=()=>({exerciseReads:0,exerciseBytes:0,exerciseStats:0,indexReads:0,indexBytes:0,indexWrites:0,indexWriteBytes:0});
let active=false, counts=empty(), failOnce="", phoneFile="", stamp="";
mock.module("node:fs",()=>({...io,
  readFileSync(p,...args){
    if(p===failOnce){failOnce="";throw Object.assign(Error("temporarily unavailable"),{code:"EBUSY"});}
    const contents=io.readFileSync(p,...args);
    if(active && exercise(p)) {counts.exerciseReads++;counts.exerciseBytes+=Buffer.byteLength(contents);}
    if(active && p===cache) {counts.indexReads++;counts.indexBytes+=Buffer.byteLength(contents);}
    return contents;
  },
  statSync(p,...args){
    const s=io.statSync(p,...args);
    if(active && exercise(p)) counts.exerciseStats++;
    if(p===phoneFile) return {...s,mtimeMs:100,ctimeMs:undefined,diskStamp:stamp};
    return s;
  },
  writeFileSync(p,data,...args){
    if(active && typeof p==="string" && p.includes("/.index/.cards-by-source.json")) {counts.indexWrites++;counts.indexWriteBytes+=Buffer.byteLength(data);}
    return io.writeFileSync(p,data,...args);
  },
}));
try {
  const {createItem}=await import(core+"items.ts");
  const {defaultSkillsYaml}=await import(core+"skills.ts");
  const {writeAtomic}=await import(core+"fsutil.ts");
  const {paths}=await import(core+"library.ts");
  const {writeNewCard,writeCardMeta,readCardFile,listCards}=await import(core+"cards.ts");
  const {recordReview}=await import(core+"study.ts");
  const src=io.readFileSync(core+"cards.ts","utf8")
    .replace('from "zod"', 'from "'+createRequire(core+"cards.ts").resolve("zod")+'"')
    .replace('import { localMarkdownNames','import { fileStamp, localMarkdownNames')
    .replace('path: z.string(), mtime:', 'path: z.string(), stamp: z.string().optional(), mtime:')
    .replace('const fingerprint = { path, mtime:', 'const fingerprint = { path, stamp: fileStamp(stat), mtime:')
    .replace('if (had && had.mtime', 'if (had?.meta && had.stamp === fingerprint.stamp && had.mtime')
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
  writeAtomic(paths.skills(lib),defaultSkillsYaml([{id:"study",name:"Study",priority:"P2"}]));
  const sources=[], examples=[];
  for(let i=0;i<600;i++){
    const item=await createItem(lib,{type:"markdown",title:"Chapter "+i,body:"A retrieval test "+i,skills:["study"]});
    sources.push(item);
    for(let j=0;j<4;j++){
      const c=writeNewCard(lib,{kind:"card",item:item.meta.id,skills:["study"],topics:[],content_type:"fact",question:"What is case "+i+"-"+j+"?",answer:"Recall",rubric:[]});
      if(i<=1)examples.push(c);
    }
  }
  const item=sources[0].meta.id, other=sources[1].meta.id;
  await recordReview(lib,examples[0].meta.id,{rating:3});
  const measure=(fn:typeof before,f={item})=>{
    counts=empty();
    active=true;
    try{return {result:fn(lib,f),cost:counts};}finally{active=false;}
  };
  const baseline=measure(before), cold=measure(safe);
  assert.deepEqual(cold.result,baseline.result);
  console.log(JSON.stringify({baseline:baseline.cost,cold:cold.cost}));
  for(const f of [{item},{item},{item:item.slice(-18)},{item,state:"live",skill:"study"}]){
    const a=measure(before,f),b=measure(safe,f);
    assert.deepEqual(a.result,b.result);
    assert.equal(a.cost.exerciseReads,2400);
    assert.equal(b.cost.exerciseReads,4);
    assert.equal(b.cost.indexWrites,0);
    console.log(JSON.stringify({requested:f.state??(f.item.length===26?"full":"suffix"),rows:a.result.data.length,before:a.cost,warm:b.cost,sameOrderedJSON:true}));
  }
  const compare=(ref=item)=>assert.deepEqual(safe(lib,{item:ref}),before(lib,{item:ref}));
  // Warm timings of the actual command body, with the count switches off.
  const compareTime=()=>{
    const ms=[[],[]]
    for(let i=0;i<5;i++){
      for(const side of i%2 ? [1,0]:[0,1]){
        const call=[before,safe][side]
        const start=performance.now()
        const data=call(lib,{item})
        ms[side].push(Math.round((performance.now()-start)*10)/10)
        assert.deepEqual(data,baseline.result)
      }
    }
    console.log(JSON.stringify({warmMs:ms,medianAndRange:ms.map(r=>{const sorted=r.slice().sort((a,b)=>a-b);return [sorted[2],sorted[0],sorted[4]]})}))
  }
  compareTime();
  const a=examples[0],b=examples[4];
  const copy=a.path.replace(/\.md$/," 2.md");
  io.copyFileSync(a.path,copy);
  writeCardMeta(readCardFile(copy),{...a.meta,item:other});
  compare();compare(other);
  failOnce=a.path
  const desired=before(lib,{item:other}).data
  failOnce=a.path
  const candidate=safe(lib,{item:other}).data
  failOnce=""
  // Re-read all duplicate candidates by dropping to full selection on a duplicate.
  io.writeFileSync(join(root,"guarded.ts"),src.replace("const members = uniqueCards(", `
    const ids = files.flatMap(f => f.meta ? [f.meta.id] : []);
    if (new Set(ids).size !== ids.length) return listCards(lib).filter(c=>c.meta.item===item);
    const members = uniqueCards(`))
  io.writeFileSync(join(root,"repaired.ts"),wrapper(revised,join(root,"guarded.ts")))
  const repaired=(await import(join(root,"repaired.ts"))).read
  failOnce=a.path
  const fallback=repaired(lib,{item:other}).data
  failOnce=""
  console.log(JSON.stringify({preferredFileBusy:true,full:desired.length,trial:candidate.length,fallback:fallback.length}))
  assert.deepEqual(fallback,desired)
  const renamed=join(root,"cards","moved exercise.md");
  io.renameSync(b.path,renamed);
  compare(other);
  const old=io.statSync(renamed);
  io.writeFileSync(renamed,io.readFileSync(renamed,"utf8").replace(other,item));
  io.utimesSync(renamed,old.atime,old.mtime);
  compare();compare(other);
  io.unlinkSync(a.path);
  compare();compare(other);
  writeAtomic(cache,"not JSON");
  compare();compare(other);
  // A transient read failure must not become a permanent absence. Compare
  // naive reuse against the trial that retries a missing membership.
  const failed=examples[2].path;
  io.unlinkSync(cache);failOnce=failed;naive(lib,{item});
  const naiveAfterError=naive(lib,{item}).data.length;
  const recovered=before(lib,{item}).data.length;
  io.unlinkSync(cache);failOnce=failed;safe(lib,{item});compare();
  assert.equal(naiveAfterError,recovered-1);
  // Simulate the phone stat shape with a changed disk stamp and same mtime/size.
  phoneFile=examples[3].path; stamp="first";
  io.unlinkSync(cache);naive(lib,{item});
  const content=io.readFileSync(phoneFile,"utf8");
  io.writeFileSync(phoneFile,content.replace(item,other)); stamp="second";
  const naiveNew=naive(lib,{item:other}).data.length;
  const newCount=before(lib,{item:other}).data.length;
  assert.equal(naiveNew,newCount-1);
  io.writeFileSync(phoneFile,content); stamp="third";compare();
  io.writeFileSync(phoneFile,content.replace(item,other)); stamp="fourth";
  compare();compare(other);
  phoneFile="";
  io.rmSync(sources[0].dir,{recursive:true,force:true});compare();
  console.log(JSON.stringify({duplicatesRenameRestoredMtimeRecoveryDeletedSource:"passed",naiveAfterError,recovered,naiveNew,newCount,safeMatchesFull:true}));
} finally {
  io.rmSync(root,{recursive:true,force:true});
}
