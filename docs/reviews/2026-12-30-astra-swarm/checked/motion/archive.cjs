const {run,sleep,centre}=require('./web.cjs'),{trial,capture,guard,frame,strip}=require('./frames.cjs');
run(async open=>{
 const checks=[];
 for(let i=0;i<1;i++){
 const p=await open();if(process.argv.includes("still"))await p.emulateMedia({reducedMotion:"reduce"});const frames=[];
 await p.locator('.phone-tabs button').nth(2).tap();
 const rows=p.locator('.phone-sources li button:has(.phone-lined)');await rows.nth(1).waitFor();await sleep(250);
 const [first,second]=await rows.evaluateAll(els=>els.slice(0,2).map(n=>n.innerText.split('\n')[0]));
 const pt=await centre(rows.first()),sw=rows.nth(1);
 const clip={x:0,y:0,width:300,height:254};const snap=()=>frame(p,clip,frames);
 await snap();
 await sw.evaluate(b=>{
   const y=b.getBoundingClientRect().top+22;
   window.drag=(type,x)=>{
    const t={identifier:1,clientX:x,clientY:y,pageX:x,pageY:y,target:b};
    b.dispatchEvent(Object.assign(new Event('touch'+type,{bubbles:true,cancelable:true}),{touches:type==='end'?[]:[t],changedTouches:[t]}));
   };
   drag('start',320);drag('move',221);
   window.events=[];
   document.addEventListener("touchend",()=>window.releaseAt=performance.now(),{capture:true,once:true});
   document.addEventListener("pointerdown",()=>window.nextAt=performance.now(),{capture:true,once:true});
   new MutationObserver(()=>{let r=!!document.querySelector('.phone-reader,.phone-source');if(events.at(-1)!==r)events.push(r)}).observe(document.body,{childList:true,subtree:true});
 });
 await sleep(50);await p.evaluate(()=>drag('move',80));await sleep(40);
 await snap();
 const callbacks=await sw.evaluate((b,trial)=>{
   const native=window.setTimeout,delayed=[];
   if(trial)window.setTimeout=function(fn,ms,...a){
    if(ms===200){delayed.push(fn);if(delayed.length===2){
      // The second timer commits Archive. Leave an inert copy of this row to finish its slide.
      const row=b.closest('li'),picture=row.cloneNode(true),r=row.getBoundingClientRect();
      picture.removeAttribute('id');picture.inert=true;picture.setAttribute('aria-hidden','true');
      Object.assign(picture.style,{position:'fixed',left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px',overflow:'hidden',pointerEvents:'none'});
      row.parentElement.append(picture);
      const copy=picture.querySelector('button');copy.style.transition='none';
      const style=getComputedStyle(document.documentElement);
      const duration=style.getPropertyValue('--t-3').trim();
      const anim=copy.animate([{transform:'translateX(-240px)'},{transform:'translateX(-100%)'}],{duration:parseFloat(duration)*(duration.endsWith('ms')?1:1000),easing:style.getPropertyValue('--ease-out').trim(),fill:'forwards'});
      anim.finished.finally(()=>picture.remove());
      window.setTimeout=native;fn();return 0;
    }}
    return native(fn,ms,...a);
   };
   try{drag('end',80)}finally{window.setTimeout=native}
   return delayed.length;
 },trial);
 await sleep(Number(process.argv[4])||0);await p.touchscreen.tap(...pt);
 await snap();await sleep(60);await snap();await sleep(190);await snap();await sleep(520);await snap();
 const info=await p.evaluate(()=>({events,title:document.querySelector('.doc-head h1')?.innerText,top:document.querySelector('.phone-sources li button .phone-lined')?.innerText?.split('\n')[0],toast:document.querySelector('.toast')?.innerText}));
 const remains=(await rows.allInnerTexts()).some(t=>t.startsWith(second));console.log({first,second,callbacks,info,remains});
 checks.push(!remains&&info.title?.includes(first.slice(0,16)));
 console.log('Time from release to new press',await p.evaluate(()=>window.nextAt-window.releaseAt));
 if(info.title){await p.locator('.phone-back').first().tap();await sleep(480)}
 await p.getByRole('button',{name:'Archive',exact:true}).tap(); await sleep(490);
 const archived=p.locator('.phone-sublist').getByText(second,{exact:true});
 await archived.first().waitFor();console.log('in Archive',await archived.count());
 await p.keyboard.press('Meta+z');await archived.first().waitFor({state:'detached'});
 console.log('after Undo',await archived.count(),await p.locator('.toast').allInnerTexts());
 await p.locator('.phone-sublist .phone-back').first().tap();await sleep(470);
 console.log('original second restored', (await rows.allInnerTexts()).some(t=>t.startsWith(second)));await p.close();
 }
 guard(checks.every(Boolean));
})
