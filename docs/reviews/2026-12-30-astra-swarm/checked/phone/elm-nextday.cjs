const { webkit }=require("playwright");
const assert=require("node:assert/strict");
(async()=>{
 const browser=await webkit.connect("ws://[::1]:2360/");
 const mode=process.argv[2]||"light";
 const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,colorScheme:mode});
 try{
  const p=await ctx.newPage();
  p.setDefaultTimeout(4800);
  const shot=tag=>p.screenshot({path:__dirname+'/elm-nextday-'+mode+'-'+tag+'.png'});
  const date=day=>p.clock.setSystemTime(new Date('2026-12-'+day+'T22:10:00Z'));
  await date(30);
  await p.addInitScript(()=>{window.__TAURI_INTERNALS__ ??= {convertFileSrc:p=>'/library-file'+p,transformCallback:()=>0,invoke:()=>Promise.reject(new Error("no Tauri here"))}});
  await p.goto("http://localhost:2363/", {waitUntil:"domcontentloaded",timeout:7000});
  await p.locator('.phone-app').waitFor();await p.waitForTimeout(600);
  const ore=(...args)=>p.evaluate(async a=>{
    const url=performance.getEntriesByType('resource').map(x=>x.name).find(x=>x.includes('/src/ore.ts'));
    return (await import(url||'/src/ore.ts')).ore(...a);
  },args);
  const skills=['Teaching','Piano','Creativity','Learning','Habits','Spanish','Stoicism','AI'];
  const upcoming=skill=>ore('due','--review','--start','--with-today','--with-first','--skill='+skill.toLowerCase());
  let name;
  for(const s of skills){
    const data=await upcoming(s);
    if(!data.queue.length&&(await ore("cards","--skill="+s.toLowerCase())).some(c=>c.state==='draft')){name=s;break}
  }
  if(!name){
    name='Teaching';
    for(const c of (await upcoming(name)).queue) await ore('review',c.id,'--rating=3');
    console.log('Preparation only: rated Teaching due before opening skill');
  }
  const prior=await upcoming(name);
  assert.equal(prior.queue.length,0);
  await p.getByRole('navigation',{name:'Library'}).getByRole('button',{name:'Skills',exact:true}).tap();
  const open=async()=>{
    await p.locator('.phone-skills section button').filter({hasText:name}).first().tap();
    await p.locator('.phone-skill .sh-lead .home-go').waitFor();
    await p.waitForTimeout(580);
  };
  const lead=()=>p.locator('.phone-skill .sh-lead').innerText();
  await open();
  const yesterday=await lead();
  await date(31);
  await p.evaluate(()=>{document.dispatchEvent(new Event('visibilitychange',{bubbles:true}));window.dispatchEvent(new Event('focus'))});
  await p.waitForTimeout(1250);
  const now=await upcoming(name);
  const stillOpen=await lead();
  await shot('open');
  await p.locator('.phone-full:has(.phone-skill) .phone-back').first().tap();
  await p.waitForTimeout(550);
  await open();
  const reopened=await lead();
  await shot('reopened');
  console.log({name,yesterday,dueYesterday:prior.queue.length,dueNow:now.queue.length,firstNow:now.first?.question,stillOpen,reopened});
  assert.ok(now.queue.length>0 && reopened.includes('Start review'),'setup: need an exercise first due tomorrow');
  assert.equal(stillOpen,reopened,'D497: after the day changed, the still-open skill hid the review due today');
 }finally{await ctx.close(); await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
