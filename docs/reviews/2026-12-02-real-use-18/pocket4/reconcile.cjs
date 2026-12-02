const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib');
const {createRequire}=require('node:module');
const req=createRequire(path.resolve('packages/core/package.json'));
const YAML=req('yaml'),{fsrs,generatorParameters}=req('ts-fsrs');
const out=__dirname, seed=path.resolve('codex-out/libs/pocket4-phone');
const load=n=>JSON.parse(fs.existsSync(out+'/'+n)?fs.readFileSync(out+'/'+n):z.gunzipSync(fs.readFileSync(out+'/'+n+'.gz')));
const lines=t=>(t||'').trim().split('\n').filter(Boolean).map(s=>JSON.parse(s));
const meta=t=>YAML.parse(t.split(/^---\s*$/m)[1]);
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(x=>x.isDirectory()?walk(path.join(d,x.name)):[path.join(d,x.name)]);
const cards=Object.fromEntries(walk(seed+'/cards').filter(p=>p.endsWith('.md')).map(p=>{const m=meta(fs.readFileSync(p,'utf8'));return[m.id,m]}));
const src=Object.fromEntries(walk(seed+'/items').filter(p=>p.endsWith('/doc.md')).map(p=>{const m=meta(fs.readFileSync(p,'utf8'));return[m.id,m]}));
const skills=YAML.parse(fs.readFileSync(seed+'/skills.yaml','utf8')).skills;
const target=c=>({P1:.92,P2:.88,P3:.8}[src[c.item]?.priority||skills.filter(s=>c.skills.includes(s.id)).map(s=>s.priority).sort()[0]||'P2']);
const effective=all=>{const undone=new Set(all.filter(r=>r.undo).map(r=>r.card+':'+r.undo));return all.filter(r=>r.rating&&!undone.has(r.card+':'+r.ts));};
const final=load('d5-audit.json'), all=lines(final['/lib/reviews/2026-12.iphone.jsonl']?.text), ratings=effective(all);
const mismatches=[];
for(const r of all.filter(r=>r.rating)){
 const engine=fsrs(generatorParameters({request_retention:target(cards[r.card]),enable_fuzz:false,learning_steps:[],relearning_steps:[]}));
 const b={...r.state_before,due:new Date(r.state_before.due),last_review:r.state_before.last_review?new Date(r.state_before.last_review):undefined};
 const actual=engine.next(b,new Date(r.ts),r.rating).card;
 for(const [k,v] of Object.entries(r.state_after)){const expected=actual[k] instanceof Date?actual[k].toISOString():actual[k];if(v!==expected)mismatches.push({card:r.card,ts:r.ts,k,saved:v,calculated:expected});}
}
const dayOf=ts=>new Date(ts).toLocaleDateString('en-CA',{timeZone:'America/Los_Angeles'});
const days=[];
for(let d=1;d<=5;d++){
 const overlay=load(`d${d}-audit.json`), r=effective(lines(overlay['/lib/reviews/2026-12.iphone.jsonl']?.text)).filter(r=>dayOf(r.ts)===`2026-12-0${d}`);
 const ends=lines(overlay['/lib/sessions/2026-12.iphone.jsonl']?.text).filter(e=>e.type==='end'&&dayOf(e.ts)===`2026-12-0${d}`&&e.reviews>0);
 const uniqueEnds=[...new Map(ends.map(e=>[e.id,e])).values()];
 days.push({day:d,date:`2026-12-0${d}`,ratings:r.length,newExercises:r.filter(r=>r.state_before.reps===0).length,reviewMs:r.reduce((n,r)=>n+Math.min(r.elapsed_ms||0,180000),0),receipts:uniqueEnds.map(e=>{const own=r.filter(r=>r.session===e.id),first=[...new Map([...own].reverse().map(x=>[x.card,x])).values()],kept=first.filter(r=>r.rating>1);return {id:e.id,reviews:e.reviews,kept:e.kept,depthDays:e.depth_days||0,caughtUp:!!e.caught_up,countMatches:e.reviews===own.length,keptMatches:e.kept===kept.length};})});
}
const latest=[...new Map(ratings.map(r=>[r.card,r])).values()].map(r=>({card:r.card,lastRating:r.rating,ts:r.ts,due:r.state_after.due}));
const touchedDocs=Object.entries(final).filter(([k,v])=>k.endsWith('/doc.md')&&v).map(([k,v])=>({path:k,...meta(v.text),bodyLength:v.text.split(/^---\s*$/m).slice(2).join('---').length}));
const result={days,totalEffectiveRatings:ratings.length,totalRatingWrites:all.filter(r=>r.rating).length,fsrsMismatches:mismatches,latest,newSources:touchedDocs.map(m=>({title:m.title,status:m.status,id:m.id,bodyLength:m.bodyLength})),remainingInbox:Object.keys(final).filter(k=>k.includes('/inbox/')&&final[k]),learningCollection:YAML.parse(final['/lib/skills.yaml'].text).skills.find(s=>s.id==='learning').collection,skillNote:final['/lib/skills/learning/notes.md']?.text};
fs.writeFileSync(out+'/reconciliation.json',JSON.stringify(result,null,2));
const timings=lines(fs.readFileSync(out+'/timings.jsonl','utf8'));
fs.writeFileSync(out+'/felt-slow.md','# Measured action intervals\n\nHost performance.now(), including Playwright actionability waiting. These are whole-action completions, not first-frame response measurements. Failed selectors and fixed inspection delays are excluded.\n\n| Day | Action | ms |\n|---|---|---:|\n'+timings.sort((a,b)=>b.ms-a.ms).map(r=>`| ${r.day} | ${r.label} | ${r.ms} |`).join('\n')+'\n');
console.log(JSON.stringify({...result,newSources:result.newSources.map(m=>({title:m.title,status:m.status})),latest:undefined},null,2));
for(const n of fs.readdirSync(out).filter(n=>/^d[1-5]-audit\.json$/.test(n))){fs.writeFileSync(out+'/'+n+'.gz',z.gzipSync(fs.readFileSync(out+'/'+n)));fs.unlinkSync(out+'/'+n);}
