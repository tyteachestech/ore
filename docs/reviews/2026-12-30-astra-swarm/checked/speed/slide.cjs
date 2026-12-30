const {run,phone,trial}=require('./lab.cjs'),key=process.argv.includes('key'),gate=process.argv.includes("gate");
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
 await p.evaluate(()=>by('.home button',/^Choose skills/).click());await settle(620);
 await p.evaluate(()=>$('.review-pick .home-go').click());await p.waitForSelector('.review-q');await settle(350);
 await p.evaluate(()=>{
  const orig=window.setTimeout;window.changed=0;
  window.setTimeout=(f,t,...a)=>orig(f,window.rating&&t===140?(changed++,trial?100:140):t,...a);
  window.firstId=id();
  window.seen=[];
  new MutationObserver(rs=>rs.forEach(r=>[...r.addedNodes].forEach(n=>{if(n.matches?.('.review-card'))seen.push([n.dataset.id,n.querySelectorAll('*').length])}))).observe($('.review-body'),{childList:true})
 });
 if(!phone)throw Error('phone only');
 const shots=process.argv.includes('shots');
 for(let i=0;i<(shots?2:5);i++){
  const colorScheme=i%2?'dark':'light';
  await p.emulateMedia({colorScheme});
  if(!await p.evaluate(()=>$('.rate-2')!=null)){
   await p.evaluate(()=>by('.review button',/^No idea/).click());await settle(350)
  }
  await p.evaluate(()=>{
    window.rating=true;window.changed=0;
    const b=$('.review .rate-2'),dot=$('.review-rate .day-dot');
    const {left,width,top,height}=b.getBoundingClientRect(),x=left+width/2,y=top+height/2;
    const send=(type,clientX)=>b.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerType:'touch',clientX,clientY:y}));
    send('pointerdown',x+18);send('pointermove',x);
    const t=performance.now();let detached=null;
    const mo=new MutationObserver(()=>{if (!b.isConnected){detached=performance.now()-t;mo.disconnect()}});
    mo.observe(document.body,{subtree:true,childList:true});
    window.timing=measure('slide',()=>send('pointerup',x),()=>!b.isConnected&&id()&&id()!==firstId).then(r=>{
      window.rating=false;
      return {...r,detached,changed,radius:+dot.getAttribute('r'),theme:document.documentElement.dataset.theme}
    });
  });
  if(shots){
   await wait(35);
   await p.screenshot({path:__dirname+'/landing-'+colorScheme+(trial?'-t':'-b')+'.png',clip:{x:0,y:530,width:390,height:314}});
  }
  const r=await p.evaluate(()=>timing);record(r,{i,shots});
  await settle(380);await p.evaluate(()=>$('[aria-label="Undo last rating"]').click());
  await p.waitForFunction(()=>id()===firstId);await settle(360)
 }
 await p.evaluate(()=>$('[aria-label="Leave review"]').click());await settle(340)
},{route})
