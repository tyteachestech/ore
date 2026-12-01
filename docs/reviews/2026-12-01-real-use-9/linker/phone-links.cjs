const taplink=async()=>{const pos=await phone.locator('.phone-note a.ore-link').evaluate(e=>{let r=e.getClientRects()[0],b=e.getBoundingClientRect();return {x:r.x-b.x+r.width/2,y:r.y-b.y+r.height/2}});await phone.tap('.phone-note a.ore-link',{position:pos});};
const ptimed=async(label,fn)=>{let t=await phone.evaluate(()=>performance.now());await fn();let ms=Math.round(await phone.evaluate(()=>performance.now())-t);times.push({day:3,label,ms});fs.writeFileSync(out+'/timings.json',JSON.stringify(times,null,2));console.log(label,ms);};
for(let i=1;i<=2;i++){
 await phone.waitForTimeout(250);
 await ptimed('Phone skill link '+i,async()=>{await taplink();await phone.locator('.phone-source').waitFor()});
 await ptimed('Phone Back returns to skill note '+i,async()=>{await phone.locator('.phone-source').getByRole('button',{name:'Back',exact:true}).tap();await phone.locator('.phone-note .ProseMirror a').waitFor()});
}
await phone.screenshot({path:out+'/d3-phone-return.png'});
log('Read / iPhone · Typed picker link opened the source and Back returned to open skill note twice (F1001 passes). Pasted [[Teaching]] stayed literal here too.');
await taplink();await phone.locator('.phone-source').waitFor();console.log((await phone.locator('body').innerText()).slice(-3000));
