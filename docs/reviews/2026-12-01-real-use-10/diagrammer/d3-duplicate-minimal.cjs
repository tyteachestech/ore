await p.locator('[contenteditable=true] p').first().click();await p.keyboard.press('Meta+ArrowRight');await p.keyboard.press('Enter');await p.keyboard.type('/diagram');await p.keyboard.press('Enter');await p.locator('.draw-tool[aria-label=Box]').waitFor();
const name=await p.getByRole('textbox',{name:'Diagram name'}).inputValue();
await p.getByRole('button',{name:'Type a map',exact:true}).click();await p.getByRole('textbox',{name:'Links, one per line'}).fill('Retrieve -then-> Check');await p.keyboard.press('Meta+Enter');
await closeDraw();const target=p.locator('.note-diagram').filter({has:p.locator('text=Retrieve')});
const path=root+'/codex-out/libs/diagrammer/skills/learning/diagrams/'+name+'.excalidraw';
const count=()=>JSON.parse(fs.readFileSync(path,'utf8')).elements.length;
for(let i=1;i<=2;i++){
 await p.getByRole('button',{name:'Diagram '+name+', click to edit',exact:true}).click();await p.locator('.draw-tool[aria-label=Box]').waitFor();await p.locator('.draw').focus();await p.keyboard.press('Meta+a');await p.keyboard.press('Meta+d');
 const undoBefore=await p.getByRole('button',{name:'Undo',exact:true}).isDisabled();await closeDraw();const n=count();
 await p.getByRole('button',{name:'Diagram '+name+', click to edit',exact:true}).click();await p.locator('.draw-tool[aria-label=Undo]').waitFor();const undoAfter=await p.getByRole('button',{name:'Undo',exact:true}).isDisabled();
 console.log({i,name,n,undoBefore,undoAfter});fs.appendFileSync(out+'/duplicate-minimal.jsonl',JSON.stringify({i,name,n,undoBefore,undoAfter})+'\n');await shot('d3-duplicate-minimal-'+i);await closeDraw();
}
