await openSource('Why is DNS still hard to learn?');
await p.getByRole('button',{name:'Source actions',exact:true}).click();
await timed('Reimport web article',async()=>{await p.getByText('Reimport',{exact:true}).click();await p.getByText('“Why is DNS still hard to learn?” is already up to date',{exact:true}).waitFor({timeout:30000});});
note('Read/reimport: DNS article reports already up to date; saved Key point and Done status retained.');
await p.getByRole('button',{name:'Source actions',exact:true}).click();await p.getByText('Review this source',{exact:true}).click();await p.getByRole('textbox',{name:'Your answer'}).waitFor({timeout:10000});console.log((await p.locator('body').innerText()).slice(-1800));
