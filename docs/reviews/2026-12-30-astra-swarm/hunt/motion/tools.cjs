const {run,sleep,centre}=require('./web.cjs'),{trial,capture,guard,frame,strip}=require('./frames.cjs');
run(async open=>{
 const p=await open(),frames=[];await p.locator('.home-open:has-text("Retrieval")').first().click();
 await p.locator('.doc').first().waitFor();await sleep(850);
 const panel=p.locator('.panel-toggle').first();
 if(await p.locator('.mynotes').count()){await panel.click();await sleep(490)}
 const control=p.locator('.reader-tools [aria-label="Source actions"]');
 const pt=await centre(control);const clip={x:998,y:0,width:282,height:65};
 const snap=()=>frame(p,clip,frames);
 console.log({before:pt});await snap();
 await p.evaluate(trial=>{
  const original=Element.prototype.animate;
  Element.prototype.animate=function(k,o){
   if(trial&&this.matches('.reader-tools')&&k[0]?.translate)k[0].translate='0px 0px';
   const a=original.call(this,k,o);
   if(this.matches('.reader-tools')&&k[0]?.translate)window.toolbar=a;
   return a;
  }
 },trial);
 await p.locator('.side-toggle:visible').first().click();
 await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>{document.getAnimations().filter(a=>a.effect.getTiming().duration===300).forEach(a=>a.pause());r()}))));
 const coords=[];
 for(const t of [0,33,75,130,300]){
 const info=await p.evaluate(({pt,t})=>{
  const moves=document.getAnimations().filter(a=>a.effect.getTiming().duration===300);
  moves.forEach(a=>a.currentTime=t);
  const el=document.querySelector('.reader-tools [aria-label="Source actions"]'),b=el.getBoundingClientRect();
  const hit=document.elementFromPoint(...pt).closest('button');
  return {t,x:b.x+b.width/2,hit:hit?.getAttribute('aria-label')||hit?.innerText,moving:!!window.toolbar};
 },{pt,t});console.log(info);coords.push(info.x);await snap();
 }
 strip('tools',frames);guard(coords.every(x=>Math.abs(x-pt[0])<1));
});
