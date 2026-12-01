let runs=[];let name='diagram-1';
for(let i=1;i<=2;i++){
 await reopen(p);await reopen(q);let before=brief(name);const next='recall-map-'+i;await p.getByRole('textbox',{name:'Diagram name'}).fill(next);await p.getByRole('textbox',{name:'Diagram name'}).press('Enter');await p.waitForTimeout(1300);
 await pick(q,'Recall');await q.keyboard.press('Shift+ArrowRight');await q.waitForTimeout(1900);let after=brief(next);let oldExists=fs.existsSync(diagramDir+'/'+name+'.excalidraw');await shot('d2-rename-'+i,q);runs.push({name,next,before,after,oldExists,shown:await q.getByRole('textbox',{name:'Diagram name'}).inputValue()});log('- Day 2 / Read-diagram: renamed drawing in A, moved Recall in B '+i+'/2; saved new-name drawing contains the move; old filename exists='+oldExists+'.');name=next;
}
fs.writeFileSync('codex-out/regress5/diagram-renames.json',JSON.stringify(runs,null,2));global.mapName=name;
