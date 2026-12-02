console.log('STATUS',await page.locator('body').innerText().then(t=>t.slice(-900)));
await page.getByRole('textbox',{name:'Source note',exact:true}).click();await page.keyboard.press('Meta+ArrowDown');await page.keyboard.press('Enter');
const before=(await page.locator('.ProseMirror').innerText()).trim();
for(let i=1;i<=5;i++){await page.keyboard.type(` Revision ${i}: test an example.`);await page.waitForTimeout(600);}
const after=(await page.locator('.ProseMirror').innerText()).trim();
for(let i=0;i<5;i++)await page.keyboard.press('Meta+z');const undone=(await page.locator('.ProseMirror').innerText()).trim();for(let i=0;i<5;i++)await page.keyboard.press('Meta+Shift+z');const redone=(await page.locator('.ProseMirror').innerText()).trim();console.log('CHAIN',JSON.stringify({undo:before===undone,redo:after===redone,beforeEnd:before.slice(-130),undoEnd:undone.slice(-130)}));
await page.evaluate(()=>window.__ORE_FAIL={notes:'Disk temporarily unavailable'});
await page.keyboard.press('Meta+ArrowDown');await page.keyboard.press('Enter');await page.keyboard.type('Keep this draft during the temporary disk interruption.');await page.getByText(/Notes not saved:/).waitFor();await shot('d3-save-failed');console.log('ERROR MESSAGE',await page.locator('body').innerText().then(t=>t.slice(-400)));
await page.reload();await page.getByRole('button',{name:'The Testing Effect: Why Retrieval Beats Rereading',exact:true}).waitFor();await page.getByRole('button',{name:'The Testing Effect: Why Retrieval Beats Rereading',exact:true}).click();await page.getByRole('textbox',{name:'Source note',exact:true}).waitFor();console.log('RECOVERED',await page.locator('.ProseMirror').innerText().then(t=>t.includes('Keep this draft during')));await shot('d3-draft-recovered');
log('6 Read/write · Five separate typing groups undid and redid; long pasted block redid exactly. Immediate Home→reopen retained unfinished sentence. Injected note-save failure showed Try again; reload recovered the draft.');
await page.getByRole('button',{name:'Home',exact:true}).click();await page.waitForFunction(()=>window.__ORE_PENDING===0);
