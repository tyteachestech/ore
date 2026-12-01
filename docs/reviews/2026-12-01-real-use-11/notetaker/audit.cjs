const fs=require('fs'),path=require('path'),crypto=require('crypto');
const root=path.resolve('codex-out/libs/notetaker'),out=path.resolve('codex-out/notetaker');
const day=process.argv[2]||'1';
const source=fs.readdirSync(root+'/items/2026').find(n=>n.startsWith('the-testing-effect-'));
const notes=['items/2026/'+source+'/notes.md','skills/learning/notes.md','skills/teaching/notes.md'];
const audit={day,notes:notes.map(n=>{const text=fs.readFileSync(root+'/'+n,'utf8');fs.writeFileSync(out+'/d'+day+'-'+n.split('/').slice(-2,-1)[0].slice(0,25)+'.md',text);return {path:n,bytes:Buffer.byteLength(text),sha256:crypto.createHash('sha256').update(text).digest('hex'),assets:[...text.matchAll(/!\[[^\]]*\]\(([^ )]+)/g)].map(m=>({link:m[1],exists:fs.existsSync(path.resolve(root,path.dirname(n),m[1]))}))}}),reviews:fs.readFileSync(root+'/reviews/2026-12.tys-mac.jsonl','utf8').trim().split('\n').map(JSON.parse).filter(r=>r.ts>='2026-12-01T16:00:00Z').map(r=>({ts:r.ts,card:r.card,rating:r.rating,elapsed_ms:r.elapsed_ms,due:r.state_after?.due}))};
fs.writeFileSync(out+'/d'+day+'-audit.json',JSON.stringify(audit,null,2));console.log(JSON.stringify(audit,null,2));
