const fs=require('fs'),path=require('path');const lib=path.resolve('codex-out/libs/switcher2');
const readLines=d=>fs.readdirSync(lib+'/'+d).filter(f=>f.endsWith('.jsonl')).flatMap(f=>fs.readFileSync(lib+'/'+d+'/'+f,'utf8').trim().split('\n').filter(Boolean).map(l=>JSON.parse(l)));
const rows=readLines('reviews').filter(r=>r.ts>='2026-12-03T16:00:00Z');
const days={};for(const r of rows){const d=new Date(r.ts).toLocaleDateString('en-CA',{timeZone:'America/Los_Angeles'});const x=days[d]??={ratings:[],credit_ms:0};if(r.rating){x.credit_ms+=Math.min(r.elapsed_ms||0,180000);x.ratings.push({card:r.card,ts:r.ts,rating:r.rating,elapsed_ms:r.elapsed_ms,due:r.state_after?.due,reps:r.state_after?.reps,prior_due:r.state_before?.due,session:r.session});}}
const cells=fs.readdirSync(lib+'/cards').map(f=>({file:f,text:fs.readFileSync(lib+'/cards/'+f,'utf8')})).filter(x=>x.text.includes('cell:')).map(x=>({file:x.file,cell:x.text.match(/cell:\n[\s\S]*?---/)?.[0],text:x.text.split('---').slice(2).join('---').trim()}));
const sessions=readLines('sessions').filter(r=>r.ts>='2026-12-03T16:00:00Z'&&r.type==='end');
const result={days,cells,sessions};fs.writeFileSync('codex-out/switcher2/audit.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
