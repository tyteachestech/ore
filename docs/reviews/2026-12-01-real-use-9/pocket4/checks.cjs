const fs=require('fs'),path=require('path');
exports.controls=async(page,label)=>{
const result=await page.evaluate(()=>[...document.querySelectorAll('button,[role=menuitem],[role=option],input,textarea')].flatMap(e=>{
 const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;if(r.width<1||x<0||x>390||y<0||y>innerHeight||!e.contains(document.elementFromPoint(x,y)))return [];
 const points=[[-21,0],[21,0],[0,-21],[0,21]];
 return [{name:e.getAttribute('aria-label')||e.textContent?.trim().slice(0,70)||e.id,box:[Math.round(r.width),Math.round(r.height)],fourEdges:points.map(([dx,dy])=>e.contains(document.elementFromPoint(x+dx,y+dy))),fieldFont:e.matches('input,textarea')?getComputedStyle(e).fontSize:undefined}];
}));
fs.appendFileSync('codex-out/pocket4/controls.jsonl',JSON.stringify({label,controls:result})+'\n');console.log(label,result.length,'controls;',result.filter(e=>e.fourEdges.includes(false)));
};
exports.audit=async(page,day)=>{
const changes=await page.evaluate(()=>new Promise(ok=>{let q=indexedDB.open('ore-phone');q.onsuccess=()=>{let r=q.result.transaction('files').objectStore('files').openCursor(),o={};r.onsuccess=()=>{let c=r.result;if(!c)return ok(o);if(!String(c.key).startsWith('#')&&!String(c.key).includes('/.index/'))o[c.key]=c.value?.text??null;c.continue()}}}));
const root=path.resolve('codex-out/libs/pocket4-phone');
const docs=Object.entries(changes).filter(([p])=>p.endsWith('/doc.md')).map(([p,t])=>({path:p,frontmatter:t?.split('---')[1]}));
const seedCounts={};for(const d of ['cards','reviews','sessions']){let dir=path.join(root,d);seedCounts[d]=fs.existsSync(dir)?fs.readdirSync(dir).filter(n=>d==='cards'?n.endsWith('.md'):n.endsWith('.jsonl')).length:0;}
const result={day,date:await page.evaluate(()=>new Date().toISOString()),seedCounts,changedReviewOrSessionFiles:Object.keys(changes).filter(p=>/\/(reviews|sessions|cards)\//.test(p)),docs,notes:Object.fromEntries(Object.entries(changes).filter(([p])=>p.endsWith('/notes.md'))),feedFiles:Object.fromEntries(Object.entries(changes).filter(([p])=>/feed/.test(p)&&!p.endsWith('doc.md'))),settings:changes['/lib/skills.yaml']};
fs.writeFileSync(`codex-out/pocket4/day${day}-summary.json`,JSON.stringify(result,null,2));console.log({day,seedCounts,reviewChanges:result.changedReviewOrSessionFiles,changedDocs:docs.length});
};
exports.cardChecks=async(page)=>{
 const changes=await page.evaluate(()=>new Promise(ok=>{let q=indexedDB.open('ore-phone');q.onsuccess=()=>{let r=q.result.transaction('files').objectStore('files').openCursor(),o={};r.onsuccess=()=>{let c=r.result;if(!c)return ok(o);if(String(c.key).startsWith('/lib/cards/'))o[c.key]=c.value?.text;c.continue()}}}));
 const result=Object.entries(changes).map(([p,t])=>{const base=fs.readFileSync('codex-out/libs/pocket4-phone/'+p.slice(5),'utf8');return {path:p,identicalToSeed:t===base,beforeFrontmatter:base.split('---')[1],afterFrontmatter:t?.split('---')[1]};});
 fs.writeFileSync('codex-out/pocket4/card-check.json',JSON.stringify(result,null,2));console.log(result);
};
