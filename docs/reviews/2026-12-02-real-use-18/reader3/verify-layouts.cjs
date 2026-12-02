const {readFileSync,writeFileSync}=require('fs');
const results=[];
for (const kind of ['mac-moves','mac-drag','phone-moves','phone-order']) for (const n of [1,2]) {
 const p='codex-out/reader3/'+kind;
 const b=Bun.YAML.parse(readFileSync(p+'-before-'+n+'.yaml','utf8')).skills;
 const a=Bun.YAML.parse(readFileSync(p+'-after-'+n+'.yaml','utf8')).skills;
 results.push({kind,n,aiBefore:b.find(x=>x.id==='ai').collection,aiAfter:a.find(x=>x.id==='ai').collection,otherSkillsUnchanged:JSON.stringify(b.filter(x=>x.id!=='ai'))===JSON.stringify(a.filter(x=>x.id!=='ai')),teaching:a.find(x=>x.id==='teaching').collection,creativityBeforeCreator:a.findIndex(x=>x.id==='creativity')<a.findIndex(x=>x.id==='creator-business')});
}
writeFileSync('codex-out/reader3/layout-checks.json',JSON.stringify(results,null,2));console.log(results);
