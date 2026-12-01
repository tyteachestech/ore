globalThis.annfile=sourceDir+'/annotations.tys-mac.jsonl';
for(let trial=1;trial<=2;trial++){
 if(trial===2) await page.getByText('Retrieval practice is the act of pulling information out of memory rather than putting it back in.',{exact:true}).last().click();
 await page.getByRole('textbox',{name:'Note',exact:true}).fill('My partial highlight thought '+trial);
 const rows=fs.readFileSync(annfile,'utf8').trim().split('\n').map(JSON.parse);const a=rows.filter(x=>x.id==='01M8R6JZ7J1ZZC1MV0Y6NA4KNJ').at(-1);
 fs.appendFileSync(annfile,JSON.stringify({...a,rev:a.rev+1,ts:new Date(await page.evaluate(()=>Date.now())).toISOString(),note:'External highlight correction '+trial})+'\n');
 await wake();await snap('d1-highlight-conflict-'+trial);
 log('D1 Read highlight conflict '+trial+': open draft='+await page.getByRole('textbox',{name:'Note',exact:true}).inputValue());
 await page.keyboard.press('Escape');await page.waitForTimeout(600);
 const now=fs.readFileSync(annfile,'utf8').trim().split('\n').map(JSON.parse).filter(x=>x.id===a.id).at(-1);
 log('D1 Read highlight conflict '+trial+': after closing popup, latest saved note='+now.note+'; rev='+now.rev);
}
