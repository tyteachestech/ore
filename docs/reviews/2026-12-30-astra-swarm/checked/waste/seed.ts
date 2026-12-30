// A disposable library for the per-command inventory. Run via inventory.sh.
import * as ore from "../../packages/core/src/index.ts"
import assert from "node:assert/strict"
import {existsSync} from "node:fs"
const root = process.env.ORE_LIBRARY!
assert(root.startsWith(import.meta.dir+'/inventory-') && !existsSync(root))
const skills = Array.from({length:12},(_,i)=>({id:"field"+i,name:"Field "+i,priority:"P2" as const}))
const lib = {root}
ore.writeAtomic(ore.paths.skills(lib),ore.defaultSkillsYaml(skills))
ore.writeAtomic(ore.paths.agents(lib),"Scratch test instructions")
ore.refreshAgents(lib)
const now = Date.now()
for(let i=0;i<960;i++){
  const tags=[skills[i%12]!.id]
  const item=await ore.createItem(lib,{type:"markdown",title:"Retrieval exercise "+i,body:"# Practice\n\nRetrieve a fact. Try it at work. Which method worked?\n",skills:tags})
  const a=ore.addHighlight(item,{exact:"Retrieve a fact.",intent:"keep",note:"Practice "+i})
  if(i%5===0)ore.addHighlight(item,{exact:"Try it at work.",intent:"apply",note:"Test "+i})
  if(i%7===0)ore.addHighlight(item,{exact:"Which method worked?",intent:"question",note:"Why "+i+"?"})
  if(i%3===0)ore.writeAtomic(ore.notesPath(item),"## Method\n\nThis is note number "+i+".")
  const example=i===1 && process.argv[2]==='remix'
  const c=ore.writeNewCard(lib,{kind:example?"prompt":"card",skills:tags,item:item.meta.id,annotation:a.id,topics:[],content_type:example?"concept":"fact",question:"Recall this example "+i+"?",answer:"Retrieval",rubric:example?["Practise retrieval"]:[]})
  if(example){
    const v=ore.VariantSchema.parse({id:ore.ulid(),card:c.meta.id,rev:1,type:"new-case",setting:"science class",question:"How could Jane practise in class?",answer:"Try to recall without notes.",rubric:["Recall without notes"],maps:[0],status:"ready",created:new Date(now).toISOString(),ai:{vendor:"fixture",model:"none",prompt_version:"fixture"}})
    ore.appendJsonl(ore.paths.variants(lib,c.meta.id),v)
    console.log(c.meta.id,v.id)
  }
  let before
  for(const days of [150,148,144,140]){
    const at=new Date(now-days*86400000+i*1000)
    before ??= ore.emptyState(at)
    const after=ore.nextState(before,at,3,0.88,undefined,0)
    ore.appendReview(lib,{card:c.meta.id,ts:at.toISOString(),rating:3,state_before:before,state_after:after,tz:0})
    before=after
  }
  if(!i)console.log(item.meta.id,c.meta.id)
}
ore.openIndex(lib).close()
