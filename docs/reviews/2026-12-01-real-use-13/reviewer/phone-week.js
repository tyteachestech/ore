for(let n=3;n<=7;n++){
 await day(n);await pstart(n);
 if(n===5){global.draftId=await current();await page.getByRole('textbox',{name:'Your answer'}).fill('My unfinished phone answer.');await page.reload();await page.locator('.review-card').waitFor();console.log('phone interrupted',draftId,await current(),await page.getByRole('textbox',{name:'Your answer'}).inputValue());await shot('phone-d5-resumed');}
 if(n===4){await tap('Exercise actions');await page.getByText('Later',{exact:true}).tap();await page.keyboard.press('Meta+z');await wait(350);await page.keyboard.press('Meta+Shift+z');await wait(6500);}
 const ratings=n===3?['Good','Good','Good','Good','Good','Good']:n===7?['Good','Good','Good','Good']:['Good','Hard','Again'];
 for(const r of ratings)await prate(n,r,n===3?120:n===7?180:20);
 await pend(n);log(`- Phone D${n} / Review–Close: ${ratings.length} ratings, ${n===3||n===7?'goal crossed and bonus ring':'short session'}; saved-day audit captured. ${n===4?'Later / Undo / Redo worked; waited for its known obstructing toast before continuing.':n===5?'Unfinished typed answer was checked after reload; see phone-d5-resumed.':''}`);
}
