const fs=require('fs'),path=require('path');
module.exports=async()=>{
 await reopenMap(p);await reopenMap(q);
 let runs=[];let old='concurrent-map';
 for(let i=1;i<=2;i++){
  const next='concurrent-renamed-'+i;
  await p.locator('.diagram-name').fill(next);await p.locator('.diagram-name').press('Enter');await p.waitForTimeout(1800);
  await pick(q,'Recall');await q.keyboard.press('Shift+ArrowRight');await q.waitForTimeout(2000);
  let dir=path.dirname(diagramPath),read=n=>JSON.parse(fs.readFileSync(path.join(dir,n+'.excalidraw'))).elements.find(e=>e.id==='f5lQZ1EYcePLfQAjCE8Y');
  let a=read(next),b=read(old),note=fs.readFileSync(path.join(dir,'../notes.md'),'utf8');
  log('- Day 2 / Read: diagram filename renamed in A, B moved Recall trial '+i+': linked new x='+a.x+', old-file edit x='+b.x+'; note links old='+note.includes('diagrams/'+old+'.excalidraw')+', new='+note.includes('diagrams/'+next+'.excalidraw')+'.');
  await snap('d2-rename-conflict-'+i,q);runs.push({old,next,a,b,noteLinksOld:note.includes('diagrams/'+old+'.excalidraw'),noteLinksNew:note.includes('diagrams/'+next+'.excalidraw')});
  if(i===1){await q.locator('.diagram-done').click();await q.reload();await q.locator('.note-diagram[aria-label="Diagram '+next+', click to edit"]').click();await q.locator('.draw').waitFor();await q.waitForTimeout(400);old=next;}
 }
 fs.writeFileSync(out+'concurrent-rename.json',JSON.stringify(runs,null,2));return runs.map(({old,next,a,b,noteLinksOld,noteLinksNew})=>({old,next,x:[a.x,b.x],noteLinksOld,noteLinksNew}));
};
