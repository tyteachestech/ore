const {run,phone,trial}=require('./lab.cjs'),key=true,gate=process.argv.includes("gate");
const route=async p=>{
 await p.addInitScript(()=>addEventListener("keydown",e=>{const f=window.onSpeedKey;window.onSpeedKey=null;f?.(e)},true));
 await p.route(phone?'**/src/DayLine.tsx*':'**/assets/index-*.js',async r=>{
  const res=await r.fetch(),s=await res.text();
  let body=s;
  if(trial){
   body=phone?s.replace(/(\w+\.landed\) \/ )120/,'$1'+'80'):s.replace('(t-r.landed)/120','(t-r.landed)/80');
   if(body===s)console.error('missing scale',s.match(/.{0,50}landed.{0,60}/g)?.slice(0,6));
  }
  if(gate&&!phone)body=body.replace('!S&&D&&at&&V.jsxs(\x60div\x60,{className:\x60review-card\x60','!S&&D&&at&&D.id===at.id&&V.jsxs(\x60div\x60,{className:\x60review-card\x60');
  await r.fulfill({response:res,body})
 });
};
run(async({fresh,record,wait,settle})=>{
 const {p}=await fresh();await settle(260);
 await p.evaluate(()=>by('.home button',/^Choose skills/).click());await settle(440);
 await p.evaluate(()=>$('.review-pick .home-go').click());await p.waitForSelector('.review-q');await settle(350);
 await p.evaluate(()=>{
  const orig=window.setTimeout;window.changed=0;
  window.setTimeout=(f,t,...a)=>orig(f,window.rating&&t===140?(changed++,trial?100:140):t,...a);
  window.firstId=id();
  window.seen=[];
  new MutationObserver(rs=>rs.forEach(r=>[...r.addedNodes].forEach(n=>{if(n.matches?.('.review-card'))seen.push([n.dataset.id,n.querySelectorAll('*').length])}))).observe($('.review-body'),{childList:true})
 });
 for(let i=0;i<(process.argv.includes('one')?1:5);i++){
  if(!await p.evaluate(()=>$('.rate-2')!=null)){
   await p.evaluate(()=>by('.review button',/^No idea/).click());await settle(300)
  }
  await p.evaluate(v=>window.programmatic=v,process.argv.includes("click"));
  await p.evaluate(key=>{
   window.changed=0;window.seen=[];window.timing=null;window.rating=false;
   const dot=$('.review-rate .day-dot'),radii=[];
   const observer=new MutationObserver(()=>radii.push(+dot.getAttribute('r')));
   observer.observe(dot,{attributes:true,attributeFilter:['r']});
   const arm=e=>{
    window.rating=true;
    window.timing=measure(key?'key':'pointer',()=>{},()=>id()&&id()!==firstId).then(r=>{
     window.rating=false;observer.disconnect();
     return {...r,seen:[...seen],detail:e.detail,trusted:e.isTrusted,changed,radii}
    })
   };if(key&&window.programmatic)addEventListener('click',arm,{capture:true,once:true});else if(key)window.onSpeedKey=arm;else addEventListener('click',arm,{capture:true,once:true})
  },key);
  if(process.argv.includes('click'))await p.evaluate(()=>$('.review .rate-2').click());else if(key)await p.keyboard.press('2');else if(phone)await p.locator('.review .rate-2').tap();else await p.locator('.review .rate-2').click();
  const r=await p.evaluate(()=>timing);record(r,{i,gate});
  await settle(210);await p.evaluate(()=>$('[aria-label="Undo last rating"]').click());
  await p.waitForFunction(()=>id()===firstId);await settle(240)
 }
 await p.evaluate(()=>$('[aria-label="Leave review"]').click());await settle(350)
},{route})
