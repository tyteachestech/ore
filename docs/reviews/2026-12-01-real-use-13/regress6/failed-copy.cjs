module.exports=async()=>{
 await p.getByRole('button',{name:'Teaching',exact:true}).first().click();await p.getByText('Your note',{exact:true}).click();await p.locator('.note-editor .ProseMirror').waitFor();await picture('#145fa8','Keep this BLUE picture');await p.waitForTimeout(700);const note=p.locator('.note-editor .ProseMirror');await note.focus();await p.keyboard.press('Meta+ArrowDown');await p.keyboard.press('Enter');await p.waitForTimeout(700);
 for(let i=0;i<2;i++){
  await p.evaluate(()=>window.__ORE_FAIL={notes:'Attachment disk unavailable'});await step('Day 1 / Read: picture copy attachment failure '+(i+1),async()=>{await paste(clip.html,clip.text);await p.waitForFunction(()=>document.querySelectorAll('.note-image').length===2)});await p.evaluate(()=>window.__ORE_FAIL={});await p.waitForTimeout(700);await shot('d1-failed-copy-'+i);log('Day 1 / Read: failed copy '+i+' imageURLs='+JSON.stringify(await note.locator('img').evaluateAll(es=>es.map(i=>i.getAttribute('src'))))+' toast='+(await p.locator('.toast').allTextContents()).join(';'));
  await p.keyboard.press('Meta+z');await p.waitForTimeout(700);
 }
 await ctx.setOffline(true);await step('Day 1 / Read: same picture copy offline',async()=>{await paste(clip.html,clip.text);await p.waitForFunction(()=>document.querySelectorAll('.note-image').length===2)});await shot('d1-offline-copy');log('Day 1 / Read: offline pasted picture URLs '+JSON.stringify(await note.locator('img').evaluateAll(es=>es.map(i=>i.getAttribute('src')))));await ctx.setOffline(false);await p.waitForTimeout(700);await p.keyboard.press('Meta+z');await p.waitForTimeout(700);
 console.log('done failure paths');
};
