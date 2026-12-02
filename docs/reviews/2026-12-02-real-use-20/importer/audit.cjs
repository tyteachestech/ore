const fs=require('fs'),path=require('path'),crypto=require('crypto'); const YAML=require('../../packages/core/node_modules/yaml');
const lib=path.resolve('codex-out/libs/importer');
function walk(p){return fs.readdirSync(p,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(p,e.name)):[path.join(p,e.name)])}
function doc(p){const raw=fs.readFileSync(p,'utf8'),m=raw.match(/^---\n([\s\S]*?)\n---\n/);return {path:path.relative(lib,p),meta:m?YAML.parse(m[1]):{},body:m?raw.slice(m[0].length):raw}}
const items=walk(lib+'/items').filter(p=>p.endsWith('/doc.md')).map(doc).filter(d=>d.meta.captured_at>='2026-12-03');
const cards=walk(lib+'/cards').filter(p=>p.endsWith('.md')).map(doc);
const records=p=>walk(lib+'/'+p).filter(p=>p.endsWith('.jsonl')).flatMap(p=>fs.readFileSync(p,'utf8').trim().split('\n').filter(Boolean).map(l=>JSON.parse(l))).filter(r=>(r.ts||r.at||r.started_at||'')>='2026-12-03');
const a={items:items.map(d=>({path:d.path,...d.meta,chars:d.body.length,headings:d.body.match(/^#+ .*/gm),tables:(d.body.match(/^\|/gm)||[]).length,images:(d.body.match(/!\[/g)||[]).length,code:(d.body.match(/^```/gm)||[]).length,cards:cards.filter(c=>c.meta.item===d.meta.id).map(c=>({path:c.path,...c.meta,body:c.body}))})),reviews:records('reviews'),sessions:records('sessions')};
fs.writeFileSync('codex-out/importer/audit.json',JSON.stringify(a,null,2));console.log(JSON.stringify({items:a.items.map(i=>({title:i.title,skills:i.skills,cards:i.cards.map(c=>({id:c.id,skills:c.skills}))})),reviews:a.reviews.length,sessions:a.sessions.length},null,2));
