module.exports=async()=>{
 await step('Day 1 / Review: Good saves and advances',async()=>{await p.locator('button.rate-3').click();await p.locator('.review-rate').waitFor({state:'hidden'})});await p.keyboard.press('Escape');await p.getByRole('button',{name:'Keep going',exact:true}).waitFor();log('Day 1 / Close: '+(await body()).slice(-850));await shot('d1-end');await p.keyboard.press('Escape');
 await step('Day 1 / Read: open Story Spine',()=>openSource('The Story Spine'));await p.getByRole('tab',{name:'Source note',exact:true}).click();await p.locator('.note-editor .ProseMirror').waitFor();console.log((await body()).slice(-1400));
};
