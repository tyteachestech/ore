// Run with ORE_NO_ENRICH=1 and a new ORE_LIBRARY under codex-out/day.
import {initLibrary} from '../../packages/core/src/init.ts'
import {TYLER_SKILLS,archiveSkill} from '../../packages/core/src/skills.ts'
import {addSnippet} from '../../packages/core/src/ingest/index.ts'
import {writeNewCard} from '../../packages/core/src/cards.ts'
import {dueQueue,recordReview,skillReport} from '../../packages/core/src/study.ts'
import {startSession,endSession} from '../../packages/core/src/sessions.ts'
import {today,shown} from '../../packages/core/src/today.ts'
import {stepsOf,heightsOf} from '../../apps/desktop/src/memory.ts'
import {momentFor} from '../../apps/desktop/src/moment.ts'
import {noteParts} from '../../packages/core/src/note-parts.ts'
import {pickPart} from '../../apps/desktop/src/ten-minutes.ts'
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
await archiveSkill(lib,'learning',false)
check('archived drafts promised',days.every(d=>!d.new_waiting),{days,unarchivedDue:today(lib,future(3)).due})
const t=(m:number)=>new Date(2027,7,2,12,m)
await recordReview(lib,id,{now:new Date(2027,0,1,12),answer:'first words',rating:3})
const s=await startSession(lib,t(0))
await recordReview(lib,id,{now:t(1),rating:1,answer:'wrong',session:s.id})
await endSession(lib,t(2),'check',s.id)
const owed=dueQueue(lib,t(6)).some(r=>r.id===id&&r.relearn)
const b=await startSession(lib,t(6))
await recordReview(lib,id,{now:t(7),rating:3,answer:'just read it',session:b.id})
const end=await endSession(lib,t(8),'check',b.id), skill=skillReport(lib,'learning',t(8))
const next=await startSession(lib,t(7*1440))
await recordReview(lib,id,{now:t(7*1440+1),rating:3,answer:'from memory a week later',session:next.id})
const later=await endSession(lib,t(7*1440+2),'check',next.id)
check('split retry',!end.then_now&&!!later.then_now,{owed,end:end.then_now??null,skill:skill?.then_now??null,followingWeek:later.then_now??null})
const stamp=(d,h=9,m=0)=>new Date(2027,0,d,h,m).toISOString()
const steps=stepsOf([[1,3],[61,3],[126,1],[127,3],[129,3]].map(([d,rating])=>({ts:stamp(d),rating})))
const heights=heightsOf(steps.slice(-4))
check('recovery line',heights.at(-1)>=heights.at(-2),{heights,all:heightsOf(steps)})
const r=(d,h,m,rating)=>({card:'p',ts:stamp(d,h,m),rating})
const reviews=[r(1,23,55,1),r(2,0,5,3)]
const line=momentFor({reviews,longest_days:0},3,{now:Date.parse(stamp(3))})?.line
check('gap after midnight retry',line==='Held 1 day',{reviews,line})
const proof=shown([{id:'p',kind:'prompt',skills:['learning']}],[r(1,23,50,1),r(1,23,57,3),r(2,0,4,3)],'learning')
check('two retries within six hours',proof.explained===0,proof)
const parts=noteParts('## Examples\n\nAsk for a prediction.\n\n## Examples\n\nShow a counterexample.')
const recalls=[], picks=[]
for(let i=1;i<=7;i++){if(i===4)continue;const p=pickPart(parts,recalls)!;picks.push(p);recalls.push({part:parts[p].heading,lines:parts[p].lines,at:stamp(i)})}
check('both headings offered',picks.includes(1),{parts,picks})
