const {run,sleep,phone}=require('./web.cjs'),{trial,capture,guard,frame,strip}=require('./frames.cjs');
run(async open=>{
 const p=await open(),habit=process.argv.includes('habit'),normal=process.argv.includes('normal'),frames=[];
 if(phone)await p.clock.setSystemTime(new Date(Date.now()+26*3600e3));
 await p.evaluate(({phone,habit,normal})=>{
  localStorage.removeItem('ore.try-checkin');localStorage.removeItem('ore.try-asked');localStorage.setItem('e2e.check-in','1');
  const day=d=>new Date(Date.now()-d*864e5).toISOString();
  const t={id:'example',note:'Pause before presenting the answer',exact:'Pause before presenting the answer',point:true,active:true,status:'open',ts:day(17),uses:habit?[{ts:day(15)},{ts:day(12)},{ts:day(7)}]:[]};
  if(!phone){
   window.__ORE_REPLY={tries:[t],tried:habit?{...t,done_at:day(0),status:'done'}:{...t,uses:[{ts:day(0)}]}};
   if(!normal&&!habit)window.__ORE_HOLD={tried:['manual']};
   window.give=()=>window.__ORE_RELEASE('tried');
  }else if(!normal)window.__ORE_SLOW={tried:new Promise(resolve=>window.give=resolve)};
 },{phone,habit,normal});
 const tap=l=>phone?l.tap():l.click();
 await tap(p.getByRole('button',{name:'Choose skills',exact:true}));await tap(p.locator('.review-pick .home-go'));
 await p.locator('.checkin').waitFor();
 console.log(await p.locator('.checkin').innerText());
 await tap(p.locator('.checkin .try-did-actions button').first());
 if(normal||habit){
   await p.locator('.try-moment').waitFor();
   const state=()=>p.evaluate(()=>[document.querySelector('.try-moment')?.innerText,document.querySelector('.try-moment .paper-pick,.try-moment .gem')?.getBoundingClientRect().width,!!document.querySelector('.checkin textarea'),!!document.querySelector('.review-q'),getComputedStyle(document.querySelector('.try-moment')||document.body).pointerEvents]);
   await sleep(170);console.log(await state());await sleep(1350);console.log(await state());
   if(!habit){if(phone)await p.locator('.checkin button:has-text("Start review")').first().tap();else await p.keyboard.press('Escape');}
   await p.locator('.review-q').waitFor();console.log('moment after moving on',await p.locator('.try-moment').count());return;
 }
 if(phone)await p.locator('.checkin button:has-text("Not yet")').tap();else await p.keyboard.press('Escape');
 await p.locator('.review-q').waitFor();await sleep(420);
 const clip=phone?{x:5,y:39,width:325,height:155}:{x:285,y:0,width:572,height:392};
 const snap=()=>frame(p,clip,frames);
 if(trial)await p.addStyleTag({content:'body:has(.review-q) .try-moment:has(.gem){display:none}'});
 await snap();await p.evaluate(()=>window.give());
 await p.locator('.try-moment').waitFor({state:'attached'});
 await snap();await sleep(250);await snap();await sleep(400);await snap();await sleep(350);await snap();
 const state=await p.evaluate(()=>{
  const reward=document.querySelector('.try-moment'),box=reward.getBoundingClientRect();
  const overlap=[...document.querySelectorAll('.review-meta,.review-q,.review .skill-chip,.review-head button')].filter(x=>{const b=x.getBoundingClientRect();return b.width&&b.height&&b.left<box.right&&b.top<box.bottom&&b.right>box.left&&b.bottom>box.top});
  return {text:reward.textContent,visible:box.width>0,overlap:overlap.map(x=>x.innerText),focus:document.activeElement.tagName}
 });
 console.log(state);
 await p.locator('.try-moment').waitFor({state:'detached'});await snap();strip('plan-'+(phone?'phone':'mac'),frames);
 guard(!state.visible)
});
