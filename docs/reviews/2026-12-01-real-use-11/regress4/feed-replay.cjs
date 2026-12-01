module.exports=async()=>{
 global.selectWords=async(page,phrase)=>{const b=await page.evaluate(phrase=>{const w=document.createTreeWalker(document.querySelector('.doc'),NodeFilter.SHOW_TEXT);for(let n=w.nextNode();n;n=w.nextNode()){let i=n.data.indexOf(phrase);if(i<0)continue;n.parentElement.scrollIntoView({block:'center'});const r=document.createRange();r.setStart(n,i);r.setEnd(n,i+phrase.length);const bs=[...r.getClientRects()];let a=bs[0],z=bs.at(-1);return {x1:a.left+1,y1:a.top+a.height/2,x2:z.right-1,y2:z.top+z.height/2}}},phrase);await page.mouse.move(b.x1,b.y1);await page.mouse.down();await page.mouse.move(b.x2,b.y2,{steps:8});await page.mouse.up();};
 for(let n=1;n<=2;n++){
  await selectWords(p,'A pretty sizable bugfix release');await p.getByText('Not saved',{exact:true}).waitFor({state:'detached'});
  await act('Day 3 / Read: F1103 cancel feed highlight trial '+n,async()=>{await p.keyboard.press('Escape');await p.getByText('Not saved',{exact:true}).waitFor()});await snap('d3-feed-cancel-'+n);
  await p.getByRole('button',{name:'Show sidebar',exact:true}).click();await p.getByRole('button',{name:'All sources',exact:true}).click();
  const fs=require('fs'),root='codex-out/libs/regress4/items/2026';let present=fs.readdirSync(root).filter(x=>x.includes('sqlite-utils'));log('- Day 3 / Read: F1103 left preview '+n+', saved source directories='+JSON.stringify(present));
  if(n===1){await p.getByRole('button',{name:'Feed',exact:true}).click();await p.locator('.row.post').filter({hasText:'sqlite-utils 4.2.2'}).click();await p.getByText('Not saved',{exact:true}).waitFor();}
 }
};
