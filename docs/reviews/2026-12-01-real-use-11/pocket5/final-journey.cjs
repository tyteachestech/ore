await tap('Open menu');await page.waitForTimeout(350);await controls('Drawer');
// Return the collection's original name, then move one skill and reverse it through its toast.
await holdAt(page.locator('.phone-drawer h2').filter({hasText:'Practice'}));await page.getByRole('menuitem',{name:'Rename…',exact:true}).tap();await page.getByRole('textbox',{name:'Collection name'}).fill('Craft');await page.getByRole('textbox',{name:'Collection name'}).press('Enter');await page.waitForTimeout(100);
await holdAt(page.locator('.phone-drawer').getByRole('button',{name:'Storytelling & Writing',exact:true}));
console.log(await page.getByRole('menu').innerText());
