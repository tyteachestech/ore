await page.getByRole('option',{name:'Callout > [!note]',exact:true}).click();await page.keyboard.type('Difficulty is useful only when I can correct the error afterwards.');await page.getByRole('button',{name:'Collapse or expand',exact:true}).click();await shot('d1-note-folded');
await measure('Reopen written source note',async()=>{await page.reload();await page.getByRole('textbox',{name:'Source note',exact:true}).waitFor();});
console.log('NOTE',await page.getByRole('textbox',{name:'Source note',exact:true}).innerText());
await page.getByRole('navigation',{name:'Skills',exact:true}).getByRole('button',{name:'Learning',exact:true}).click();await snap();
