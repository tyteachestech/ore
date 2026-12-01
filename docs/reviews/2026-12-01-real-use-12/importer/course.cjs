globalThis.courseFinish=async function(part){
 await page.getByText(`Lesson ${part} of 10`,{exact:true}).waitFor();
 console.log('LESSON '+part+' '+await page.locator('h1').innerText());
 console.log((await page.locator('body').innerText()).slice(400,2100));
 await shot('d'+day+'-lesson-'+part);
 await page.getByRole('button',{name:'Finish',exact:true}).click();
 await page.getByRole('button',{name:'Just mark done',exact:true}).waitFor();
 const t=performance.now();await page.getByRole('button',{name:'Just mark done',exact:true}).click();
 await page.getByRole('button',{name:'Done',exact:true}).waitFor({timeout:55000});timing('Finish course lesson '+part,performance.now()-t,'Saving/finished');
 if(part<10){await page.getByRole('button',{name:'Next lesson',exact:true}).last().click();await page.getByText(`Lesson ${part+1} of 10`,{exact:true}).waitFor();}
 else {await page.getByRole('button',{name:'Done',exact:true}).click();}
 log(`6 Read | Skimmed course lesson ${part}, Finish completed; ${part<10?'Next lesson opens '+(part+1):'course finished'}. Full video playback unavailable.`);
};
