module.exports=async()=>{
 global.openSource=async(title,page=p)=>{await page.keyboard.press('Escape');await page.keyboard.press('Meta+k');await page.locator('[cmdk-input]').fill(title);await page.locator('[cmdk-item]').filter({hasText:title}).first().click();await page.locator('.doc-head').filter({hasText:title}).waitFor();};
 global.paste=async(html,text='',page=p)=>page.locator('.note-editor .ProseMirror').first().evaluate((el,{html,text})=>{const d=new DataTransfer();d.setData('text/html',html);d.setData('text/plain',text);el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true}));},{html,text});
 await step('Day 1 / Review: Start review to usable question',async()=>{await p.getByRole('button',{name:'Start review',exact:true}).click();await p.locator('.review textarea, .review input, .review-prompt').first().waitFor()});console.log(await body());
};
