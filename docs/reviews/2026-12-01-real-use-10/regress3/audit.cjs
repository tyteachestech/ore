const fs=require('fs'),path=require('path');const root=process.cwd()+'/codex-out/libs/regress3';const out=process.cwd()+'/codex-out/regress3';
const result={reviews:[],sessions:[]};
for(const type of ['reviews','sessions']) for(const f of fs.readdirSync(root+'/'+type).filter(x=>x.endsWith('.jsonl'))) for(const line of fs.readFileSync(root+'/'+type+'/'+f,'utf8').trim().split('\n')){if(!line)continue;const r=JSON.parse(line);if(r.ts>='2026-12-01T16:00:00' || r.started>='2026-12-01T16:00:00')result[type].push(r);}
for(const r of result.reviews){const f=root+'/cards/'+r.card+'.md';if(fs.existsSync(f))r.current=fs.readFileSync(f,'utf8').split('---')[1];}
fs.writeFileSync(out+'/mac-audit.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2).slice(0,5000));
