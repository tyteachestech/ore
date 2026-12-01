const fs=require('fs'),path=require('path'),crypto=require('crypto');const hash=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');const root=path.resolve('codex-out/libs/regress2');const out=__dirname;
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).flatMap(x=>x.isDirectory()?walk(path.join(p,x.name)):[path.join(p,x.name)]);
const logs=walk(root).filter(x=>/\/(reviews|sessions)\//.test(x)&&x.endsWith('.jsonl'));
const data=logs.flatMap(p=>fs.readFileSync(p,'utf8').trim().split('\n').filter(Boolean).map(s=>{try{return {file:path.relative(root,p),...JSON.parse(s)}}catch{return null}})).filter(Boolean);
if(process.argv[2]==='baseline')fs.writeFileSync(out+'/baseline.json',JSON.stringify(data.map(hash)));else{const baseline=new Set(JSON.parse(fs.readFileSync(out+'/baseline.json')));const added=data.filter(x=>!baseline.has(hash(x)));fs.writeFileSync(out+'/audit.json',JSON.stringify(added,null,2));console.log(JSON.stringify(added,null,2));}
