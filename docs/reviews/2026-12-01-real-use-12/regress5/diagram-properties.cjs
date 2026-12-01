global.resize=async(page)=>{await pick(page,'Recall');let b=await page.locator('.draw-over .draw-overlay > rect').nth(2).boundingBox();await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width/2+50,b.y+b.height/2+30,{steps:5});await page.mouse.up()};
let runs=[];
for(let i=1;i<=2;i++){
 if(i>1){await reopen(p);await reopen(q);await pick(p,'Recall');await p.getByRole('button',{name:'Style',exact:true}).click()}
 await p.getByRole('button',{name:i===1?'#e03131':'#1971c2',exact:true}).click();await p.keyboard.press('Escape');await p.waitForTimeout(1600);const before=brief();await resize(q);await q.waitForTimeout(1800);const merged=brief();await shot('d2-color-resize-'+i,q);
 await q.locator('.draw').focus();await q.keyboard.press('Meta+z');await q.waitForTimeout(1500);const undoB=brief();await shot('d2-undo-merge-'+i,q);
 await p.locator('.draw').focus();await p.keyboard.press('Meta+z');await p.waitForTimeout(1800);const undoA=brief();runs.push({before,merged,undoB,undoA});console.log({i,before,merged,undoB,undoA});
 log('- Day 2 / Read-diagram: same-shape color and size merge '+i+' checked on disk, then Undo in B and A. See diagram-properties.json.');
}
fs.writeFileSync('codex-out/regress5/diagram-properties.json',JSON.stringify(runs,null,2));
