await page.clock.setSystemTime(new Date('2026-12-03T08:00:00-08:00'));await page.reload();await page.waitForTimeout(900);
await page.getByRole('button',{name:'Field notes on retrieval',exact:true}).click();await page.waitForTimeout(300);
globalThis.brokenFile=lib+'/'+added.path;globalThis.cleanDoc=fs.readFileSync(brokenFile,'utf8');
for(const [kind,breakIt] of [['quote',t=>t.replace(/^title:.*$/m,'title: "Unclosed title')],['missing',t=>t.replace(/^title:.*\n/m,'')],['type',t=>t.replace(/^title:.*$/m,'title: [not, a, title]')]]){
 for(let trial=1;trial<=2;trial++){
  fs.writeFileSync(brokenFile,breakIt(cleanDoc));await wake();await snap('d3-'+kind+'-reader-'+trial);
  log('D3 Read '+kind+' '+trial+': source reader body retained='+((await page.locator('body').innerText()).includes('Recall before rereading makes gaps visible.'))+'; warning='+((await page.locator('body').innerText()).match(/(typo|invalid|couldn.t|no longer|error|moved|deleted)[^\n]*/gi)||[]).join(' | '));
  await page.getByRole('button',{name:'All sources',exact:true}).click();await page.waitForTimeout(400);await snap('d3-'+kind+'-list-'+trial);
  log('D3 Open '+kind+' '+trial+': source disappeared from list='+!(await page.getByText('Field notes on retrieval',{exact:true}).count())+'; other source available='+!!(await page.getByText('The Testing Effect: Why Retrieval Beats Rereading',{exact:true}).count()));
  fs.writeFileSync(brokenFile,cleanDoc);await wake();await page.getByText('Field notes on retrieval',{exact:true}).last().click();await page.waitForTimeout(350);
 }
}
