const {run,sleep,centre}=require('./web.cjs'),{trial,capture,guard,frame,strip}=require('./frames.cjs');
run(async open=>{
 const results=[];const p=await open();const frames=[],clip={x:0,y:750,width:279,height:94};
 for(let i=0;i<(capture?1:3);i++){
 await p.locator('[aria-label=Settings]').tap();await p.locator('.phone-back').waitFor();await sleep(410);
 await p.evaluate(({trial,capture})=>{
  window.pressed=null;
  document.addEventListener('pointerdown',e=>{
   const r=document.querySelector('.phone-tabs button:nth-child(3)').getBoundingClientRect();
   window.pressed={frontX:document.querySelector('.phone-full')?.getBoundingClientRect().x,tabRight:r.right,inert:document.querySelector('.phone-shell').inert,hit:e.target.closest('button')?.innerText||e.target.className}
  },{capture:true,once:false});
  const orig=Element.prototype.animate;
  Element.prototype.animate=function(k,o){
   const anim=orig.call(this,k,o);
   if(this.matches('.phone-full,.phone-shell')&&k.at(-1).transform&&(k.at(-1).transform==='translateX(100%)'||k.at(-1).transform==='none'&&this.matches('.phone-shell'))){
    if(capture){anim.pause();anim.currentTime=0}
    // Only Settings' committed Back. Let the existing tab receive the next tap.
    if(trial&&this.matches('.phone-shell')){this.inert=false;this.removeAttribute('aria-hidden')}
    if(this.matches('.phone-shell'))Element.prototype.animate=orig;
   }return anim;
  }
 },{trial,capture});
 await p.locator('.phone-back').tap();
 if(capture)for(const ms of [0,40,80,145]){
  await p.evaluate(ms=>document.querySelectorAll('.phone-full,.phone-shell').forEach(e=>e.getAnimations().forEach(a=>a.currentTime=ms)),ms);
  await frame(p,clip,frames);
 }else await sleep(130);
 const target=p.locator('.phone-tabs button').nth(2);
 const pt=await centre(target);await p.touchscreen.tap(...pt);
 const hit=await p.evaluate(()=>window.pressed);
 if(capture){
  await sleep(70);await frame(p,clip,frames);
  await p.evaluate(()=>document.querySelectorAll('.phone-full,.phone-shell').forEach(e=>e.getAnimations().forEach(a=>a.finish())));
 }
 await p.locator('.phone-full').waitFor({state:'detached'});await sleep(170);
 const active=await p.locator('.phone-tabs [aria-current=page]').innerText();
 console.log({hit,active});results.push(hit?.frontX>hit?.tabRight && active==='Sources');
 if(capture){await frame(p,clip,frames);strip('back',frames)}
 if(active==='Sources')await p.locator('.phone-tabs button').first().tap();
 }
 guard(results.every(Boolean));
})
