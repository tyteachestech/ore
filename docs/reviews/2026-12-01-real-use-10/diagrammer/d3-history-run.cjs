const state=()=>JSON.stringify(readScene().elements.map(e=>({id:e.id,x:e.x,y:e.y,width:e.width,height:e.height,text:e.text})));
const before=state();await openDraw();await p.locator('.draw').focus();await p.keyboard.press('Meta+a');await p.keyboard.press('ArrowRight');await p.keyboard.press('ArrowDown');await p.keyboard.press('Meta+d');await closeDraw();const after=state();
await openDraw();for(let i=0;i<3;i++)await p.getByRole('button',{name:'Undo',exact:true}).click();await closeDraw();const undone=state();
await openDraw();for(let i=0;i<3;i++)await p.getByRole('button',{name:'Redo',exact:true}).click();await closeDraw();const redone=state();
console.log({undoMatches:before===undone,redoMatches:after===redone,before:JSON.parse(before).length,after:JSON.parse(after).length});
fs.writeFileSync(out+'/history-run.json',JSON.stringify({undoMatches:before===undone,redoMatches:after===redone,before:JSON.parse(before).length,after:JSON.parse(after).length},null,2));
await openDraw();await p.getByRole('button',{name:'Undo',exact:true}).click();await closeDraw();
log('6 Read | Three-step run (right, down, duplicate), close/reopen, Undo x3 and Redo x3 compared to saved element positions and identities; see history-run.json. Final duplicate removed through Undo.');
