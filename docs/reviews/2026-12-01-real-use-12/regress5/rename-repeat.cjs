let runs=[];let current='recall-map-2';
for(let i=1;i<=2;i++){
 if(await p.locator('.diagram').count())await p.locator('.diagram-done').click();await p.reload();await p.locator('.side-item').first().waitFor();await openSource('The Testing Effect');await p.getByRole('tab',{name:'Source note',exact:true}).click();await p.locator('.note-diagram').first().waitFor();await p.locator('.note-diagram').first().click();await p.locator('.draw').waitFor();
 await q.reload();await q.locator('.side-item').first().waitFor();await openSource('The Testing Effect',q);await q.getByRole('tab',{name:'Source note',exact:true}).click();await q.locator('.note-diagram').first().waitFor();await q.locator('.note-diagram').first().click();await q.locator('.draw').waitFor();await q.waitForTimeout(300);
 let before=brief(current);let next='rename-verified-'+i;
 await p.getByRole('textbox',{name:'Diagram name'}).fill(next);await p.getByRole('textbox',{name:'Diagram name'}).press('Enter');await p.waitForTimeout(1400);
 const stayed=await q.locator('.diagram').count();if(stayed){await pick(q,'Recall');await q.keyboard.press('Shift+ArrowRight');await q.waitForTimeout(1700)}
 const after=brief(next);await shot('d2-rename-verify-'+i,q);runs.push({current,next,stayed,before,after,oldExists:fs.existsSync(diagramDir+'/'+current+'.excalidraw')});console.log(runs.at(-1));current=next;
}
global.mapName=current;fs.writeFileSync('codex-out/regress5/diagram-renames.json',JSON.stringify(runs,null,2));
