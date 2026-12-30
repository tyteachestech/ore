const { webkit }=require("playwright");
const assert=require("node:assert/strict");
const color=process.argv[2]||'light', modes=process.argv.slice(3);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const out=__dirname+'/'+color;
const button=(p,name)=>p.getByRole('button',{name,exact:true});
async function hold(row){
 await row.scrollIntoViewIfNeeded(); await sleep(350);
 await row.evaluate(async el=>{
  const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
  const target=document.elementFromPoint(x,y);
  if(!el.contains(target))throw Error("obscured hold");
  const send=(name,dx)=>{const t={target,identifier:1,clientX:x+dx,clientY:y};target.dispatchEvent(Object.assign(new Event(name,{bubbles:true,cancelable:true}),{touches:name==='touchend'?[]:[t],changedTouches:[t]}));};
  send('touchstart',0);
  for(let i=0;i<6;i++){await new Promise(r=>setTimeout(r,100));send('touchmove',i%2)}
  send('touchend',0);
 }); await sleep(300);
}
async function check(p, mode){
 const shot=label=>p.screenshot({path:out+'-'+label+'.png'});
 const tab=async name=>button(p.getByRole('navigation',{name:'Library'}),name).tap();
 const reading= p.locator('.sh-name[data-to="Reading"]');
 async function learn(){
  await tab('Skills');
  await p.locator('.phone-skills section button').filter({hasText:'Learning'}).first().tap();
  await reading.waitFor(); await sleep(550);
 }
 if(['shelf','rename','filter','progress','select'].includes(mode)){
  await learn();
  if(mode==='progress'){
   const count=p.locator('button.shown-count').first();
   console.log('shown:',await p.locator('.skill-hero').innerText());
   await count.tap(); await p.locator('.shown-info').waitFor(); await sleep(300);
   await reading.tap(); await sleep(520);
   console.log('tap dismissed',!await p.locator('.shown-info').count(),'reading opened',await p.locator('.phone-sheet').count());
   return;
  }
  await reading.tap(); await p.locator('.phone-sheet').waitFor(); await sleep(480);
  if(mode==='filter'||mode==='select'){
   await button(p,'Search sources').tap();
   const field=p.locator('.phone-sheet input').first();
   if(mode==='filter'){
    for(const term of ['Testing','Karpicke','hypercorrection']){
     await field.fill(term); await sleep(490);
     console.log(term,await p.locator('.phone-sheet .phone-sources').innerText());
    }
    await shot('filter'); return;
   }
   await field.fill('Testing'); await sleep(500);
  }
  const row=p.locator('.phone-sheet li button').filter({hasText:'Why Retrieval'}).first();
  await hold(row);
  console.log('held', mode, await p.getByRole('menuitem').allInnerTexts());
  await p.getByRole('menuitem',{name:{rename:'Rename',shelf:'Edit exercises',select:'Select'}[mode]}).tap();
  await sleep(520);
  console.log(await p.evaluate(()=>({sheet:!!document.querySelector('.phone-sheet'), renaming:!!document.querySelector('.phone-sheet li input'), exercises:!!document.querySelector('.exercises'), inertEditor:!!document.querySelector('[inert] .exercises'),inertPick:!!document.querySelector('[inert] .pick-bar'),active:document.activeElement.className})));
  await shot(mode); return;
 }
 if(['note','skill','collection','picker'].includes(mode)){
  const q={note:'measurement',skill:'morning walk',collection:'Ty Teaches Tech',picker:'Start review'}[mode];
  await button(p,'Search').first().tap();
  const field=p.locator('[cmdk-input]').first();await field.fill(q);await sleep(780);
  console.log(q,await p.locator('[cmdk-item]').allInnerTexts());
  if(mode==='collection')return;
  await p.locator('[cmdk-item]').filter({hasText:mode==='note'?'Why Retrieval':mode==='skill'?'Habits':'Start review'}).first().tap();await sleep(950);
  console.log('landing',await p.evaluate(()=>({find:document.querySelector('.find-bar')?.innerText,inert:!!document.querySelector('[inert] .find-bar'),left:document.querySelector('.find-bar')?.getBoundingClientRect().x,overview:!!document.querySelector('.sh-name'),note:!!document.querySelector('.phone-skill-note'), text:document.body.innerText.slice(-420)})));
  await shot(mode);return;
 }
 if(['opening','audio','exercise'].includes(mode)){
  if(mode==='audio')await p.route(/\/library-file\/.*\.wav/,r=>r.abort());
  await tab('Sources');
  const row=p.locator('.phone-sources li button').filter({hasText:mode==='audio'?'Lecture 4':mode==='opening'?'Building Effective':'Why Retrieval'}).first();
  if(mode==='exercise'){
   await hold(row);
   await p.getByRole('menuitem',{name:'Edit exercises'}).tap(); await sleep(560);
   const ex=p.locator('button.exercise-row').first();
   await hold(ex); console.log('exercise held',await p.getByRole('menuitem').allInnerTexts());
   await ex.tap(); await sleep(320); console.log('tap editors',await p.locator('.exercises textarea').count());
   return;
  }
  if(mode==='opening')await p.evaluate(()=>window.__ORE_SLOW={show:2800});
  await row.tap(); await sleep(880);
  console.log((await p.locator('.phone-reader').innerText()).slice(0,610));
  await shot(mode);
  if(mode==='opening'){await p.locator('.phone-reader .doc').first().waitFor(); console.log('loaded', (await p.locator('.phone-reader .doc').first().innerText()).slice(0,85));}
  return;
 }
 if(mode==='review'){
  await button(p,'Start review').first().tap();await sleep(750);
  const q=p.locator('.review-q');
  const first=await q.innerText();
  await button(p,'Exercise actions').tap();
  await button(p.locator('.action-sheet'),'Later').tap();await sleep(670);
  const second=await q.innerText(); assert.notEqual(second,first);
  await button(p,'No idea').tap(); await sleep(510);
  console.log({first,second,checked:(await p.locator('.review').innerText()).slice(-150)});
  await p.getByRole('button',{name:/Open in source/}).tap();
  await p.locator('.phone-reader .doc').first().waitFor();await sleep(550);
  await p.locator('.phone-reader .phone-back').first().tap();await sleep(850);
  console.log('Back',await p.evaluate(()=>({review:!!document.querySelector('.review'), reader:!!document.querySelector('.phone-reader'), start:document.body.innerText.includes('Start review')})));
 }
}
(async()=>{
 const browser=await webkit.connect('ws://[::1]:1760/');
 const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,colorScheme:color,reducedMotion:color==='dark'?'reduce':'no-preference'});
 try{
  for(const mode of modes){
   const p=await context.newPage();p.setDefaultTimeout(3800);
   try{
    await p.addInitScript(()=>{window.__TAURI_INTERNALS__ ??= {convertFileSrc:p=>"/library-file"+p,transformCallback:()=>0,invoke:()=>Promise.reject(new Error("no Tauri here"))};localStorage.clear()});
    await p.goto("http://localhost:1772/",{waitUntil:'domcontentloaded',timeout:6500});
    await p.locator('.phone-app').waitFor();await sleep(460); console.log('---',mode);
    await check(p,mode);
   } catch(e){console.error(mode,e.message, (await p.locator('body').innerText()).slice(-500));process.exitCode=1}
   finally{await p.close()}
  }
 }finally{await context.close();await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
