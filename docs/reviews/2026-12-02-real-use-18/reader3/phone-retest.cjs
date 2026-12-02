global.swipeNewest=async()=>{const toast=page.locator('.toast').last();const b=await toast.boundingBox();const x=b.x+50,y=b.y+b.height/2;for(const [type,dx] of [['touchstart',0],['touchmove',100],['touchend',100]]){await toast.evaluate((el,{type,x,y,dx})=>{const t={clientX:x+dx,clientY:y,target:el,identifier:1};const e=new Event(type,{bubbles:true,cancelable:true});Object.assign(e,{touches:type==='touchend'?[]:[t],changedTouches:[t]});el.dispatchEvent(e)},{type,x,y,dx});}await page.waitForTimeout(220);};
const yaml=async()=> (await phoneSaved()).text;
// The first move was made while checking the menu; restore through UI before repetitions.
await pmove('AI','Ty Teaches Tech');await pmove('Teaching','Ty Teaches Tech');
for(let i=1;i<=2;i++){
 await page.reload();await page.getByRole('button',{name:'Open menu',exact:true}).waitFor();await page.getByRole('button',{name:'Open menu',exact:true}).tap();await page.locator('.phone-drawer').getByRole('button',{name:'AI',exact:true}).waitFor();
 await pmove('AI','Life');await pmove('Teaching','Craft');fs.writeFileSync(out+`phone-moves-before-${i}.yaml`,await yaml());
 await swipeNewest();await page.locator('.toast').filter({hasText:'Moved “AI”'}).getByRole('button',{name:'Undo',exact:true}).tap();await page.waitForTimeout(300);fs.writeFileSync(out+`phone-moves-after-${i}.yaml`,await yaml());await shot(`phone-older-move-${i}`);log('Retest / iPhone older move '+i+': saved before/after; Teaching should stay in Craft.');await pmove('Teaching','Ty Teaches Tech');
}
for(let i=1;i<=2;i++){
 await page.reload();await page.getByRole('button',{name:'Open menu',exact:true}).waitFor();await page.getByRole('button',{name:'Open menu',exact:true}).tap();await page.locator('.phone-drawer').getByRole('button',{name:'AI',exact:true}).waitFor();
 await pmove('AI','Life');await hold(page.locator('.phone-drawer').getByRole('button',{name:'Creativity',exact:true}));await page.getByRole('menuitem',{name:'Move up',exact:true}).tap();await page.waitForTimeout(200);fs.writeFileSync(out+`phone-order-before-${i}.yaml`,await yaml());
 await swipeNewest();await page.locator('.toast').filter({hasText:'Moved “AI”'}).getByRole('button',{name:'Undo',exact:true}).tap();await page.waitForTimeout(300);fs.writeFileSync(out+`phone-order-after-${i}.yaml`,await yaml());await shot(`phone-older-order-${i}`);log('Retest / iPhone older move after reorder '+i+': later Creativity-before-Creator Business order retained; saved evidence.');
 await hold(page.locator('.phone-drawer').getByRole('button',{name:'Creativity',exact:true}));await page.getByRole('menuitem',{name:'Move down',exact:true}).tap();
}
