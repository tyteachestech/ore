const fs=require('fs');
module.exports=async()=>{
 const loc=p.locator('.note-diagram[aria-label="Diagram concurrent-renamed-2, click to edit"]');
 for(let i=1;i<=2;i++){
 await loc.click();await p.locator('.draw').waitFor();await p.waitForTimeout(300);await p.locator('.draw').focus();await p.keyboard.press('Meta+a');await p.keyboard.press('Meta+d');await p.locator('.diagram-done').click();await p.locator('.diagram').waitFor({state:'detached'});await loc.click();await p.locator('.draw').waitFor();let enabled=await p.getByRole('button',{name:'Undo',exact:true}).isEnabled();await p.getByRole('button',{name:'Undo',exact:true}).click();log('- Day 2 / Read: F1108 valid duplicate/reopen/Undo trial '+i+' enabled='+enabled+'.');
 await p.locator('.diagram-name').fill('name-cancel-test');await p.locator('.diagram-name').press('Escape');await p.keyboard.press('r');let chosen=await p.locator('.draw-tool[aria-pressed=true]').allTextContents();log('- Day 2 / Read: F1109 cancel name then R trial '+i+' selected='+chosen+'.');await p.getByRole('button',{name:'Select',exact:true}).click();await p.keyboard.press('Escape');await p.locator('.diagram').waitFor({state:'detached'});
 }
 await p.getByRole('button',{name:'All sources',exact:true}).click();await p.getByRole('tab',{name:'To read',exact:true}).click();
 for(let i=1;i<=2;i++){
 await p.locator('.list .row').nth(0).click({modifiers:['Meta']});await p.locator('.list .row').nth(2).click({modifiers:['Shift']});await p.evaluate(()=>window.__ORE_FAIL={status:'Disk temporarily unavailable'});await act('Day 2 / Read: F1111 failed batch trial '+i,async()=>{await p.locator('.pick-bar').getByRole('button',{name:'Mark done',exact:true}).click();await p.locator('.toast').filter({hasText:'Disk temporarily unavailable'}).first().waitFor();await p.locator('.pick-bar').filter({hasText:'3 picked'}).waitFor()});await snap('d2-batch-failure-'+i);await p.evaluate(()=>delete window.__ORE_FAIL);await p.keyboard.press('Escape');
 }
};
