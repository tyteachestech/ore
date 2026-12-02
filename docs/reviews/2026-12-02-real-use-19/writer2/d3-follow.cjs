await page.evaluate(()=>{Math.random=()=>crypto.getRandomValues(new Uint32Array(1))[0]/4294967296;});console.log('random',await page.evaluate(()=>[Math.random(),Math.random()]));
await measure('Palette Follow dispatch',async()=>{await page.getByRole('option',{name:/^Follow /}).click();await page.getByRole('dialog',{name:'Command palette',exact:true}).waitFor({state:'hidden'});});await snap();
