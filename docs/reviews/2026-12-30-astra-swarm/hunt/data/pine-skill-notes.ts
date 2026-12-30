// bun codex-out/data/pine-skill-notes.ts
import {mkdtempSync, writeFileSync, readFileSync, renameSync, rmSync} from "node:fs";
import {join} from "node:path";
import {setNotes,getNotes} from "../../packages/core/src/notes.ts";
import {defaultSkillsYaml, addSkill, removeSkill, arrangeSkills, loadSkills} from "../../packages/core/src/skills.ts";
import {openLibrary,paths} from "../../packages/core/src/library.ts";
process.env.ORE_NO_ENRICH="1";
let seed=0x2fc4;
const draw=(n:number)=>(seed=(Math.imul(1664525,seed)+1013904223)>>>0)%n;
for (const mode of ["eviction","lostSkills","duplicate","control"]) {
  const failures: object[]=[];
  for(let i=0;i<8;i++) {
    const root=mkdtempSync(join(import.meta.dir,"pine-skill-"));
    const lib={root};
    process.env.ORE_LIBRARY=root;
    try {
      const name=["Teaching","Writing","Design","Drawing"][draw(4)]!;
      const skill=name.toLowerCase();
      const yaml=paths.skills(lib);
      writeFileSync(yaml,defaultSkillsYaml([{id:skill,name,priority:"P2",goal:"Original aim"}]));
      const note=await setNotes(lib,{skill},"Notes for "+name);
      if(mode==="lostSkills") {
        renameSync(yaml,join(root,"skills 2.yaml"));
        const error=(()=>{try{openLibrary(root);return "";}catch(e){return (e as Error).message;}})();
        if(error.startsWith("no library at")) failures.push({skill,error:error.slice(error.indexOf(" (run")),existingNote:readFileSync(join(root,note.path),"utf8")});
      } else if(mode==="duplicate") {
        const order=loadSkills(lib).skills.map(k=>k.id);
        // An outside edit duplicates one YAML entry while the sidebar remains open.
        writeFileSync(yaml,readFileSync(yaml,"utf8")+"  - id: "+skill+"\n    name: Other\n    priority: P1\n    goal: New aim\n");
        const before=loadSkills(lib).skills.map(k=>k.goal);
        if(before.length!==2) throw Error("Invalid duplicate fixture");
        try {await arrangeSkills(lib,[{collection:"Practice",skills:order}]);} catch { /* refusing a duplicate is safe */ }
        const after=loadSkills(lib).skills.map(k=>k.goal);
        if(after.length!==2) failures.push({skill,before,after});
      } else {
        await removeSkill(lib,skill);
        const pending=join(paths.skillNotes(lib),"."+skill+".icloud");
        if(mode==="eviction") renameSync(note.dir,pending);
        let made;
        try {made=await addSkill(lib,name);} catch(e){if(!String(e).includes("iCloud")) throw e;}
        if(mode==="eviction") renameSync(pending,note.dir);
        if(!made) continue;
        const inherited=getNotes(lib,{skill:made.id}).text;
        if(inherited || made.id===skill) failures.push({skill,newId:made.id,inherited});
      }
    } finally {rmSync(root,{recursive:true,force:true});}
  }
  console.log(mode,failures.length,"of 8 failed",JSON.stringify(failures.slice(0,1)));
  if(failures.length) process.exitCode=1;
}
