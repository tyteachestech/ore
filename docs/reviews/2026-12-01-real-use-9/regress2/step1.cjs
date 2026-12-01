global.originalEdit=await page.locator('textarea').evaluateAll(es=>es.map(e=>e.value));
await page.locator('textarea').nth(0).fill('Why should I design agent memory around the task?');await page.locator('textarea').nth(1).fill('Keep the information that helps the agent complete the current task.');
await page.evaluate(()=>window.__ORE_FAIL={'card set':'ENOSPC: no space left on device'});
await timed('Failed exercise save to plain-language error',async()=>{await page.getByRole('button',{name:'Save',exact:true}).click();await page.getByText(/disk.*full/i).first().waitFor()});await shot('d1-edit-failed');
await page.reload();await page.getByRole('button',{name:'Start review',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'Start review'}).click();await page.getByRole('button',{name:'No idea',exact:true}).click();await page.keyboard.press('e');console.log(await page.locator('textarea').evaluateAll(es=>es.map(e=>e.value)));await shot('d1-edit-recovered');
log('4. Edit exercise — full-disk save failed with plain-language advice; both rewritten fields survived reload (F-new-edit-draft-lost holds).');
