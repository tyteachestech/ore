const { webkit }=require('playwright');
const assert=require('node:assert/strict');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const btn=(root,name)=>root.getByRole('button',{name,exact:true});
const scheme=process.argv[2];
async function test(p,mode) {
 const tab=async name=>btn(p.getByRole('navigation',{name:'Library'}),name).tap();
 if(mode==='stats'){
   const invoke=async (...args)=>p.evaluate(async a=>{
     const url=performance.getEntriesByType('resource').map(x=>x.name).find(x=>x.includes('/src/ore.ts'));
     const {ore}=await import(url || '/src/ore.ts');
     return await ore(...a);
   },args);
   const cards=await invoke('cards','--skill=teaching');
   console.log('candidate',cards.map(c=>[c.kind,c.state,c.question]));const c=cards.find(c=>c.kind==='prompt');assert(c);
   if(c.state==='draft')await invoke('review',c.id,'--rating=2');
   await p.clock.setSystemTime(new Date('2027-01-18T18:00:00Z'));
   const saved=async ()=>(await invoke('stats','--skill=teaching'))[0].shown.explained;
   const display=async()=>await p.locator('.phone-skill .shown-counts').allInnerTexts();
   const open=async()=>{await p.locator('.phone-skills section button').filter({hasText:/^Teaching/}).first().tap();await sleep(850)};
   await tab('Skills');await open();
   console.log('before',await saved(),await display());
   await btn(p.locator('.phone-skill'),'Start review').first().tap();
   const q=p.locator('.review-q');
   await q.waitFor();console.log('question',await q.innerText());
   await p.locator('.review .quiz-answer:visible').first().fill('Familiarity makes you think you can recall the content.');
   await p.getByRole('radio',{name:'Think so'}).tap();
   await p.locator('.review #review-check').tap();await sleep(620);
   for (let i=0;i<2;i++)await p.getByRole('button',{name:/Mark as got/}).first().tap();
   await btn(p.locator('.review'),'Good').tap();await sleep(1100);
   for(let t=0;t<2 && await btn(p,'Leave review').count();t++){await btn(p,'Leave review').tap(); await sleep(820);}
   console.log('after rating',await saved(),await display(), 'still in review', await p.locator('.review').count());
   await p.locator('.phone-back:visible').first().tap();await sleep(550);await open();
   console.log('reopened',await saved(),await display());
   return;
 }
 if(mode==='picks'){
   await tab("Sources");
   await p.getByRole('button',{name:/^Filter by/}).tap();
   await p.locator('.action-sheet .pick-row').filter({hasText:'Skill'}).tap();
   await p.locator('.action-sheet').getByRole('checkbox',{name:/^Learning/}).tap();
   await sleep(260); await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
   await p.locator('.action-sheet').waitFor({state:'detached'});
   await btn(p,"Select").tap();
   const rows=p.locator('.phone-sources li button');
   const bar=p.locator('.pick-bar');
   for(const t of ["Lecture 4","Why Retrieval"]) await rows.filter({hasText:t}).first().tap();
   console.log('before',await rows.allInnerTexts(),await bar.innerText());
   await btn(bar,'Skills').tap(); await p.locator('.action-sheet .pick-row').filter({hasText:'Learning'}).tap();
   await sleep(880);
   console.log('after',await rows.allInnerTexts(),await bar.allInnerTexts(),await p.locator('.phone-sources').innerText());
   return;
 }
 if(mode==='plan'){
   await p.evaluate(()=>window.__ORE_FAIL={tries:"Refused test"});
   await p.locator('.home-thing .home-open').filter({hasText:'Outline Thursday'}).tap();
   await p.locator('.sh-try .sh-first').waitFor();
   await sleep(560);
   console.log('error',await p.locator('.sh-try').innerText());
   await p.locator('.sh-name[data-to="Reading"]').tap();await sleep(480);
   console.log('Reading sheets',await p.locator('.phone-sheet').count());
   await p.locator('.sh-try .sh-first').tap();
   await p.evaluate(()=>window.__ORE_FAIL={});
   await btn(p,'Try again').first().tap();await sleep(1050);
   console.log('after retry',await p.locator('.phone-skill').innerText(),await p.evaluate(()=>JSON.parse(localStorage.getItem('ore-phone-place')).skillSub));
   return;
 }
 if(mode==='create'){
   await btn(p,'Search').first().tap();
   const input=p.locator('[cmdk-input]');
   await input.fill("New collection");
   await p.locator('[cmdk-item]').filter({hasText:'New collection'}).tap();
   await input.fill("Atlas");
   await p.locator('[cmdk-item]').filter({hasText:'Create collection'}).tap();
   await input.fill("Mapping");
   await p.evaluate(()=>window.__ORE_SLOW={skills:700});
   await p.locator('[cmdk-item]').filter({hasText:'Create skill'}).tap();
   await input.waitFor({state:'detached'});
   await sleep(2000);
   console.log('page',await p.locator('.phone-skill').count(),await p.evaluate(()=>JSON.parse(localStorage.getItem('ore-phone-place')).skill));
   await tab("Skills");
   console.log('saved?',await p.locator('.phone-skills section button').filter({hasText:'Mapping'}).allInnerTexts());
 }
}
(async()=>{
 const browser=await webkit.connect("ws://[::1]:1760/");
 const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,colorScheme:scheme,reducedMotion:scheme==='dark'?'reduce':'no-preference'});
 try {
  for (const mode of process.argv.slice(3)){
   const p=await context.newPage();p.setDefaultTimeout(4350);console.log('---',mode);
   try{
    await p.addInitScript(()=>{window.__TAURI_INTERNALS__ ??= {convertFileSrc:p=>"/library-file"+p,transformCallback:()=>0,invoke:()=>Promise.reject(new Error("no Tauri here"))};localStorage.clear()});
    await p.goto('http://localhost:1772/',{waitUntil:'domcontentloaded',timeout:7500});await p.locator('.phone-app').waitFor();await sleep(850);
    await test(p,mode);
   }catch(e){console.error(e.message,(await p.locator('body').innerText()).slice(-550));process.exitCode=1}
   finally{await p.close()}
  }
 }finally{await context.close();await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
