await p.getByRole('banner').last().getByRole('button',{name:'Learning',exact:true}).tap();
let name='Learning';for(let n=1;n<=2;n++){
 const renamed='Learning regress '+n;await p.getByRole('heading',{level:1,name,exact:true}).getByRole('button').tap();await p.getByRole('textbox',{name:'Rename '+name}).fill(renamed);await p.keyboard.press('Enter');await p.waitForTimeout(350);
 await p.getByRole('button',{name:'Your note',exact:true}).tap();await p.getByRole('textbox',{name:'Skill note'}).fill('Immediate undo run '+n+'.');await p.getByRole('banner').last().getByRole('button',{name:renamed,exact:true}).tap();await p.keyboard.press('Meta+z');await p.waitForTimeout(500);await p.getByRole('button',{name:'Your note',exact:true}).tap();console.log('F1096 text',n,await p.getByRole('textbox',{name:'Skill note'}).innerText());await shot('d1-phone-fastundo-'+n);await p.getByRole('banner').last().getByRole('button',{name:renamed,exact:true}).tap();name=renamed;
}
await p.getByRole('heading',{level:1,name,exact:true}).getByRole('button').tap();await p.getByRole('textbox',{name:'Rename '+name}).fill('Learning');await p.keyboard.press('Enter');
log('6 Read / note','F1096 holds twice: immediate Cmd-Z during Back restores note, leaves prior rename in place. F1098 offset 15pt taps fold/unfold twice. Warm-up is not offered on phone skill or note screens.');
await p.getByRole('button',{name:'Forge',exact:true}).tap();await p.reload();await snap();
