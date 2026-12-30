const {run,phone,sleep,centre}=require('./web.cjs'),{trial,capture,guard,frame,strip}=require('./frames.cjs');
run(async open=>{
 const p=await open();const frames=[];await p.emulateMedia({reducedMotion:'reduce'});
 await p.getByRole('button',{name:'Choose skills',exact:true}).click();await p.locator('.review-pick .home-go').click();
 await p.locator('.review .quiz-ghost:has-text("No idea")').click();
 const rate=p.locator('.review-rate');await rate.waitFor();await sleep(170);
 await p.evaluate(({phone,trial})=>{
  if(phone)window.__ORE_SLOW={review:1800};
  else {window.__ORE_HOLD={review:['manual']};window.__ORE_REPLY={review:{ts:new Date().toISOString(),due_next:new Date().toISOString()}}}
  window.values=[];
  const rating=document.querySelector('.review-rate'),el=rating.querySelector('.day-dot');
  const sample=()=>{
   if(!rating.hasAttribute('aria-busy'))return;
   // Keep the landing at the real end state while Reduce Motion is on.
   if(trial&&matchMedia('(prefers-reduced-motion: reduce)').matches){
    if(el.getAttribute('cy')!=='50')el.setAttribute('cy','50');
    if(el.getAttribute('r')!=='3')el.setAttribute('r','3');
   }
   values.push(['cx','cy','r'].map(a=>Number(el.getAttribute(a))));
  };
  new MutationObserver(sample).observe(rating,{subtree:true,attributes:true,attributeFilter:['cy','r','cx']});
 },{phone,trial});
 const rect=await rate.boundingBox();const clip={x:Math.max(0,rect.x-12),y:rect.y-8,width:236,height:102};
 const snap=()=>frame(p,clip,frames);
 await snap();
 const pt=await centre(rate.locator('.rate-1'));if(!phone){await p.mouse.move(...pt);await sleep(100)}await snap();
 if(phone)await p.touchscreen.tap(...pt);else await p.mouse.click(...pt);
 for(const ms of [35,90,180,230]){await sleep(ms);await snap()}
 const info=await p.evaluate(()=>({samples:values.length,last:values.at(-1),busy:!!document.querySelector('.review-rate[aria-busy]'),held:window.__ORE_HELD}));
 console.log(info);if(!info.samples)throw Error('No landed dot observed');
 strip('rate-'+(phone?'phone':'mac'),frames);
 if(!phone)await p.evaluate(()=>window.__ORE_RELEASE('review'));
 guard(info.last[1]===50&&info.last[2]===3);
});
