globalThis.closeDraw=async()=>{await p.getByRole('button',{name:'Done Esc'}).click();await p.locator('.diagram').waitFor({state:'hidden'});};
globalThis.openDraw=async()=>{await p.locator('.note-diagram').first().click();await p.locator('.draw-tool[aria-label=Undo]').waitFor();};
for(let i=1;i<=2;i++){
 await p.locator('.draw').focus();await p.keyboard.press('Meta+a');await p.keyboard.press('Backspace');await closeDraw();const cleared=readScene().elements.length;
 await openDraw();const disabled=await p.getByRole('button',{name:'Undo',exact:true}).isDisabled();await p.getByRole('button',{name:'Undo',exact:true}).click();await closeDraw();const restored=readScene().elements.length;
 console.log({i,cleared,disabled,restored});fs.appendFileSync(out+'/recovery.jsonl',JSON.stringify({i,cleared,disabled,restored})+'\n');await openDraw();
}
await closeDraw();await p.locator('.note-diagram').first().click({button:'right'});console.log(await p.getByRole('menu').innerText());
