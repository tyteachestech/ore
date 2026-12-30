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
 if(!phone)throw Error('phone only');
 const delay=Number(process.argv[4]);
 await p.evaluate(delay=>{
  window.__ORE_SLOW={tried:delay};
  const born=performance.now();
  window.observed=[];
  let last='';
  function watch() {
   const q=document.querySelector('.review-q');
   const ask=document.querySelector('.checkin .checkin-ask');
   const m=document.querySelector('.try-moment');
   const state=[ask?.textContent||'',!!q,!!m,!!document.querySelector('.try-did-actions .settings-btn')];
   if(JSON.stringify(state)!==last){last=JSON.stringify(state);observed.push([Math.round(performance.now()-born),...state]);}
  }
  new MutationObserver(watch).observe(document.body,{childList:true,subtree:true,characterData:true});watch();
 },delay);
 const yet=p.getByRole('button',{name:'Not yet',exact:true});
 await p.evaluate(()=>{window.presses=[];document.addEventListener('click',e=>presses.push([performance.now(),e.target.closest('button')?.textContent]),true)});
 await p.getByRole('button',{name:'Yes, I used it',exact:true}).tap();
 await sleep(140);
 const offered=await yet.isVisible();
 if(offered)await yet.tap();
 else await p.getByRole('button',{name:'Start review',exact:true}).last().tap();
 await sleep(600);
 console.log(await p.evaluate(offered=>({offered,observed,presses,exercise:document.querySelector('.review-q')?.textContent,gem:document.querySelector('.try-moment')?.textContent,skill:document.querySelector('.review-meta')?.textContent}),offered));
});
