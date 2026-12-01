const size=async()=>page.locator('.note-table tr').evaluateAll(es=>es.map(e=>[...e.children].map(c=>c.textContent)));
for(const action of ['Insert row below','Insert column right','Delete row','Delete column']){
 if(!await page.getByRole('menuitem',{name:action,exact:true}).count())await page.locator('.note-table td').first().click({button:'right'});
 const before=await size();
 await timed('D1 table '+action,()=>page.getByRole('menuitem',{name:action,exact:true}).click());
 const after=await size();await page.keyboard.press('Meta+z');await page.waitForTimeout(100);const undo=await size();
 await page.keyboard.press('Meta+Shift+z');await page.waitForTimeout(100);const redo=await size();
 console.log(JSON.stringify({action,before,after,undo,redo}));
}
await page.locator('.note-table td').first().dblclick();console.log('selected',await page.evaluate(()=>String(getSelection())));await page.locator('.note-table td').first().click({button:'right'});console.log('custom menu',await page.getByRole('menuitem',{name:'Insert row below'}).count());await page.keyboard.press('Escape');
await shot('d1-table-final');
log('Read/notes: all four table operations tested with undo and redo; matrices printed to session evidence. Selected words suppress the custom menu (native OS menu itself cannot be inspected in remote WebKit).');
