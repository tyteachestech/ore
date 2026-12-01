const fs=require('fs'),path=require('path');
const base=process.cwd()+'/codex-out/libs/quizzer';
const read=(p)=>fs.existsSync(p)?fs.readFileSync(p,'utf8').trim().split('\n').filter(Boolean).map(x=>JSON.parse(x)):[];
let rows=read(base+'/reviews/2026-12.tys-mac.jsonl'),sess=read(base+'/sessions/2026-12.tys-mac.jsonl');
let undo=new Set(rows.filter(r=>r.undo).map(r=>r.undo));
let ratings=rows.filter(r=>r.rating&&!r.undo&&!undo.has(r.ts));
let days={};
for(let r of ratings){let day=new Date(new Date(r.ts)-8*3600000).toISOString().slice(0,10);let d=days[day]??={ratings:0,new:0,credit_ms:0};d.ratings++;d.new+=r.state_before.reps===0?1:0;d.credit_ms+=Math.min(r.elapsed_ms??0,180000)}
let a={days,ratings:ratings.map(r=>({ts:r.ts,card:r.card,rating:r.rating,confidence:r.confidence,elapsed_ms:r.elapsed_ms,answer:r.answer,first_try:r.first_try,covered:r.covered,ai:r.ai,session:r.session,due:r.state_after?.due,reps_before:r.state_before?.reps})),sessions:sess.filter(x=>x.type==='end')};
fs.writeFileSync(process.cwd()+'/codex-out/quizzer/audit.json',JSON.stringify(a,null,2));console.log(JSON.stringify({days,sessions:a.sessions.map(x=>({id:x.id,reviews:x.reviews,kept:x.kept})),last: a.ratings.slice(-3)},null,2));
