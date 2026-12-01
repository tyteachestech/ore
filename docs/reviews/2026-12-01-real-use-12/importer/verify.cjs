const fs=require('fs'),path=require('path'),crypto=require('crypto');
const ROOT=process.cwd(),OUT=ROOT+'/codex-out/importer',LIB=ROOT+'/codex-out/libs/importer';
const yaml=require(require.resolve('yaml',{paths:[ROOT+'/packages/core']}));
const docs=fs.readdirSync(LIB+'/items/2026').map(n=>{const dir=LIB+'/items/2026/'+n,t=fs.readFileSync(dir+'/doc.md','utf8');return {dir,meta:yaml.parse(t.split('---')[1]),body:t.slice(t.indexOf('\n---',4)+5)};});
const report=docs.map(({dir,meta:m,body:b})=>({id:m.id,title:m.title,type:m.type,author:m.author||null,published:m.published||null,status:m.status,headings:(b.match(/^#{1,6} .+$/gm)||[]),images:(b.match(/!\[[^\]]*\]\(([^)]+)\)/g)||[]),tables:(b.match(/^\|[ -:|]+\|$/gm)||[]).length,code_fences:(b.match(/^```/gm)||[]).length,stamps:(b.match(/\[\d+:\d\d(?::\d\d)?\]/g)||[]),originals:fs.readdirSync(dir).filter(n=>n.startsWith('source.')||n.endsWith('.vtt')),chars:b.length,start:b.slice(0,100),end:b.slice(-100)}));
// Keep the audit compact: all video stamps need not be repeated in the report.
for(const r of report){const stamps=r.stamps;r.stamps={count:stamps.length,first:stamps[0],last:stamps.at(-1)};if(r.headings.length>12)r.headings={count:r.headings.length,first:r.headings.slice(0,3),last:r.headings.slice(-3)};}
fs.writeFileSync(OUT+'/content-audit.json',JSON.stringify(report,null,2));
console.log(report.map(r=>({title:r.title,chars:r.chars,stamps:r.stamps,tables:r.tables,images:r.images.length,code:r.code_fences/2})));
