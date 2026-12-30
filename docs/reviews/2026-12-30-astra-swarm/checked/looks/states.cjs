const {run,log,rects,pause,trial,size,shot,tab,skill}=require('./kit.cjs');
const phone=process.argv[2]==='phone', scenario=process.argv[3]||'wait';
const wire=async p=>{if(scenario==='wait')await p.addInitScript(()=>window.__ORE_SLOW={due:15500});if(scenario==='fail')await p.addInitScript(()=>window.__ORE_FAIL={ls:'Unable to read the source list.'})};
const filled=()=>[...document.querySelectorAll('.pill-btn')].filter(e=>e.offsetWidth).map(e=>[e.innerText,getComputedStyle(e).backgroundColor]);
const busy=()=>({focus:document.activeElement.className,visibleFocus:document.activeElement.matches(':focus-visible'),pending:window.__ORE_INFLIGHT||window.__ORE_PENDING,wait:document.querySelector('.home-title.waits')?.innerText,opacity:getComputedStyle(document.querySelector('.home-acts')).opacity,status:[...document.querySelectorAll('.working,[role=status]')].map(e=>e.innerText)});
run(phone,async p=>{
 await pause(p,1900);
 if(scenario==='wait'){
  log(await p.evaluate(busy));await pause(p);
  await trial(p,phone?'waitingphone':'waitingmac','.home-title.waits::before{content:"Opening review…";font:500 14px var(--font);color:var(--muted)} ',phone?{x:0,y:36,width:390,height:358}:{x:785,y:110,width:385,height:284},busy);
  if(!phone)await p.evaluate(()=>window.__ORE_RELEASE('due'));
  await p.locator('.home-ask').first().waitFor({timeout:18000});await pause(p,650);log('resolved',await p.evaluate(busy),await p.locator('.home-ask').first().innerText());return
 }
 if(scenario==='fail'||scenario==='warm'){
  if(scenario==='warm'){
    const move=async tabName=>phone?await tab(p,tabName):await p.locator('.side-tile').filter({hasText:tabName}).click();
    await move(phone?'Sources':'All sources');await pause(p);
    await p.evaluate(()=>window.__ORE_FAIL={today:'Could not refresh today’s progress.'});
    await move(phone?'Today':'Home');await pause(p,1250)
  }
  log('alert',await p.locator('[role=alert]').allInnerTexts());
  await trial(p,(phone?'p':'m')+scenario,':is(.home:has(.home-error),.phone-root:has(.phone-error)) .home-acts .pill-btn.home-go{background:var(--bg-active);color:var(--text)}',phone?{x:0,y:45,width:390,height:510}:{x:265,y:74,width:946,height:427},filled);
  await p.evaluate(()=>window.__ORE_FAIL={});
  await p.getByRole('button',{name:'Try again'}).first().click();await pause(p,1200);log('recovered',await p.evaluate(filled),await p.locator('[role=alert]').allInnerTexts());
  return;
 }
 await p.evaluate(()=>window.__ORE_SLOW={questions:14500,tries:14500});
 if(phone)await skill(p);else await p.locator('.side-main').filter({hasText:'Learning'}).click();
 await pause(p,2500);
 await trial(p,phone?'skillwaitphone':'skillwaitmac','.sh-try:not(:has(.sh-plan,.sh-first))::after{content:"Loading tries…";color:var(--muted)}.sh-asks:not(:has(.sh-asked,.sh-first))::after{content:"Loading questions…";color:var(--muted)}',phone?{x:0,y:330,width:390,height:474}:{x:252,y:124,width:1002,height:560},()=>({pending:window.__ORE_INFLIGHT||window.__ORE_PENDING,rows:[...document.querySelectorAll('.sh-try,.sh-asks,.sh .working')].map(e=>[e.innerText,getComputedStyle(e,':after').content,Math.round(e.getBoundingClientRect().y)])}));
 if(phone){await p.locator('.sh-asks').evaluate(e=>e.scrollIntoView({block:'center'}));await pause(p);await trial(p,'askwaitphone','.sh-asks:not(:has(.sh-asked,.sh-first))::after{content:"Loading questions…";color:var(--muted)}',async()=>({x:0,y:Math.floor((await p.locator('.sh-asks').boundingBox()).y-5),width:390,height:135}),()=>document.querySelector('.sh-asks').innerText)} if(!phone)await p.evaluate(()=>{window.__ORE_RELEASE('questions');window.__ORE_RELEASE('tries')});
 await pause(p,phone?11000:600);log(await p.locator('.sh-try,.sh-asks').allInnerTexts())
},{wire})
