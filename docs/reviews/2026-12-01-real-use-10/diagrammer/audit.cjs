const fs=require('fs'),path=require('path'),crypto=require('crypto');
const root=path.resolve('codex-out/libs/diagrammer');
const files=fs.readdirSync(root,{recursive:true}).filter(f=>f.endsWith('.excalidraw')||f.endsWith('notes.md'));
const result=files.map(f=>{const s=fs.readFileSync(path.join(root,f),'utf8');return f.endsWith('.excalidraw')?{file:f,hash:crypto.createHash('sha256').update(s).digest('hex').slice(0,12),elements:JSON.parse(s).elements.map(e=>({id:e.id,type:e.type,text:e.text,x:e.x,y:e.y,width:e.width,height:e.height,colour:e.backgroundColor,link:e.link}))}:{file:f,text:s}});
fs.appendFileSync('codex-out/diagrammer/audit.jsonl',JSON.stringify({checkpoint:process.argv[2],files:result})+'\n');
console.log(result.map(f=>({file:f.file,hash:f.hash,elements:f.elements?.length,text:f.text})))
