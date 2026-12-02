await page.getByRole('button',{name:'Home',exact:true}).click();
for(const name of ['locked.pdf','empty.html','not-word.docx','unresolved-spine.epub']) {
 await page.keyboard.press('Meta+n');const box=page.getByPlaceholder('Paste a link, a file or any text…');await box.fill(fixtures+'/'+name);
 const t=performance.now();await box.press('Enter');
 await page.waitForFunction(()=>window.__ORE_LOG?.some(x=>x.startsWith('add ')&&x.includes('failed'))&&window.__ORE_PENDING===0,{},{timeout:15000}).catch(()=>{});
 await page.getByRole('button',{name:'Cancel',exact:true}).waitFor({state:'hidden'});
 console.log(name,(await page.locator('body').innerText()).slice(-900));log('Step 6 Refusal '+name+': '+Math.round(performance.now()-t)+' ms to settled error (includes other pending reads).');await shot('d4-refuse-'+name.replace('.','-'));
 await page.keyboard.press('Escape');
}
