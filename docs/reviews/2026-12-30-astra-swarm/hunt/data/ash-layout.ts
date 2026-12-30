// Mac drags a sidebar skill below the others. Offline phone renames that skill.
import {mkdtempSync, rmSync, readFileSync, writeFileSync} from "node:fs";
import {join} from "node:path";
import {strict as assert} from "node:assert";
import {arrangeSkills, setSkillLook, loadSkills, defaultSkillsYaml, TYLER_SKILLS} from "../../packages/core/src/skills.ts";
import {merge} from "../../packages/core/src/sync/merge.ts";
process.env.ORE_NO_ENRICH = "1";
const lib={root:mkdtempSync(join(import.meta.dir,"ash-layout-"))};
process.env.ORE_LIBRARY=lib.root;
const file=join(lib.root,"skills.yaml");
let seed=1230, invalid=0, duplicates=0;
const roll=(n:number)=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)%n);
const bytes = () => new Uint8Array(readFileSync(file));
try {
  for(let i=0;i<12;i++){
    const skills=TYLER_SKILLS.slice(0,4+roll(6));
    const ids=skills.map(s=>s.id);
    const moved=ids[roll(ids.length-2)]!;
    const layout=[...ids.filter(id=>id!==moved),moved];
    writeFileSync(file,defaultSkillsYaml(skills));
    const base=bytes();
    await arrangeSkills(lib,[{collection:"",skills:layout}]);
    assert.deepEqual(loadSkills(lib).skills.map(s=>s.id),layout);
    const mac=bytes();
    writeFileSync(file,base);
    const name="New name "+i;
    await setSkillLook(lib,moved,{name});
    assert.equal(loadSkills(lib).skills.find(s=>s.id===moved)!.name,name);
    const phone=bytes();
    // Exactly the three bytestrings sync merges when Mac synced first.
    const result=merge("skills.yaml",base,phone,mac);
    writeFileSync(file,result.bytes!);
    try {
      const merged=loadSkills(lib).skills;
      const actual=merged.map(s=>s.id);
      if(actual.length!==ids.length || new Set(actual).size!==ids.length || ids.some(id=>!actual.includes(id))){
        if(!duplicates++) console.log({ids,layout,moved,actual,versions:merged.filter(s=>s.id===moved),conflict:result.conflict});
      }
    } catch(e) {
      if(!invalid++) console.log({ids,layout,moved,invalid:String(e),text:readFileSync(file,"utf8")});
    }
  }
} finally {rmSync(lib.root,{recursive:true,force:true});}
console.log({runs:12,invalid,duplicates});
assert.equal(duplicates+invalid,0,"Every original skill must still appear exactly once");
