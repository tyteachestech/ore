(async()=>{
 await page.getByRole('button',{name:'+ Add',exact:true}).waitFor();
 await page.keyboard.press('Meta+n');
 await page.getByRole('textbox',{name:'Link, file path or text',exact:true}).fill('https://podcasts.ox.ac.uk/learning-part-1-sleep-success');
 const t=performance.now();await page.getByRole('textbox',{name:'Link, file path or text',exact:true}).press('Enter');
 await page.getByRole('button',{name:'Cancel',exact:true}).waitFor();await new Promise(r=>setTimeout(r,150));
 const c=performance.now();await page.getByRole('button',{name:'Cancel',exact:true}).click();
 await page.getByRole('button',{name:'Cancel',exact:true}).waitFor({state:'hidden'});timing('Cancel live podcast',performance.now()-c,`Pressed ${Math.round(c-t)} ms into import`);
 await new Promise(r=>setTimeout(r,700));await shot('d6-podcast-cancel');await snap();await audit('d6-cancel');
})()
