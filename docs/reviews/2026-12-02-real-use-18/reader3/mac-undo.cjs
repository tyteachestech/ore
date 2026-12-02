// Two repetitions: older move undo must not disturb later move or drag.
await page.getByRole('button',{name:'Home',exact:true}).click();
const read=()=>fs.readFileSync('codex-out/libs/reader3/skills.yaml','utf8');
for(let i=1;i<=2;i++){
 await page.reload();await page.getByRole('button',{name:'Actions for AI',exact:true}).waitFor();
 await move('AI','Life');await move('Teaching','Craft');
 fs.writeFileSync(out+`mac-moves-before-${i}.yaml`,read());
 await page.locator('.toasts').hover();await page.locator('.toast').filter({hasText:'Moved “AI”'}).getByRole('button',{name:'Undo',exact:true}).click();await page.waitForFunction(()=>window.__ORE_PENDING===0);
 fs.writeFileSync(out+`mac-moves-after-${i}.yaml`,read());await shot(`mac-older-move-${i}`);
 log('Retest / Mac older move '+i+': '+(read().match(/id: teaching[\s\S]*?collection: ([^\n]+)/)||[])[1]+' retained for Teaching; AI restored.');
 await move('Teaching','Ty Teaches Tech');
}
for(let i=1;i<=2;i++){
 await page.reload();await page.getByRole('button',{name:'Actions for AI',exact:true}).waitFor();
 await move('AI','Life');
 const a=await page.locator('[data-drop-skill="creativity"]').boundingBox();const z=await page.locator('[data-drop-skill="creator-business"]').boundingBox();
 await page.mouse.move(a.x+60,a.y+a.height/2);await page.mouse.down();await page.mouse.move(a.x+70,a.y+a.height/2,{steps:4});await page.waitForTimeout(150);await page.mouse.move(z.x+60,z.y+3,{steps:12});await page.waitForTimeout(150);await page.mouse.up();await page.waitForFunction(()=>window.__ORE_PENDING===0);
 fs.writeFileSync(out+`mac-drag-before-${i}.yaml`,read());
 await page.locator('.toasts').hover();await page.locator('.toast').filter({hasText:'Moved “AI”'}).getByRole('button',{name:'Undo',exact:true}).click();await page.waitForFunction(()=>window.__ORE_PENDING===0);
 fs.writeFileSync(out+`mac-drag-after-${i}.yaml`,read());await shot(`mac-older-drag-${i}`);log('Retest / Mac older move after drag '+i+': inspected YAML saved before/after.');
 // Restore only the reorder for a genuinely fresh second drag.
 await page.keyboard.press('Meta+z');await page.waitForFunction(()=>window.__ORE_PENDING===0);
}
