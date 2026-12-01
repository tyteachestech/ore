const fs=require('fs');
module.exports=async()=>{
 global.resize=async(page,label)=>{await pick(page,label);let b=await page.locator('.draw-over .draw-overlay > rect').nth(2).evaluate(e=>e.getBoundingClientRect().toJSON());await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width/2+50,b.y+b.height/2+30,{steps:5});await page.mouse.up();};
 let runs=[];
 for(let i=0;i<2;i++){
  if(i){await reopenMap(p);await reopenMap(q);await pick(p,'Recall');await p.getByRole('button',{name:'Style',exact:true}).click();}
  let color=i?'#1971c2':'#e03131';await p.getByRole('button',{name:color,exact:true}).click();await p.keyboard.press('Escape');await p.waitForTimeout(1800);let a=scene().elements.find(e=>e.id==='f5lQZ1EYcePLfQAjCE8Y');
  await resize(q,'Recall');await q.waitForTimeout(2100);let b=scene().elements.find(e=>e.id==='f5lQZ1EYcePLfQAjCE8Y');
  await snap('d2-color-resize-'+(i+1),q);log('- Day 2 / Read: concurrent same-node color '+color+' and resize trial '+(i+1)+': saved stroke '+a.strokeColor+' → '+b.strokeColor+'; width '+a.width+' → '+b.width+'; '+await q.locator('.toast').allTextContents());runs.push({a,b});
 }
 fs.writeFileSync(out+'concurrent-properties.json',JSON.stringify(runs,null,2));return runs.map(({a,b})=>({from:a.strokeColor,to:b.strokeColor,width:[a.width,b.width]}));
};
