day=2; await p.clock.setSystemTime(new Date('2026-12-02T08:00:00-08:00'));await p.reload();await p.locator('main').waitFor();await p.waitForFunction(()=>!window.__ORE_PENDING);
await timed('Keyboard review picker',()=>p.keyboard.press('Meta+r'),()=>p.getByText('What to review',{exact:true}).waitFor());await timed('Keyboard start review',()=>p.keyboard.press('Enter'),()=>p.getByRole('textbox',{name:'Your answer',exact:true}).waitFor());
console.log('D2 FIRST',await p.locator('.review-q').innerText());
await p.keyboard.type('Agent memory keeps useful information across separate conversations.');await p.keyboard.press('Meta+l');await p.waitForFunction(()=>!window.__ORE_PENDING);await history('Undo');console.log('LATER DRAFT',await p.getByRole('textbox',{name:'Your answer',exact:true}).inputValue());await history('Redo');
await rate('Good',75000,p,true);await history('Undo');await history('Redo');
await p.keyboard.press('Meta+Backspace');await p.keyboard.press('e');await p.keyboard.press('Meta+a');await p.keyboard.type('Name the key idea in your own words.');await timed('Keyboard save edit',()=>p.keyboard.press('Meta+Enter'),()=>p.locator('.review-q').waitFor());await p.waitForFunction(()=>!window.__ORE_PENDING);await history('Undo');await history('Redo');
await rate('Good',75000,p,true);for(let i=0;i<4;i++)await rate(i===1?'Again':'Good',75000,p,true);await ss();
