const quote='Feedback identifies the difference between what you recalled and what the source supports.';
global.peer=await context.newPage();peer.setDefaultTimeout(8000);await peer.addInitScript('window.__ORE_BRIDGE=1762');await peer.addInitScript({path:process.cwd()+'/apps/desktop/scripts/mock/tauri.js'});await peer.clock.setSystemTime(new Date(await page.evaluate(()=>Date.now())));await peer.goto('http://localhost:1761/');
await peer.getByRole('heading',{name:'التعلم بالتذكر — Retrieval 2026',exact:true}).waitFor();await peer.getByRole('button',{name:'1 Highlight'}).click();
await page.getByText(quote,{exact:true}).click();await page.getByRole('textbox',{name:'Note',exact:true}).fill('My in-progress idea: feedback should be specific.');
await peer.getByText(quote,{exact:true}).click();await peer.getByRole('textbox',{name:'Note',exact:true}).fill('Correction from my other window: verify the qualification too.');await peer.keyboard.press('Escape');await wait(700);
await page.bringToFront();await page.keyboard.press('Escape');await wait(500);console.log((await page.locator('body').innerText()).slice(-1300));await shot('d2-highlight-conflict');
