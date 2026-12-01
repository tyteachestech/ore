let runs=[];
for(let i=1;i<=2;i++){
 await reopen(p);await reopen(q);await pick(p,'Memory');await p.keyboard.press('Delete');await p.waitForTimeout(1500);await pick(q,'Recall');await q.keyboard.press('Shift+ArrowDown');await q.waitForTimeout(1800);const merged=brief(mapName);await shot('d2-remove-merge-'+i,q);await p.locator('.draw').focus();await p.keyboard.press('Meta+z');await p.waitForTimeout(1800);const undone=brief(mapName);await q.locator('.draw').focus();await q.keyboard.press('Meta+z');await q.waitForTimeout(1800);runs.push({merged,undone,undoBoth:brief(mapName)});log('- Day 2 / Read-diagram: delete Memory in A, move Recall in B, Undo in A then B '+i+'/2; disk values in diagram-removes.json.');
}
fs.writeFileSync('codex-out/regress5/diagram-removes.json',JSON.stringify(runs,null,2));console.log(runs);await q.close();await p.locator('.diagram-done').click();await p.locator('.diagram').waitFor({state:'detached'});
