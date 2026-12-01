module.exports=async()=>{
 
 global.restartReview=async(page=p)=>{await page.keyboard.press('Escape');await page.keyboard.press('Escape');await page.getByRole('button',{name:'Home',exact:true}).click();await page.getByRole('button',{name:'Start review',exact:true}).click();await page.getByRole('button',{name:/Start review/}).last().click();await page.getByLabel('Your answer',{exact:true}).waitFor()};
 global.editAnswer=async(answer,page=p)=>{if(!await page.getByLabel('Question',{exact:true}).isVisible()){if(!await page.getByRole('button',{name:'Edit exercise'}).isVisible())await page.getByRole('button',{name:/No idea|Show answer/}).click();await page.getByRole('button',{name:'Edit exercise'}).click()};await page.getByLabel('Question',{exact:true}).fill('Give the exact notation or phrase.');await page.getByLabel('Answer',{exact:true}).fill(answer);await page.getByRole('button',{name:'Save',exact:true}).click();await page.getByLabel('Question',{exact:true}).waitFor({state:'hidden'});await restartReview(page)};
 await p.evaluate(()=>window.__ORE_FAIL={grade:'Controlled check unavailable'});
 for(const [answer,typed] of [['Cl−','Cl'],['Cl−','Cl-'],['SO4 2-','SO4 2'],['SO4 2-','SO4 2-'],['O2-','O2'],['O2-','O2-'],['short- and long-term','short and long term'],['SO4−','SO4'],['SO4−','SO4'],['Cl−','cl-']]){
  await editAnswer(answer);await p.getByLabel('Your answer',{exact:true}).fill(typed);if(await p.locator('.quiz-sure button').count()){const sure=p.locator('.quiz-sure button').last();if(await sure.getAttribute('data-state')!=='on')await sure.click();}
  await step(`Day 1 / Review: typed ${typed} for ${answer} (grader failure controlled)`,async()=>{await p.getByRole('button',{name:'Check',exact:true}).click();await p.waitForFunction(()=>document.body.innerText.includes('more try')||!!document.querySelector('.review-rate'))});
  const result=await p.evaluate(()=>({text:document.body.innerText.split('Exercise 1.').pop(),suggested:[...document.querySelectorAll('button')].filter(e=>/suggest|selected/.test(e.className)).map(e=>({text:e.textContent,cls:e.className}))}));log('Day 1 / Review: result '+JSON.stringify({answer,typed,...result}));
  if(answer==='SO4−')await shot('d1-sulfate-'+(typed==='SO4'?'missing-'+Date.now():'case'));
 }
};
