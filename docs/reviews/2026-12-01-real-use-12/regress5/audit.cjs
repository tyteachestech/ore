const fs=require('fs'),path=require('path');const root=process.cwd()+'/codex-out/libs/regress5';
const lines=(p)=>fs.readFileSync(path.join(root,p),'utf8').trim().split('\n').filter(Boolean).map(l=>JSON.parse(l));
const reviews=lines('reviews/2026-12.tys-mac.jsonl').filter(r=>r.ts>='2026-12-01T16:00:00Z');
const sessions=lines('sessions/2026-12.tys-mac.jsonl').filter(r=>r.ts>='2026-12-01T16:00:00Z'&&r.type==='end'&&r.reviews>0);
const out={reviews:reviews.map(r=>({ts:r.ts,card:r.card,rating:r.rating,elapsed_ms:r.elapsed_ms,elapsedMs:r.elapsedMs,after:r.state_after,answer:r.answer})),sessions};
fs.writeFileSync('codex-out/regress5/audit.json',JSON.stringify(out,null,2));console.log(JSON.stringify(out,null,2));
