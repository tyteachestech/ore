await page.getByRole('button',{name:'Home',exact:true}).click();
await page.keyboard.press('Meta+n');
await page.evaluate(paths=>window.__ORE_PICK=paths,['code.pdf','math-note.md','figure.docx'].map(n=>fixtures+'/'+n));
await page.getByRole('button',{name:'File',exact:true}).click();
await timed('Step 6 Retry cancelled batch',()=>page.getByPlaceholder('Paste a link, a file or any text…').press('Enter'),()=>page.getByPlaceholder('Paste a link, a file or any text…').waitFor({state:'hidden'}));
await page.getByRole('button',{name:'All sources',exact:true}).click();await snap();
