import {replay,loadParams} from "../../packages/core/src/scheduler.ts"
import {desiredRetention,loadSkills} from "../../packages/core/src/skills.ts"
// Read the assigned library's actual files. No indexed reads or CLI calls.
import {readReviews} from '../../packages/core/src/reviews.ts'
import {readSessions} from '../../packages/core/src/sessions.ts'
import {listCards} from '../../packages/core/src/cards.ts'
import {listItems} from '../../packages/core/src/items.ts'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
const lib={root:resolve(import.meta.dir,'../libs/day')}
const load=(name:string)=>readFileSync(import.meta.dir+'/'+name,'utf8')
const {snap,shown,today}=JSON.parse(load("home-final.json"))
const ev=load("events.ndjson").trim().split('\n').filter(Boolean).map(x=>JSON.parse(x))
const all=readReviews(lib),cards=listCards(lib).map(x=>x.meta),items=listItems(lib)
const when=(s:string|number)=>new Date(s).toLocaleDateString('sv')
const now=+new Date(2027,0,5,8,11,9)
const effective=all.filter(x=>Date.parse(x.ts)<now)
const groupsBy=(rs:any[],f:Function)=>{const g=new Map();for(const r of rs){const k=f(r);if(!g.has(k))g.set(k,[]);g.get(k).push(r)}return g}
const byday=groupsBy(effective,x=>when(x.ts)),byid=groupsBy(effective,x=>x.card)
console.log('Inventory',items.length,cards.length)
const calls=ev.filter(x=>x.args[0]==='today'&&x.answer?.week&&x.now<now)
for(let i=0;i<7;i++){
const d=when(new Date(2026,11,30+i)),rs=byday.get(d)??[],active=rs.reduce((n,r)=>n+Math.min(180000,r.elapsed_ms??0),0)
const fromUi=calls.filter(x=>when(x.now)===d).at(-1)?.answer
console.log(d,'ratings',rs.length,'ms',active,'last Today',fromUi?.active_ms,'due',fromUi?.due,'new',rs.filter(r=>r.finishing).length)
}
for(const s of readSessions(lib).filter(s=>s.type==='end'&&s.reviews&&Date.parse(s.ts)<now)){
 const rs=effective.filter(x=>x.session===s.id)
 const first=[...groupsBy(rs,x=>x.card).values()].map(x=>x[0])
 const kept=first.filter(x=>x.rating>1)
 const longest=Math.max(0,...kept.map(x=>Math.floor((Date.parse(x.ts)-Date.parse(x.state_before.last_review))/864e5)||0))
 console.log('End',when(s.ts),s.id.slice(-4),rs.length,'ratings',kept.length+'/'+first.length,'kept, longest',longest,'due',rs.map(x=>when(x.state_after.due)).join(' '))
 if(rs.length!==s.reviews||kept.length!==s.kept||longest!==(s.longest_days||0))console.log("RECHECK",s)
}
const day=when(now),progress=byday.get(day)
const used=progress.filter(r=>r.finishing).length
const queue=ev.filter(x=>x.now<now&&x.args[0]==='due'&&x.args.includes('--with-today')&&x.answer?.queue).at(-1).answer.queue
const ids=new Set(queue.map(x=>x.id)),q=cards.filter(c=>ids.has(c.id))
const skills=loadSkills(lib).skills, w=loadParams(lib),own=new Map(items.map(x=>[x.meta.id,x.meta.priority]));const due=(c)=>when(replay(byid.get(c.id),desiredRetention(c.skills,skills,own.get(c.item)),w).due)
const live=cards.filter(c=>c.state!=='retired'&&byid.has(c.id))
const ready=live.filter(c=>{const rs=byid.get(c.id),last=rs.at(-1),rated=rs.filter(x=>when(x.ts)===day);return rated.length===1&&last.rating===1||!rated.length&&due(c)<=day})
const drafts=q.filter(c=>!byid.has(c.id))
console.log('Ready',ready.length,'missing',ready.filter(x=>!ids.has(x.id)).length,'unseen of remaining',drafts.length,10-used,'distinct',q.length,'announced',today.due)
console.log("drafts eligible?",drafts.every(c=>c.state!=='retired'&&when(c.created)!==day))
const predicted=q.reduce((n,c)=>n+(c.kind==='prompt'?90:20),0)
console.log('est. sec',predicted,'shown in minutes',Math.round(predicted/60),'Today',today.estimate_ms)
console.log('Rows',today.skills.map(s=>[s.skill,s.due,q.filter(c=>c.skills.includes(s.skill)).length].join(' ')))
console.log('shown',shown.map(s=>+s.split('\n')[1].split(' ')[0]).join(','))
for(const r of snap.reading){const i=items.find(i=>i.meta.id===r.id),words=i.body.match(/\S+/g).length;console.log(i.meta.title,words,Math.max(1,Math.round(words*(1-Number(r.pos))/(i.meta.type==='youtube'||i.meta.video?150:230))),r.name.match(/\d+ min/)?.[0])}
for(const x of ev.filter(x=>x.args[0]==='due'&&x.args.includes('--with-today')&&x.answer?.queue&&x.now<=now)){
 const q=x.answer.queue
 const from=x.answer.today
 const rep=q.filter(r=>!cards.some(c=>c.id===r.id&&c.skills.join()==r.skills.join())).map(x=>x.id.slice(-5)).join(",")||"yes"
 console.log('Picker',when(x.now),q.length,'of',from.due,'skills match files',rep,'new positions',q.map((r,i)=>r.state==='draft'?i+1:null).filter(Boolean).slice(0,3).join(','))
}
console.log("other ready",q.filter(x=>byid.has(x.id)&&!ready.includes(x)).map(x=>[x.id,due(x)]))
const raw=ev.map(x=>x.answer?.first??x.answer).filter(x=>x?.history?.next)
const rs=effective.filter(x=>x.ts>='2026-12-30'&&x.session)
let n=0
for(const r of rs){
 const f=raw.filter(c=>c.id===r.card&&c.history.reviews.length===r.state_before.reps).at(-1)
 if(f){n++;if(when(f.history.next[r.rating])!==when(r.state_after.due))console.log("date mismatch",r.card,r.rating,when(f.history.next[r.rating]),when(r.state_after.due))}
}
console.log("matched forecasts to saved answers",n,rs.length)
console.log("archived",listItems(lib,{archived:true}).length)
console.log("skill count drift",ev.filter(x=>x.args[0]==="due"&&x.answer?.queue).flatMap(x=>x.answer.queue).filter(r=>!cards.some(c=>c.id===r.id&&c.skills.join()===r.skills.join())).slice(0,2))
const first=ev.find(x=>x.args[0]==='due'&&x.answer?.queue).answer.queue
const openingSkills=skills.map(s=>[s.name,first.filter(c=>c.skills.includes(s.id)).length])
const count=openingSkills.reduce((n,x)=>n+x[1],0)
console.log('Opening picker by skill',JSON.stringify(openingSkills),'sum',count,'distinct',new Set(first.map(x=>x.id)).size)
console.log('Opening vs snapshot files changed skills',first.filter(x=>!cards.some(c=>x.id===c.id&&x.skills.join()===c.skills.join())).map(x=>[x.id.slice(-6),x.skills.join(','),cards.find(c=>c.id===x.id)?.skills.join(',')]))
console.log('Final counts',q.length,'including',q.filter(c=>c.kind==='prompt').length,'Explain and',q.filter(c=>c.kind==='card').length,'Fact')
const activity=ev.filter(r=>r.args[0]==='session'&&r.args[1]==='end'&&r.answer?.reviews).map(x=>[x.answer?.id?.slice(-4),x.answer?.reviews,x.answer?.kept,x.answer?.longest_days,x.answer?.ahead?.map(a=>when(a.due))])
console.log('End screen data',JSON.stringify(activity))
