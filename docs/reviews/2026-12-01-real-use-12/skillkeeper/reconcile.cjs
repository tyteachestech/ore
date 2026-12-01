const fs=require('fs'),path=require('path'),YAML=require('../../packages/core/node_modules/yaml');
const root=path.resolve('codex-out/libs/skillkeeper'),out=__dirname;
const jlines=p=>fs.readFileSync(p,'utf8').trim().split('\n').filter(Boolean).map(s=>JSON.parse(s));
const rs=jlines(root+'/reviews/2026-12.tys-mac.jsonl');
const ss=jlines(root+'/sessions/2026-12.tys-mac.jsonl');
const days={};for(const r of rs){const d=r.ts.slice(0,10);const a=days[d]??={ratings:0,active_ms:0,first:0};if(r.rating){a.ratings++;a.active_ms+=Math.min(180000,r.elapsed_ms);a.first+=!!r.finishing}}
const checks={days,allPreviouslyDue:rs.every(r=>!r.state_before?.due||r.state_before.due<=r.ts),allDatesForward:rs.every((r,i)=>!i||r.ts>=rs[i-1].ts),receipts:ss.filter(s=>s.type==='end').map(s=>({id:s.id,reviews:s.reviews,actual:rs.filter(r=>r.session===s.id&&r.rating).length,kept:s.kept,cut:s.cut})),workshop:[],notes:[]};
const all=fs.readdirSync(root+'/reviews').filter(f=>f.endsWith('.jsonl')).flatMap(f=>jlines(root+'/reviews/'+f)).sort((a,b)=>a.ts.localeCompare(b.ts));
for(const f of fs.readdirSync(root+'/cards').filter(f=>f.endsWith('.md'))){const body=fs.readFileSync(root+'/cards/'+f,'utf8');const m=YAML.parse(body.split(/^---\s*$/m)[1]);if(!m.skills.includes('workshop-practice'))continue;const last=all.filter(r=>r.card===m.id&&r.rating).at(-1);checks.workshop.push({id:m.id,kind:m.kind,state:m.state,latest:last?.state_after});}
for(const f of [root+'/skills/workshop-practice/notes.md',root+'/items/2026/context-windows-full-lecture-01M8RV987EHAR1B93Y5H8E5WC5/notes.md']){const text=fs.readFileSync(f,'utf8');const link=text.match(/diagrams\/[^\s)"']+\.excalidraw/)[0];const scene=JSON.parse(fs.readFileSync(path.resolve(path.dirname(f),link),'utf8'));checks.notes.push({path:path.relative(root,f),text,diagramElements:scene.elements.length,labels:scene.elements.filter(e=>e.text).map(e=>e.text)});}
fs.writeFileSync(out+'/reconciliation.json',JSON.stringify(checks,null,2));console.log(JSON.stringify(checks,null,2));
