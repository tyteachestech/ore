global.popup=()=>page.getByRole('dialog',{name:'Highlight',exact:true});
global.select=async(phrase,end)=>{
 const get=()=>page.evaluate(({phrase,end})=>{
  const root=document.querySelector('.doc');const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let a,z;
  for(let n=w.nextNode();n;n=w.nextNode()){if(!a&&n.textContent.includes(phrase))a={n,i:n.textContent.indexOf(phrase)};if(n.textContent.includes(end||phrase))z={n,i:n.textContent.indexOf(end||phrase)+(end||phrase).length};if(a&&z)break;}
  if(!a||!z)throw Error('phrase absent');a.n.parentElement.scrollIntoView({block:'center'});
  const r=document.createRange();r.setStart(a.n,a.i);r.setEnd(z.n,z.i);const rr=r.getClientRects();const first=rr[0],last=rr[rr.length-1];return {x:first.left+1,y:first.top+first.height/2,xx:last.right-1,yy:last.top+last.height/2};
 },{phrase,end});
 let b=await get();await page.waitForTimeout(150);b=await get();
 await measure('Select '+phrase.slice(0,45),async()=>{await page.mouse.move(b.x,b.y);await page.mouse.down();await page.mouse.move(b.xx,b.yy,{steps:8});await page.mouse.up();},()=>popup().waitFor());
};
global.marks=()=>page.evaluate(()=>[...CSS.highlights.entries()].filter(([k])=>k.startsWith('hl-')).map(([k,h])=>[k,[...h].map(r=>r.toString())]));
global.settle=()=>page.waitForFunction(()=>!window.__ORE_PENDING,{},{timeout:20000});
global.audit=label=>{
 const base=path.resolve('codex-out/libs/highlighter2');const found=[];
 for(const year of fs.readdirSync(base+'/items')){const yp=base+'/items/'+year;if(!fs.statSync(yp).isDirectory())continue;for(const dir of fs.readdirSync(yp)){const p=yp+'/'+dir;if(!fs.statSync(p).isDirectory())continue;const doc=fs.existsSync(p+'/doc.md')?fs.readFileSync(p+'/doc.md','utf8'):'';const anns=fs.readdirSync(p).filter(f=>f.startsWith('annotations')).flatMap(f=>fs.readFileSync(p+'/'+f,'utf8').trim().split('\n').filter(Boolean).map(l=>JSON.parse(l)));if(anns.length||/highlighter/i.test(doc))found.push({dir,title:doc.match(/^title: (.*)$/m)?.[1],annotations:anns});}}
 const rev=fs.readdirSync(base+'/reviews').filter(f=>f.endsWith('.jsonl')).flatMap(f=>fs.readFileSync(base+'/reviews/'+f,'utf8').trim().split('\n').filter(Boolean).map(l=>JSON.parse(l)));
 const ses=fs.readdirSync(base+'/sessions').filter(f=>f.endsWith('.jsonl')).flatMap(f=>fs.readFileSync(base+'/sessions/'+f,'utf8').trim().split('\n').filter(Boolean).map(l=>JSON.parse(l)));
 const record={label,day,at:new Date().toISOString(),items:found,reviews:rev.length,sessions:ses.length,lastReview:rev.at(-1),lastSession:ses.at(-1)};fs.appendFileSync(out+'/audit.jsonl',JSON.stringify(record)+'\n');console.log(label, {sourcesWithAnnotations:found.length,reviews:rev.length,sessions:ses.length});
};
