for(let n=1;n<=2;n++){
 await phone.getByRole('heading',{name:'Habits',exact:true}).getByRole('button').tap();await phone.getByRole('textbox',{name:'Rename Habits'}).fill('Habits historian');await phone.keyboard.press('Enter');await phone.waitForTimeout(500);
 await ptap('Your note');await phone.getByRole('textbox',{name:'Skill note'}).fill('Phone fast undo run '+n+'.');await phone.getByRole('banner').last().getByRole('button',{name:'Habits historian',exact:true}).tap();await timed('D3 phone quick Undo after Back '+n,async()=>{await phone.keyboard.press('Meta+z');await phone.waitForTimeout(100)});await phone.waitForTimeout(800);
 console.log('run',n,'note',(await pfiles())['/lib/skills/habits/notes.md']);console.log('heading',await phone.getByRole('heading',{level:1}).allTextContents());console.log((await phone.locator('body').innerText()).slice(-300));await pshot('d3-phone-fast-undo-'+n);
}
