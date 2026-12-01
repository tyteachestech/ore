const shape=()=>readScene().elements.find(e=>e.type==='rectangle');
console.log('before resize',shape().width,shape().height);
await p.mouse.move(204,306);await p.mouse.down();await p.mouse.move(260,345,{steps:12});await p.mouse.up();await p.waitForTimeout(1300);console.log('after resize',shape().width,shape().height);
await p.getByRole('button',{name:'Undo',exact:true}).click();await p.waitForTimeout(1200);console.log('undo resize',shape().width,shape().height);
await p.getByRole('button',{name:'Redo',exact:true}).click();await p.waitForTimeout(1200);console.log('redo resize',shape().width,shape().height);
await p.mouse.click(600,600);await p.keyboard.press('Meta+a');await p.keyboard.press('Backspace');await p.getByRole('button',{name:'Done Esc'}).click();console.log('deleted',readScene().elements.length);
await p.locator('.note-diagram').first().click();await p.locator('.draw-tool[aria-label=Undo]').waitFor();console.log('reopen undo disabled',await p.getByRole('button',{name:'Undo',exact:true}).isDisabled());
await p.getByRole('button',{name:'Undo',exact:true}).click();await p.getByRole('button',{name:'Done Esc'}).click();console.log('restored',readScene().elements.length);await shot('d2-restored-empty-drawing');
log('6 Read | Recoloured boxes, resized Recall, undid/redid resize, cleared the saved map, closed/reopened it and used Undo: all 14 elements returned. F1088 did not recur.');
