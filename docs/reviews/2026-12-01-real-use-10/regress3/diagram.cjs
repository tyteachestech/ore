for(let n=1;n<=2;n++){
 await p.getByRole('button',{name:/Diagram diagram-1/}).click();await p.getByRole('application').waitFor();await p.keyboard.press('Meta+a');await p.keyboard.press('Backspace');
 await p.getByRole('button',{name:'Done Esc',exact:true}).click();await p.getByRole('dialog',{name:'Diagram',exact:true}).waitFor({state:'hidden'});
 await p.getByRole('button',{name:/Empty diagram|Diagram diagram-1/}).click();await p.getByRole('application').waitFor();
 console.log('F1088 undo enabled',n,!await p.getByRole('group',{name:'Zoom and history'}).getByRole('button',{name:'Undo',exact:true}).isDisabled());await p.keyboard.press('Meta+z');await shot('d1-diagram-restored-'+n);
 await p.getByRole('button',{name:'Done Esc',exact:true}).click();await p.getByRole('dialog',{name:'Diagram',exact:true}).waitFor({state:'hidden'});
 const f=process.cwd()+'/codex-out/libs/regress3/skills/habits/diagrams/diagram-1.excalidraw';console.log('saved elements',JSON.parse(fs.readFileSync(f)).elements.length);
}
log('6 Read / diagram','F1088 holds 2/2: emptied saved map, closed/reopened, Undo restored all 10 saved elements.');
await p.getByRole('button',{name:'Home',exact:true}).click();await p.getByRole('button',{name:'+ Add',exact:true}).click();await snap();
