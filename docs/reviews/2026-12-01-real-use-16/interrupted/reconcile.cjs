const fs=require('fs');const {fsrs,generatorParameters}=require('../../packages/core/node_modules/ts-fsrs');
const root=__dirname;const mac=JSON.parse(fs.readFileSync(root+'/audit-d4-end.json'));const phone=JSON.parse(fs.readFileSync(root+'/phone-final.json'));
const readPhone=kind=>phone.filter(x=>x.path.includes('/'+kind+'/')).flatMap(x=>x.value.text.trim().split('\n').filter(Boolean).map(JSON.parse));
const out={};
for(const [name,rs,ss]of[['Mac',mac.reviews,mac.sessions],['iPhone',readPhone('reviews'),readPhone('sessions')]]){
 const f=fsrs(generatorParameters({request_retention:.92,enable_fuzz:false,learning_steps:[],relearning_steps:[]}));
 out[name]={ratings:rs.map(r=>{const before={...r.state_before,due:new Date(r.state_before.due),last_review:r.state_before.last_review?new Date(r.state_before.last_review):undefined};const calc=f.next(before,new Date(r.ts),r.rating).card;return{at:r.ts,day:new Date(r.ts).toLocaleDateString('en-CA',{timeZone:'America/Los_Angeles'}),card:r.card,rating:r.rating,elapsed_ms:r.elapsed_ms,credit_ms:Math.min(r.elapsed_ms||0,180000),due:r.state_after.due,fsrs_due_matches:calc.due.toISOString()===r.state_after.due,fsrs_stability_matches:calc.stability===r.state_after.stability}}),sessionEnds:ss.filter(s=>s.type==='end').map(s=>({at:s.ts,reviews:s.reviews,kept:s.kept,rescued:s.rescued,depth_days:s.depth_days,actual_ratings:rs.filter(r=>r.session===s.id).length})),byDay:{}};
 for(let d=1;d<=4;d++){const rows=out[name].ratings.filter(r=>r.day===`2026-12-0${d}`);out[name].byDay[d]={ratings:rows.length,credit_ms:rows.reduce((a,r)=>a+r.credit_ms,0),new:rs.filter(r=>r.finishing&&new Date(r.ts).getDate()===d).length}}
}
fs.writeFileSync(root+'/reconciliation.json',JSON.stringify(out,null,2));console.log(JSON.stringify(out,null,2));
