// bun codex-out/newbugs/first-key.ts base | intact | broken
// Extract the unmodified searchResults assertions, then run a distinct first-key check
// while the remainder of the list is waiting for a transition. No source files changed.
import { mock } from "bun:test";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
process.env.VITE_PHONE = "1";
const mode = process.argv[2];
assert.ok(["base","intact","broken"].includes(mode));
const app = process.cwd()+"/apps/desktop/";
const pkg = (name:string) => import(Bun.resolveSync(name, app));
const React = await pkg("react");
const { Window }=await pkg("happy-dom");
const test=readFileSync(app+"test/fixtures/native-interaction.tsx","utf8");
const setup=test.slice(test.indexOf("const w = new Window"),test.indexOf("function touchAt("));
const body=test.slice(test.indexOf("async function searchResults()"),test.indexOf("async function searchBack()"));
const ts = new Bun.Transpiler({loader:"tsx",tsconfig:{compilerOptions:{jsx:"react",jsxFactory:"React.createElement"}}});
let changed=false;
const pending:Array<()=>void>=[];
Bun.plugin({name:"controlled-search",setup(b) {
  b.onLoad({filter:/\/apps\/desktop\/src\/Palette\.tsx$/}, ({path})=>{
    const code=readFileSync(path,"utf8");
    const contents=mode==="base"?execFileSync("git",["show","4e4f32f9b:apps/desktop/src/Palette.tsx"],{encoding:"utf8"}):
      mode==="broken"?code.replace("flushSync(() => setArrowing(true))","setArrowing(true)"):code;
    changed=contents!==code;
    return {loader:"tsx",contents};
  });
  // The first trial is exactly the test. For the second trial only, give the keystroke
  // priority over remaining transition work, as cmdk has to do on the first paint.
  b.onLoad({filter:/\/apps\/desktop\/src\/Lite\.tsx$/},({path})=>({
    loader:"tsx",contents:readFileSync(path,"utf8").replace("if (more) startTransition(","if (more) (globalThis.deferRows ?? startTransition)(")
  }));
}});
const execute=async(firstKey:boolean)=>{
  let src=setup+body;
  if (firstKey) src=src.replace(/  assert.ok\(first > 0.*\n  assert.equal\(rows\(\).length, hits.length,.*\n/,"")
    .replace('  await press("End");',`  const start=rows().length;
  await press("End");
  const selected=()=>[...rows()].findIndex(x=>x.getAttribute("aria-selected")==="true")+1;
  console.log({mode,start,after:rows().length,selected:selected()});
  assert.equal(selected(),hits.length,"End on the first paint must reach the last result");`);
  if(firstKey)globalThis.deferRows=(f:()=>void)=>pending.push(f);
  src=src.replaceAll('import("../../src/', 'import("'+app+'src/').replaceAll('mock.module("../../src/','mock.module("'+app+'src/')
    .replaceAll('import("react-dom/client")','pkg("react-dom/client")').replaceAll('import("react")','pkg("react")');
  // Put the fixture in an async function so it can run with its actual imports and JSX.
  const js=ts.transformSync('async function run(){'+src+'\ntry {await searchResults()} finally {await act(async()=>root.unmount());await w.happyDOM.close()} }');
  const run=new Function("Window","pkg","React","mock","assert","act","mode",js+"\nreturn run;")(Window,pkg,React,mock,assert,React.act,mode);
  await run();
  assert.equal(changed,mode!=="intact");
};
if (mode!=="base") {
  await execute(false);
  console.log(mode, "patch test passed");
}
await execute(true);
