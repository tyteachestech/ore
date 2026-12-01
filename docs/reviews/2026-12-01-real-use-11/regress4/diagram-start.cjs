module.exports=async()=>{
 await p.getByLabel('Links, one per line').fill('Recall -> Feedback\nFeedback -> Memory');await p.keyboard.press('Meta+Enter');
 await p.locator('.diagram-name').fill('retrieval-map');await p.locator('.diagram-name').press('Enter');await p.keyboard.press('r');
 log('- Day 1 / Read: F1109 Enter returns drawing keys; selected tool '+await p.locator('.draw-tool[aria-pressed=true]').allTextContents());
 await p.locator('.diagram-name').fill('discard-this');await p.locator('.diagram-name').press('Escape');await p.keyboard.press('Escape');await p.locator('.diagram').waitFor({state:'detached'});
 await p.locator('.note-diagram').last().click();await p.locator('.draw').waitFor();await p.locator('.draw').focus();await p.keyboard.press('Meta+a');await p.keyboard.press('Meta+d');await p.locator('.diagram-done').click();await p.locator('.diagram').waitFor({state:'detached'});
 await p.locator('.note-diagram').last().click();await p.locator('.draw').waitFor();log('- Day 1 / Read: F1108 duplicate Done reopen, Undo enabled='+await p.getByRole('button',{name:'Undo',exact:true}).isEnabled());await p.getByRole('button',{name:'Undo',exact:true}).click();await p.locator('.diagram-done').click();await p.locator('.diagram').waitFor({state:'detached'});return await snap('d1-diagram-created');
};
