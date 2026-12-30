// node codex-out/reader/cedar/rtl-stamp.cjs [mac|phone]
// Use the mixed English line from the F3204 unit test in a recording transcript.
const {webkit}=require('playwright');
const phone=process.argv[2]==='phone';
const phrase='الشمس - the sun, a solar letter';
const sample='## '+phrase+'\n\n[00:00] '+phrase+'\n\n[00:09] جملة باللغة العربية وحدها.\n\n';
(async()=>{
 const browser=await webkit.connect("ws://[::1]:2800/");
 const context=await browser.newContext(phone?{viewport:{width:390,height:844},hasTouch:true,isMobile:true}:{viewport:{width:1280,height:800},deviceScaleFactor:2});
 try{
  const page=await context.newPage();page.setDefaultTimeout(7000);
  if(phone){
   await page.addInitScript(()=>{window.__TAURI_INTERNALS__??={convertFileSrc:p=>'/library-file'+p,transformCallback:()=>0,invoke:()=>Promise.reject(new Error('no Tauri here'))}});
   await page.route('**/library.json',async r=>{
    const response=await r.fetch(),data=await response.json();
    for(const [k,v] of Object.entries(data)) if(k.endsWith('doc.md')&&v?.includes('Today we look at why testing yourself'))data[k]=v+'\n\n'+sample;
    await r.fulfill({response,json:data});
   });
   await page.goto('http://localhost:2806/');
   await page.getByRole('navigation',{name:'Library'}).getByRole('button',{name:'Sources',exact:true}).tap();
   const rows=page.locator('.phone-sources li button');await rows.first().waitFor();
   const row=rows.filter({hasText:'Lecture 4'}).first();
   if(!await row.count())await page.locator('.phone-which button[aria-pressed=false]').tap();
   await row.tap();
  }else{
   await page.addInitScript(()=>{window.__ORE_BRIDGE=2805});
   await page.addInitScript({path:process.cwd()+'/apps/desktop/scripts/mock/tauri.js'});
   await page.addInitScript(sample=>{window.__ORE_EDIT={show:r=>({...r,body:r.body+'\n\n'+sample})}},sample);
   await page.goto('http://localhost:2804/');
   await page.getByRole('button',{name:/^All sources/}).click();
   await page.locator('main .row').filter({hasText:'Lecture 4'}).first().locator('.row-main > :first-child').click({position:{x:20,y:8}});
  }
  await page.locator('.reader-scroll[data-whole]').first().waitFor();
  const p=page.locator('article.doc p.tp').filter({hasText:phrase}).first();
  await p.scrollIntoViewIfNeeded();await page.waitForTimeout(350);
  const box=async()=>p.evaluate(el=>{
   const n=el.lastChild;
   function word(s){const r=document.createRange(),i=n.data.indexOf(s);r.setStart(n,i);r.setEnd(n,i+s.length);
     const b=r.getBoundingClientRect();return [Math.round(b.left),Math.round(b.top)]}
   return {heading:getComputedStyle(el.previousElementSibling).direction,transcript:getComputedStyle(el).direction,arabicOnly:getComputedStyle(el.nextElementSibling).direction,arabicWord:word('الشمس'),englishWord:word('the')};
  });
  const before=await box();await p.evaluate(el=>el.dir='ltr');const trial=await box();
  console.log({phone,before,trial});
  if(before.heading!=='ltr'||before.arabicOnly!=='rtl')throw new Error('bad control');
  if(before.transcript!=='ltr')throw new Error('F3204: the English line still flips in a transcript');
 }finally{await context.close();await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
