module.exports=async()=>{
 await p.getByRole('button',{name:'No idea',exact:true}).click();await p.locator('.review-rate').waitFor();await p.locator('button.rate-1').click();await p.locator('.review-rate').waitFor({state:'hidden'});await p.keyboard.press('Escape');await p.getByRole('button',{name:'Keep going',exact:true}).waitFor();await p.waitForTimeout(1800);log('Day 2 / Close: '+(await body()).slice(-750));await shot('d2-end');await p.keyboard.press('Escape');
 global.command=async(name)=>{await p.keyboard.press('Meta+k');await p.locator('[cmdk-input]').fill(name);await p.locator('[cmdk-item]').filter({hasText:name}).first().click()};
 for(let i=0;i<2;i++){
  await openSource('Building Effective Agents');await command('Archive source');await p.getByRole('button',{name:'All sources',exact:true}).click();await p.getByRole('tab',{name:'Archived',exact:true}).click();await p.locator('.row').filter({hasText:'Building Effective Agents'}).first().click();await p.locator('.doc-head').filter({hasText:'Building Effective Agents'}).waitFor();
  await p.keyboard.press('Meta+k');await p.locator('[cmdk-input]').fill('restore');await p.locator('[cmdk-item]').filter({hasText:'Restore source'}).waitFor();await shot('d2-restore-palette-'+i);await step('Day 2 / Read: Restore source '+(i+1),async()=>{await p.locator('[cmdk-item]').filter({hasText:'Restore source'}).click();await p.waitForFunction(()=>document.body.innerText.includes('Restored'))});await p.keyboard.press('Meta+z');await p.waitForTimeout(500);log('Day 2 / Read: Restore Undo '+(i+1)+' '+(await p.locator('.toast').allTextContents()).join(';'));await shot('d2-restore-undo-'+i);
  await command('Restore source');await p.waitForTimeout(500);await p.reload();await p.getByRole('button',{name:'Home',exact:true}).waitFor();
 }
};
