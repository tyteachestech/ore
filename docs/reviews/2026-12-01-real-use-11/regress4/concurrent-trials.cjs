module.exports=async()=>{
 global.drawShape=async(page,key,x,y)=>{await page.locator('.draw').focus();await page.keyboard.press(key);let b=await page.locator('.draw-canvas').boundingBox();await page.mouse.move(b.x+x,b.y+y);await page.mouse.down();await page.mouse.move(b.x+x+100,b.y+y+60,{steps:5});await page.mouse.up();};
 global.reopenMap=async(page)=>{await page.locator('.diagram-done').click();await page.locator('.diagram').waitFor({state:'detached'});await page.locator('.note-diagram[aria-label="Diagram concurrent-map, click to edit"]').click();await page.locator('.draw').waitFor();await page.waitForTimeout(400)};
 global.waitSaved=async(page)=>{await page.waitForTimeout(800);await page.waitForFunction(()=>window.__ORE_PENDING===0);};
 let results=[];
 for(let n=1;n<=2;n++){
  await reopenMap(p);await reopenMap(q);let before=brief();
  await drawShape(p,'r',180,400);await waitSaved(p);let a=brief();
  await drawShape(q,'o',450,400);await waitSaved(q);await q.waitForTimeout(600);let both=brief();
  let undo=await q.getByRole('button',{name:'Undo',exact:true}).isEnabled();await snap('d2-concurrent-add-'+n,q);
  log('- Day 2 / Read: F1107 trial '+n+', A adds box then B adds ellipse: '+before.length+' → '+a.length+' → '+both.length+' shapes; merged B Undo enabled='+undo+'.');
  await q.locator('.draw').focus();await q.keyboard.press('Meta+z');await waitSaved(q);let after=brief();
  log('- Day 2 / Read: Undo after merge trial '+n+' leaves '+after.length+' shapes; wanted remove only B ellipse.');
  results.push({before,a,both,undo,after});
 }
 require('fs').writeFileSync(out+'concurrent-adds.json',JSON.stringify(results,null,2));return results.map(x=>({before:x.before.length,a:x.a.length,both:x.both.length,undo:x.undo,after:x.after.length}));
};
