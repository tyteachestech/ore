// Run with ORE_NO_ENRICH=1 and a new ORE_LIBRARY under codex-out/check-day.
import {initLibrary} from '../../packages/core/src/init.ts'
import {TYLER_SKILLS,archiveSkill} from '../../packages/core/src/skills.ts'
import {addSnippet} from '../../packages/core/src/ingest/index.ts'
import {writeNewCard} from '../../packages/core/src/cards.ts'
import {dueQueue,recordReview,skillReport} from '../../packages/core/src/study.ts'
import {startSession,endSession} from '../../packages/core/src/sessions.ts'
import {today,shown} from '../../packages/core/src/today.ts'
import {stepsOf,heightsOf} from '../../apps/desktop/src/memory.ts'
import {momentFor} from '../../apps/desktop/src/moment.ts'


import {existsSync} from 'node:fs'
import {resolve} from 'node:path'
const root=resolve(process.env.ORE_LIBRARY??'.')
if(!root.startsWith(import.meta.dir+'/')||existsSync(root)||process.env.ORE_NO_ENRICH!=='1') throw Error('use a new scratch path')
const check=(name,ok,observed)=>{console.log(ok?'PASS':'FAIL',name,JSON.stringify(observed));if(!ok)process.exitCode=1}
const lib=await initLibrary(root,TYLER_SKILLS)
const {item}=await addSnippet(lib,{text:'A principle to explain.'})
const id=writeNewCard(lib,{kind:'prompt',item:item.meta.id,skills:['learning'],topics:[],content_type:'concept',question:'Why test without notes?',answer:'To separate recall from rereading.',rubric:[]}).meta.id
const future=(i:number)=>new Date(Date.now()+i*864e5)
await archiveSkill(lib,'learning',true)
const days=[1,2,3].map(i=>{const {due,new_waiting}=today(lib,future(i));return {due,new_waiting}})

const archived=today(lib,future(1))
await Bun.write(root+'/archived.json',JSON.stringify(archived))
await archiveSkill(lib,'learning',false)
check('archived drafts promised',days.every(d=>!d.new_waiting),{days,unarchivedDue:today(lib,future(3)).due})
const stamp=(d,h=9,m=0)=>new Date(2027,0,d,h,m).toISOString()
const steps=stepsOf([[1,3],[61,3],[126,1],[127,3],[129,3]].map(([d,rating])=>({ts:stamp(d),rating})))
const heights=heightsOf(steps.slice(-4))
check('recovery line',heights.at(-1)>=heights.at(-2),{heights,all:heightsOf(steps)})
const r=(d,h,m,rating)=>({card:'p',ts:stamp(d,h,m),rating})
const reviews=[r(1,23,55,1),r(2,0,5,3)]
const line=momentFor({reviews:reviews.map(r=>({...r,strong:1})),decay:0.2,strong:{1:1,2:3,3:5,4:7}},3,{now:Date.parse(stamp(3))})?.line
check('no false Held 2 days',line!=='Held 2 days',{reviews,line,steps:stepsOf([...reviews,r(3,9,0,3)])})
const proof=shown([{id:'p',kind:'prompt',skills:['learning']}],[r(1,23,50,1),r(1,23,57,3),r(2,0,4,3)],'learning')
check('two retries within six hours',proof.explained===0,proof)
const at=(m:number)=>new Date(2028,0,15,0,m);
const s=await startSession(lib,at(-11))
await recordReview(lib,id,{rating:1,answer:"Forgot",now:at(-10),session:s.id})
const retry=dueQueue(lib,at(-3))[0]
await recordReview(lib,id,{rating:process.argv.includes("good")?3:2,answer:"Retry",now:at(-3),session:s.id})
await endSession(lib,at(-2),'check',s.id)
const b=await startSession(lib,at(3)), ordinary=dueQueue(lib,at(3),{start:true})[0], third=ordinary??dueQueue(lib,at(3),{item:item.meta.id,early:true})[0]
if(retry?.id!==id||!retry.relearn||third?.id!==id) throw Error('missing queue proof')
await recordReview(lib,id,{rating:3,answer:"Good",now:at(4),session:b.id})
const end=await endSession(lib,at(5),'check',b.id)
const skill=skillReport(lib,'learning',at(6)).shown
check('queued again '+(process.argv.includes('good')?'good':'hard')+' good',!skill.explained,{ordinary:!!ordinary,retry:retry.relearn,third:third.relearn,skill,session:end.explained})

