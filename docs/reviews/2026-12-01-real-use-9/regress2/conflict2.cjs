const title='التعلم بالتذكر — Retrieval 2026';const quote='Feedback identifies the difference between what you recalled and what the source supports.';
for(const p of [page,peer]) {await p.getByText(title,{exact:true}).first().click();await p.getByRole('heading',{name:title,exact:true}).waitFor();await p.getByRole('button',{name:'1 Highlight'}).click();}
console.log('Recovered Collected', (await page.locator('body').innerText()).slice(-600));await shot('d2-collected-recovered');
await page.getByText(quote,{exact:true}).click();await page.getByRole('textbox',{name:'Note',exact:true}).fill('My in-progress idea: feedback should be specific.');
await peer.getByText(quote,{exact:true}).click();await peer.getByRole('textbox',{name:'Note',exact:true}).fill('Correction from my other window: verify the qualification too.');await peer.keyboard.press('Escape');await wait(500);
await page.bringToFront();await page.keyboard.press('Escape');await wait(500);console.log((await page.locator('body').innerText()).slice(-1000));await shot('d2-highlight-conflict');
