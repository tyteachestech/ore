import {listCards} from '../../packages/core/src/cards.ts'
import {listItems} from '../../packages/core/src/items.ts'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
const lib={root:resolve(import.meta.dir,'../libs/day')}
const load=(name:string)=>readFileSync(import.meta.dir+'/'+name,'utf8')
const {snap,shown,today}=JSON.parse(load("home-final.json"))
const ev=load("events.ndjson").trim().split('\n').filter(Boolean).map(JSON.parse)
const files=new Map(listCards(lib).map(x=>[x.meta.id,x.meta]))
const ready=ev.filter(x=>x.args[0]==='due'&&x.answer?.queue&&x.now<=+new Date(2027,0,5,8,11,9)).at(-1)
const rows=ready.answer.queue
console.log('used',ready.args,new Date(ready.now).toString(), rows.length,new Set(rows.map(x=>x.id)).size)
const s=today.skills.map(x=>x.skill)
const skills=r=>r.skills
const fromFiles=rows.map(r=>files.get(r.id))
for(const id of s){
  const values=[today.skills.find(x=>x.skill===id).due,rows.filter(r=>r.skills.includes(id)).length,fromFiles.filter(r=>r?.skills.includes(id)).length]
  console.log(id, ...values)
  if(new Set(values).size>1) process.exitCode=1
}
for(const x of ev){
 if(x.now<+new Date(2027,0,5,8,7,0))continue
 if(x.args[0]==='today'||x.args[0]==='due'||x.args[0]==='ls')console.log(new Date(x.now).toLocaleTimeString(),x.args.join(' '), x.answer?.skills?.find(s=>s.skill==='learning')?.due??'', x.answer?.queue?.filter(r=>r.skills.includes('learning')).length??'',x.answer?.due??'')
}
console.log('changed since receipt',rows.filter(x=>files.get(x.id)?.skills.join()!==x.skills.join()).map(x=>[x.id,x.skills,files.get(x.id)?.skills]))
console.log('live learning',rows.filter(x=>x.skills.includes('learning')&&x.state==='live').length,'draft learning',rows.filter(x=>x.skills.includes('learning')&&x.state==='draft').length)
