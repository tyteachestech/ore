const fs=require('fs'), path=require('path');
const base=path.resolve('codex-out/libs/edges');
let events=fs.readFileSync(base+'/reviews/2026-12.tys-mac.jsonl','utf8').trim().split('\n').map(JSON.parse);
let sessions=fs.readFileSync(base+'/sessions/2026-12.tys-mac.jsonl','utf8').trim().split('\n').map(JSON.parse);
let days={};for(const r of events){let d=new Date(new Date(r.ts).getTime()-8*3600e3).toISOString().slice(0,10);(days[d]??=[]).push({card:r.card,rating:r.rating,ts:r.ts,elapsed_ms:r.elapsed_ms,due:r.state_after?.due});}
const audit={days,sessions,settings:fs.readFileSync(base+'/skills.yaml','utf8').split('\nreview:')[1]};
fs.writeFileSync('codex-out/edges/audit.json',JSON.stringify(audit,null,2));console.log(JSON.stringify(audit,null,2));
