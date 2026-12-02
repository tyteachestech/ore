page.setDefaultTimeout(6000);
await page.getByRole('button',{name:'Not yet',exact:true}).click();
await snap();
