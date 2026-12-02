await move('AI','Ty Teaches Tech');
const read=()=>fs.readFileSync('codex-out/libs/reader3/skills.yaml','utf8');
for(let i=2;i<=2;i++){
 await page.reload();await page.getByRole('button',{name:'Actions for AI',exact:true}).waitFor();
 await move('AI','Life');
 const a=await page.locator('[data-drop-skill="creativity"]').boundingBox();const z=await page.locator('[data-drop-skill="creator-business"]').boundingBox();
 await page.mouse.move(a.x+60,a.y+a.height/2);await page.mouse.down();await page.mouse.move(a.x+70,a.y+a.height/2,{steps:4});await page.waitForTimeout(150);await page.mouse.move(z.x+60,z.y+3,{steps:12});await page.waitForTimeout(150);await page.mouse.up();await page.waitForFunction(()=>window.__ORE_PENDING===0);
 fs.writeFileSync(out+`mac-drag-before-${i}.yaml`,read());
 await page.locator('.toasts').hover();await page.locator('.toast').filter({hasText:'Moved “AI”'}).getByRole('button',{name:'Undo',exact:true}).click();await page.waitForFunction(()=>window.__ORE_PENDING===0);
 fs.writeFileSync(out+`mac-drag-after-${i}.yaml`,read());await shot(`mac-older-drag-${i}`);log('Retest / Mac older move after drag '+i+': inspected YAML saved before/after.');
 // Restore only the reorder for a genuinely fresh second drag.

}
