const fs=require('fs'),path=require('path'),crypto=require('crypto'),YAML=require('../../packages/core/node_modules/yaml');
const lib=path.resolve('codex-out/libs/tinkerer');
function walk(d){return fs.readdirSync(d,{withFileTypes:true}).filter(x=>!x.name.startsWith('.')).flatMap(x=>x.isDirectory()?walk(path.join(d,x.name)):[path.join(d,x.name)]);}
function meta(f){try{return YAML.parse(fs.readFileSync(f,'utf8').split('---')[1])}catch{return {error:true}}}
const files=walk(path.join(lib,'items'));const items=files.filter(f=>path.basename(f)==='doc.md').map(f=>({path:path.relative(lib,path.dirname(f)),...meta(f)})).map(({path,id,title,status,skills,archived_at})=>({path,id,title,status,skills,archived_at}));
const notes=walk(path.join(lib,'skills')).filter(f=>path.basename(f)==='notes.md').map(f=>({path:path.relative(lib,f),bytes:fs.statSync(f).size,hash:crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex').slice(0,12),tinkerer:fs.readFileSync(f,'utf8').split('\n').filter(x=>/Tinkerer|day two|day three|day four|Day [234]/i.test(x))}));
const jsonl=d=>walk(path.join(lib,d)).filter(f=>f.endsWith('.jsonl')).flatMap(f=>fs.readFileSync(f,'utf8').trim().split('\n').filter(Boolean).map(s=>JSON.parse(s)));
const reviews=jsonl('reviews').filter(r=>r.elapsed_ms!==undefined).map(({ts,card,rating,elapsed_ms,session,state_after})=>({ts,card,rating,elapsed_ms,session,due:state_after?.due}));
const sessions=jsonl('sessions').filter(s=>reviews.some(r=>r.session===s.id));
const digs=walk(path.join(lib,'skills')).filter(f=>path.basename(f)==='digs.json').map(f=>({path:path.relative(lib,f),digs:JSON.parse(fs.readFileSync(f)).map(({id,at,done_at,text,asks})=>({id,at,done_at,text,asks}))}));
const out={items,notes,reviews,sessions,digs};fs.writeFileSync(`codex-out/tinkerer/audit-${process.argv[2]||'now'}.json`,JSON.stringify(out,null,2));console.log(JSON.stringify({items:items.length,ids:new Set(items.map(i=>i.id)).size,notes,reviews,sessions,digs},null,2));
