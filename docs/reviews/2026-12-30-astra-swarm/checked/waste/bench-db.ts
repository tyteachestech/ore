import * as fs from "node:fs"
import {join, resolve} from "node:path"
import {paired} from "./paired"
import assert from "node:assert/strict"
import {LibraryIndex,openIndex} from "../../packages/core/src/db"
import {skillReport,cardHistory} from "../../packages/core/src/study"
import {loadSkills} from "../../packages/core/src/skills"
import {reviewHistory} from "../../packages/core/src/reviews"
import {reviewOpening} from "../../packages/core/src/today"
import {Database as Phone,ready} from "../../apps/desktop/src/phone/sqlite"
const lib={root:process.env.ORE_LIBRARY!}
const root=resolve(lib.root,"..")
assert(root.startsWith(import.meta.dir+"/bench-"))
const core=resolve("packages/core/src")+"/"
function modified(name,edit,suffix="trial"){
 const code=edit(fs.readFileSync(core+name+".ts","utf8"))
 const path=join(root,name+suffix+".ts")
 fs.writeFileSync(path,code.replaceAll('from "./','from "'+core))
 return import(path)
}
const scope=await modified("db",s=>s.replace("function openForReview(","export function openForReview("))
const old=await modified("today",s=>s+'\nexport {dayInputs,progress,openingProgress}',"current")
const trial=await modified("today",s=>s.replace("const skills = inputs.selected.skills.map",`
 const bySkill=new Map(), ids=new Map(), logs=new Map()
 for (const c of inputs.selected.cards){
    const keys=new Set(c.skills)
    ids.set(c.id,keys)
    for(const id of keys) bySkill.get(id)?.push(c) ?? bySkill.set(id,[c])
 }
 for(const r of history) for (const id of ids.get(r.card)??[])logs.get(id)?.push(r) ?? logs.set(id,[r])
 const skills = inputs.selected.skills.map`).replace("skillStanding(inputs.selected.cards, history,", "skillStanding(bySkill.get(k.id) ?? [], logs.get(k.id) ?? [],")+'\nexport {openingProgress}')
const fast=await modified("study",s=>s.replace("const after = (rating: Rating) => nextState(before,", "const states = {}; const after = (rating: Rating) => states[rating] ??= nextState(before,"))
const now=new Date()
const idx=openIndex(lib),items=idx.items(),cards=idx.cards(),history=reviewHistory(lib),skills=loadSkills(lib).skills
const day=old.dayInputs(idx,now,history,true)
const opening=reviewOpening(lib,now,{start:true})
console.log({sources:items.length,cards:cards.length,ratings:history.reviews.length,skills:skills.length,due:opening.queue.length,fromHighlights:cards.filter(c=>c.annotation).length})
assert.equal(items.length,953)
function report(open){
 const index=open(lib)
 try{return skillReport(lib,"learning",now,index)} finally{index.close()}
}
paired("04 stats --skill learning",()=>report(openIndex),()=>report(scope.openForReview))
assert.deepEqual(opening.today,trial.openingProgress(day))
paired("11 openingProgress",()=>old.openingProgress(day),()=>trial.openingProgress(day),13,3)
function queries(index,kind){
 const rows=index.items()
 assert.equal(rows.length,953)
 const paths=()=>index.db.query("select path from files where kind = 'doc' and path not in (select path || '/doc.md' from sources where indexed = 1 and path is not null)").all().map(r=>join(lib.root,r.path))
 paired("12 "+kind+" redundant rows",()=>index.items(),()=>rows,15,3)
 paired("12 "+kind+" paths",()=>index.unindexedDocs(),paths,15,3)
 paired("12 "+kind+" both",()=>[index.items(),index.unindexedDocs()],()=>[rows,paths()],15,3)
}
queries(idx,"Mac")
await ready(Bun.resolveSync("sql.js/dist/sql-wasm.wasm",resolve("apps/desktop")))
const phone=new Phone(":memory:")
const schema=fs.readFileSync(core+"db.ts","utf8").match(/const SCHEMA = \x60([^\x60]+)\x60/)![1]
phone.exec(schema)
phone.transaction(()=>{
 for(const t of ["sources","files"]){
   for(const row of idx.db.query("select * from "+t).values())phone.run("insert into "+t+" values ("+row.map(()=>"?").join(",")+")",row)
 }
})()
queries(new LibraryIndex(phone as any,lib),"phone adapter")
const names=skills.map(k=>k.id)
const namesForPass=()=>{const file=loadSkills(lib);return names.map(k=>file.skills.find(x=>x.id===k)?.name)}
paired("15 if all 14 have notes",()=>names.map(k=>loadSkills(lib).skills.find(x=>x.id===k)?.name),namesForPass,15,5)
const id=opening.queue[0].id
paired("16 one history",()=>cardHistory(lib,id,now),()=>fast.cardHistory(lib,id,now),15,5)
idx.close()
