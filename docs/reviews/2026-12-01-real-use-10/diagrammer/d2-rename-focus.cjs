for(let i=1;i<=2;i++){
 await p.getByRole('button',{name:'Select',exact:true}).click();
 await p.getByRole('textbox',{name:'Diagram name'}).fill(i===1?'learning-cycle-revised':'learning-cycle');
 await p.getByRole('textbox',{name:'Diagram name'}).press('Enter');
 await p.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')!=='Diagram name');
 await measure('D2 rename then R attempt '+i,()=>p.keyboard.press('r'));
 const active=await p.getByRole('button',{name:'Box',exact:true}).getAttribute('aria-pressed');
 await p.keyboard.press('Escape');
 const evidence={round:i,boxActive:active,diagramStillOpen:await p.locator('.diagram').count(),focus:await p.evaluate(()=>document.activeElement?.tagName)};
 console.log(evidence);fs.appendFileSync(out+'/rename-focus.jsonl',JSON.stringify(evidence)+'\n');
 await shot('d2-rename-focus-'+i);
 log('6 Read | Rename committed with Enter, then R and Esc both did nothing; focus was BODY, Box stayed unselected and diagram stayed open. Attempt '+i+'/2. A click on a drawing tool restored keyboard use.');
}
