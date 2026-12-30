// bun codex-out/data/pine-paste.ts
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { addText, addSource } from "../../packages/core/src/ingest/index.ts";
import { listItems } from "../../packages/core/src/items.ts";
import { defaultSkillsYaml } from "../../packages/core/src/skills.ts";
import { paths } from "../../packages/core/src/library.ts";
import { withLock } from "../../packages/core/src/lock.ts";
process.env.ORE_NO_ENRICH="1";
let seed=1084;
const draw=(n:number)=>(seed=(Math.imul(1664525,seed)+1013904223)>>>0)%n;
for (const concurrent of [false,true]) {
  const failures: object[]=[];
  let intact=0, refused=0;
  for(let i=0;i<6;i++) {
    const root=mkdtempSync(join(import.meta.dir,"pine-paste-"));
    process.env.ORE_LIBRARY=root;
    const lib={root};
    try {
      writeFileSync(paths.skills(lib),defaultSkillsYaml([{id:"science",name:"Science",priority:"P1"},{id:"math",name:"Math",priority:"P2"}]));
      const title="Field trial "+draw(1000);
      const table="| Field | Count |\n| --- | --- |\n| Wet | "+draw(100)+" |";
      const code="~~~js\nconst observation = "+draw(30)+";\n~~~";
      const body="# "+title+"\n\n## Measurements\n\n"+table+"\n\n"+code+"\n";
      const save=(skill:string)=>addText(lib,body,{skills:[skill]});
      if(concurrent) {
        let pending:Promise<unknown>[]=[];
        await withLock(paths.lock(lib),async()=>{
          pending=[save("math"),save("science")];
          await Bun.sleep(140 + draw(20));
        });
        await Promise.all(pending);
      } else { await save("math"); await save("science"); }
      const items=listItems(lib);
      if(items.length!==1 || items[0]!.meta.skills.slice().sort().join(",")!=="math,science") failures.push({title,files:items.length,filings:items.map(a=>a.meta.skills)});
      if(items.length && items.every(a=>a.meta.title===title && a.body.includes("## Measurements") && a.body.includes(table) && a.body.includes(code) && readFileSync(join(a.dir,"source.md"),"utf8")===body)) intact++;
      const unsupported=join(root,"trial.unknown");
      writeFileSync(unsupported,"local test");
      const error=await addSource(lib,unsupported).then(()=>"",(e:Error)=>e.message);
      if(error.includes(".unknown") && error.includes("paste") && listItems(lib).length===items.length) refused++;
    } finally {rmSync(root,{recursive:true,force:true});}
  }
  console.log(concurrent?"overlapping":"serial",failures.length,"of 6 failed",JSON.stringify(failures.slice(0,1)),{intact,refused});
  if(failures.length || intact!==6 || refused!==6) process.exitCode=1;
}
