await measure('Reopen source from Home',async()=>{await page.getByRole('button',{name:'The Testing Effect: Why Retrieval Beats Rereading',exact:true}).click();await page.getByRole('textbox',{name:'Source note',exact:true}).waitFor();});
await shot('d1-source-reopened');console.log('FOLDS',await page.locator('.ProseMirror details,.ProseMirror .toggle').evaluateAll(x=>x.map(n=>({tag:n.tagName,cls:n.className,text:n.textContent}))));
await page.getByRole('navigation',{name:'Skills',exact:true}).getByRole('button',{name:'Learning',exact:true}).click();await snap();
