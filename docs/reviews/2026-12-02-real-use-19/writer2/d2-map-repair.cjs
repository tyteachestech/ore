const restoreRandom=()=>{const f=document.createElement('iframe');document.documentElement.append(f);Math.random=f.contentWindow.Math.random;f.remove();};
await page.addInitScript(restoreRandom);await page.evaluate(restoreRandom);
log('Harness correction · Forced cart-ending Math.random also made drawing IDs identical. Excluded that synthetic drawing result; restored native randomness and rebuilt through the diagram UI.');
await page.getByRole('navigation',{name:'Skills',exact:true}).getByRole('button',{name:'Learning',exact:true}).click();await page.locator('.ProseMirror:visible').waitFor();await snap();
