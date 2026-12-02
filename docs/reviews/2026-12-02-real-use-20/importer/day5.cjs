day=5;await page.clock.setSystemTime(new Date('2026-12-07T08:00:00-08:00'));await page.reload();
await page.getByRole('button',{name:'Actions for Learning',exact:true}).click();
await page.getByRole('menuitem',{name:'Review this skill',exact:true}).click();
await page.getByRole('button',{name:'No idea',exact:true}).waitFor();await snap();
