audit=async label=>{
 const yaml=require(require.resolve('yaml',{paths:[ROOT+'/packages/core']})),docs=[];
 for(const folder of fs.readdirSync(LIB+'/items/2026')){const p=LIB+'/items/2026/'+folder+'/doc.md';if(!fs.existsSync(p))continue;const t=fs.readFileSync(p,'utf8'),m=yaml.parse(t.split('---')[1]);docs.push({id:m.id,title:m.title,type:m.type,status:m.status,captured_at:m.captured_at,finished_at:m.finished_at,enriched_at:m.enriched_at,course:m.course,chars:t.length,headings:(t.match(/^#{1,6} .+$/gm)||[]).length});}
 const out={day,docs,cards:fs.existsSync(LIB+'/cards')?fs.readdirSync(LIB+'/cards').length:0,reviews:fs.existsSync(LIB+'/reviews/2026-12.tys-mac.jsonl')?fs.readFileSync(LIB+'/reviews/2026-12.tys-mac.jsonl','utf8').trim().split('\n').map(JSON.parse):[]};fs.writeFileSync(OUT+'/'+label+'-audit.json',JSON.stringify(out,null,2));console.log({day,sources:docs.length,cards:out.cards,reviews:out.reviews.length});
};
