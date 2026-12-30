const {run,phone,sleep,centre}=require('./web.cjs'),{trial,capture,guard,frame,strip}=require('./frames.cjs');
run(async open=>{
 const results=[];
 for(let i=0;i<1;i++){
 const p=await open(),frames=[],clip={x:0,y:0,width:232,height:126};
 const snap=()=>frame(p,clip,frames);
 const view=phone?'.figure-view':'.figure-zoom';
 const press=pt=>phone?p.touchscreen.tap(...pt):p.mouse.click(...pt);
 await p.locator('.home-open:has-text("Building Effective")').first().click();
 await p.waitForFunction(()=>document.querySelector('.doc img')?.naturalWidth>0);await sleep(550);
 const img=p.locator('.doc img').first();await img.evaluate(e=>e.scrollIntoView({block:'center'}));await sleep(500);
 await snap();await press(await centre(img));
 await p.locator(view+'.open').waitFor();await sleep(530);await snap();
 if(trial)await p.evaluate(view=>{
   // Exercise React's own cleanup for a canceled or absent closing transform.
   const box=document.querySelector(view),pic=box.querySelector('img');
   const finish=()=>{if(!box.classList.contains('open')&&matchMedia('(prefers-reduced-motion: reduce)').matches)
     pic.dispatchEvent(new TransitionEvent('transitionend',{bubbles:true,propertyName:'transform'}))};
   pic.addEventListener('transitioncancel',finish);
   new MutationObserver(finish).observe(box,{attributes:true,attributeFilter:['class']});
 },view);
 if(process.argv.includes('early'))await p.emulateMedia({reducedMotion:'reduce'});
 await press(phone?[195,120]:[14,132]);
 if(!process.argv.includes('early')){
   await p.waitForFunction(()=>document.querySelector('.figure-zoom:not(.open) img,.figure-view:not(.open) img')?.getAnimations().some(a=>a.currentTime>=55));
   await p.emulateMedia({reducedMotion:'reduce'});
 }
 await sleep(520);await snap();await sleep(390);await snap();
 const back=p.locator(phone?'.phone-back':'button[aria-label="Back"]').first();
 const pt=await centre(back);
 const state=await p.evaluate(({view,pt})=>({overlay:document.querySelector(view)?.className,hidden:document.querySelector('.doc img').style.visibility,blocked:!!document.elementFromPoint(...pt).closest(view)}),{view,pt});
 await press(pt);await sleep(125);await snap();await sleep(510);await snap();
 const reader=await p.locator('.reader').count();console.log({state,reader});
 results.push(!state.blocked&&!state.overlay&&!reader);
 strip('figure-'+(phone?'phone':'mac'),frames);await p.close();
 }
 guard(results.every(Boolean));
});
