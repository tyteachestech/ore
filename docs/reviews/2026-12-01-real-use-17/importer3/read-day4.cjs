for(const [title,label] of [['Spacing in Code','code'],['Memory models','math'],['Forgetting curve','word'],['Encoding','pdf-slides']]) {
 await page.getByRole('button',{name:'All sources',exact:true}).click();
 await page.getByRole('tab',{name:'To read',exact:true}).click();
 await page.getByRole('row',{name:new RegExp('^'+title)}).click();
 await page.locator('.doc').waitFor();
 console.log(title, await page.locator('.doc').innerText());
 await page.locator('.doc').hover();await page.mouse.wheel(0,600);await page.locator('.doc').locator('p').last().scrollIntoViewIfNeeded();
 await shot('d4-'+label+'-end');
 console.log('images',await page.locator('.doc img').evaluateAll(es=>es.map(e=>({alt:e.alt,loaded:e.complete&&e.naturalWidth>0}))));
}
await page.getByRole('button',{name:'Source actions',exact:true}).click();await page.getByRole('menuitem',{name:'Reimport',exact:true}).click();await snap();
