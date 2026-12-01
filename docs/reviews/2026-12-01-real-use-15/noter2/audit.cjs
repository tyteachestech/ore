const fs=require('fs'),path=require('path');const root=path.resolve('codex-out/libs/noter2'); const day=process.argv[2];
const walk=(d)=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):[path.join(d,e.name)]);
const files=walk(root);const note=files.find(p=>p.includes('the-testing-effect-why-retrieval-')&&p.endsWith('notes.md'));
const reviews=files.filter(p=>p.includes('/reviews/')&&p.endsWith('.jsonl')).flatMap(p=>fs.readFileSync(p,'utf8').trim().split('\n').filter(Boolean).map(JSON.parse)).filter(r=>r.ts?.startsWith('2026-12-0'));
const sessions=files.filter(p=>p.includes('/sessions/')&&p.endsWith('.jsonl')).flatMap(p=>fs.readFileSync(p,'utf8').trim().split('\n').filter(Boolean).map(JSON.parse)).filter(r=>(r.ts||r.started||'').startsWith('2026-12-0'));
const diagrams=files.filter(p=>p.endsWith('.excalidraw')).map(p=>{const j=JSON.parse(fs.readFileSync(p));return {file:path.relative(root,p),labels:j.elements?.filter(e=>!e.isDeleted&&e.text).map(e=>e.text),count:j.elements?.length}});
const result={day,note:fs.readFileSync(note,'utf8'),diagrams,reviews,sessions};fs.writeFileSync(`codex-out/noter2/day${day}-audit.json`,JSON.stringify(result,null,2));console.log(JSON.stringify(result).slice(0,5500));
