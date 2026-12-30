const {run,sleep,centre}=require('./web.cjs');
run(async open=>{
 const p=await open();
 if(process.argv.includes('still'))await p.emulateMedia({reducedMotion:'reduce'});
 await p.locator('.home-open:has-text("Building Effective")').first().tap();
 await p.locator('.reader .doc').first().waitFor();await sleep(580);
 const nav=p.locator('.phone-tabs button').nth(2);
 await p.locator('.phone-back').first().tap();
 await sleep(155);
 await p.evaluate(()=>document.addEventListener('pointerdown',e=>{
  const front=document.querySelector('.phone-full');
  console.log('press',e.target.className);
  window.hit={x:e.clientX,front:front?.getBoundingClientRect().left,right:document.querySelector('.phone-tabs button:nth-child(3)').getBoundingClientRect().right,inert:document.querySelector('.phone-shell').inert,target:e.target.closest('button')?.innerText||e.target.className}
 },{once:true,capture:true}));
 await p.touchscreen.tap(...await centre(nav));await sleep(500);
 const active=()=>p.locator('.phone-tabs [aria-current=page]').innerText();
 console.log({firstHit:await p.evaluate(()=>window.hit),active:await active()});
 if(await active()!=='Sources'){await nav.tap();await sleep(150);console.log('settled second tap',await active())}
})
