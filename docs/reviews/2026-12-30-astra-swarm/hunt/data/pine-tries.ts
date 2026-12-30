// bun codex-out/data/pine-tries.ts
import {mkdtempSync, writeFileSync, rmSync} from "node:fs";
import {join} from "node:path";
import {createItem} from "../../packages/core/src/items.ts";
import {addHighlight} from "../../packages/core/src/annotations.ts";
import {defaultSkillsYaml} from "../../packages/core/src/skills.ts";
import {paths} from "../../packages/core/src/library.ts";
import {withLock} from "../../packages/core/src/lock.ts";
import {listTries, markTried, planTry} from "../../packages/core/src/tries.ts";
process.env.ORE_NO_ENRICH="1";
let seed=741;
const draw=(n:number)=>(seed=(Math.imul(1664525,seed)+1013904223)>>>0)%n;
for (const mode of ["erase","newUse","newPlan","nonempty"]) {
  const failures: object[]=[];
  for(let i=0;i<8;i++) {
    const root=mkdtempSync(join(import.meta.dir,"pine-tries-"));
    const lib={root};
    process.env.ORE_LIBRARY=root;
    try {
      writeFileSync(paths.skills(lib),defaultSkillsYaml([{id:"drawing",name:"Drawing",priority:"P2"}]));
      const item=await createItem(lib,{type:"markdown",title:"Sketching",body:"Start with a pencil.\n",skills:["drawing"]});
      // A passage marked Try it without filling the plan line yet.
      const {id}=await withLock(paths.lock(lib),()=>addHighlight(item,{exact:"Start with a pencil",intent:"apply"},lib));
      const next="Sketch a face", other="Sketch " + (1+draw(9)) + " gestures";
      const initial=mode==="nonempty"?"Sketch an object":"";
      if(initial) await planTry(lib,id,{plan:initial});
      const saved=await markTried(lib,id,{again:true,at:"2026-12-28T11:01:02.010Z"});
      const last=saved.tried.uses!.at(-1)!.ts;
      if(mode==="erase" || mode==="nonempty") {
        await markTried(lib,id,{last,reflection:"A good start",next,ifPlan:initial});
        await planTry(lib,id,{plan:other});
        // Forge.amendUse.undo supplies the prior text and a guard on the line it would change.
        await markTried(lib,id,{last,reflection:"",next:initial,ifPlan:next}).catch(e=>{
          if(!String(e).includes("plan changed")) throw e;
        });
      } else {
        if(mode==="newPlan") await planTry(lib,id,{plan:other});
        else await markTried(lib,id,{again:true,reflection:other,at:"2026-12-29T11:01:02.010Z"});
        // Forge.writeUse.undo steps back twice for a saved use that kept the try open.
        await markTried(lib,id,{undo:true});
        await markTried(lib,id,{undo:true});
      }
      const now=listTries(lib)[0]!;
      if(mode==="newUse" ? !now.uses?.some(u=>u.reflection===other) : now.note!==other)
        failures.push({other,plan:now.note??"",uses:now.uses});
    } finally {rmSync(root,{recursive:true,force:true});}
  }
  console.log(mode,failures.length,"of 8 failed",JSON.stringify(failures.slice(0,1)));
  if(failures.length) process.exitCode=1;
}
