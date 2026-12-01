global.resume=async()=>{await p.reload();await p.getByRole('button',{name:'Start review',exact:true}).click();await p.getByRole('dialog').getByRole('button',{name:/Start review/}).click();if(await p.getByRole('button',{name:'Not yet',exact:true}).isVisible())await p.getByRole('button',{name:'Not yet',exact:true}).click();await p.getByRole('textbox',{name:'Your answer',exact:true}).waitFor();};
global.fact=async(answer,typed,name)=>{
if(await p.getByRole('button',{name:'No idea',exact:true}).isVisible()) await p.getByRole('button',{name:'No idea',exact:true}).click();
if(await p.getByRole('button',{name:'Show answer',exact:true}).isVisible()) await p.getByRole('button',{name:'Show answer',exact:true}).click();
if(!await p.locator('.review textarea').count()){
if(!await p.getByRole('button',{name:'Edit exercise',exact:true}).isVisible())await p.getByRole('button',{name:'Exercise actions'}).click();
await p.getByRole('button',{name:'Edit exercise',exact:true}).click();}
await p.locator('.review textarea').nth(0).fill('Recall the answer: '+name);await p.locator('.review textarea').nth(1).fill(answer);
await p.getByRole('button',{name:'Save',exact:true}).click();await p.getByRole('button',{name:'Edit exercise',exact:true}).waitFor();
await resume();await p.getByRole('textbox',{name:'Your answer',exact:true}).fill(typed);await p.getByRole('radio',{name:'Think so',exact:true}).click();
await timed(name,async()=>{await p.getByRole('button',{name:'Check',exact:true}).click();await p.waitForFunction(()=>!!document.querySelector('.rate-3')||document.body.innerText.includes('One more try.'),{},{timeout:20000}).catch(()=>{});});
console.log((await p.locator('.review').innerText()).slice(-3000));console.log(await p.locator('.review button').evaluateAll(es=>es.filter(e=>/Again|Hard|Good|Easy/.test(e.textContent)).map(e=>({text:e.textContent,cls:e.className}))));await shot(name.replace(/[^a-z0-9]+/gi,'-'));
};
