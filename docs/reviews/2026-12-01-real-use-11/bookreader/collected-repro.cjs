await p.keyboard.press('Enter');
for(let k=0;k<2;k++){
 await p.reload();await p.getByRole('button',{name:'Home',exact:true}).waitFor();await openbook('Field Notebook — 320 Pages');
 await p.getByRole('button',{name:'3 Highlights',exact:true}).click();let t=performance.now();await p.getByText('See the sampling caution before interpreting this result.',{exact:true}).click();await p.waitForTimeout(500);
 let first=await p.getByRole('dialog',{name:'Highlight',exact:true}).count();console.log('COLLECTED',k,first,Math.round(performance.now()-t));await shot('d3-collected-first-'+k);
 if(!first){await p.waitForTimeout(1500);console.log('after 2s',await p.getByRole('dialog',{name:'Highlight',exact:true}).count());await p.getByText('See the sampling caution before interpreting this result.',{exact:true}).click();console.log('second press',await p.getByRole('dialog',{name:'Highlight',exact:true}).count());await shot('d3-collected-second-'+k)}
 if(await p.getByRole('dialog',{name:'Highlight',exact:true}).count())await p.keyboard.press('Enter');
}
