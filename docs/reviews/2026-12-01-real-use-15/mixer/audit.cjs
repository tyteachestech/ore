const fs=require('fs'),path=require('path');const lib=path.resolve('codex-out/libs/mixer'), out=path.resolve('codex-out/mixer');const day=process.argv[2];
const walk=p=>fs.existsSync(p)?fs.readdirSync(p,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(p,e.name)):[path.join(p,e.name)]):[];
const jsonl=p=>fs.existsSync(p)?fs.readFileSync(p,'utf8').trim().split('\n').filter(Boolean).map(l=>JSON.parse(l)):[];
const reviews=jsonl(lib+'/reviews/2026-12.tys-mac.jsonl').filter(x=>x.elapsed_ms!==undefined);const sessions=jsonl(lib+'/sessions/2026-12.tys-mac.jsonl');
const imports=walk(lib+'/items').filter(p=>p.endsWith('/doc.md')&&/cooling-trials|pricing-a-bundle|math|named-authors/.test(p)).map(p=>{let s=fs.readFileSync(p,'utf8');return {file:path.relative(lib,p),title:s.match(/^title: (.*)$/m)?.[1],author:s.match(/^author: (.*)$/m)?.[1],closing:(s.match(/The temperature drops fastest/g)||[]).length,formulas:(s.match(/\$\$/g)||[]).length,chars:s.length}});
const chats=walk(lib+'/chats').filter(p=>p.endsWith('.json')).map(p=>{let s=JSON.parse(fs.readFileSync(p));return {file:path.basename(p),title:s.title,turns:s.turns?.map(t=>({message:t.message,replyChars:t.reply?.length,citations:t.citations?.length,ai:t.ai}))}});
const digs=walk(lib+'/skills').filter(p=>p.endsWith('digs.json')).map(p=>({file:path.relative(lib,p),data:JSON.parse(fs.readFileSync(p))}));
fs.writeFileSync(out+'/audit-'+day+'.json',JSON.stringify({reviews,sessions,imports,chats,digs},null,2));console.log(JSON.stringify({reviews:reviews.length,sessions:sessions.length,imports,chats,digs:digs.length}));
