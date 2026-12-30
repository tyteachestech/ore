// node codex-out/reader/cedar/rtl-table.cjs [phone|mac]
// Supply a wide Arabic table in the seed's Arabic article via in-page responses only.
const {webkit}=require('playwright');
const phone=process.argv[2]==='phone';
const title='أثر الاختبار';
const col=(a,b)=>'| '+[a,...Array.from({length:13},(_,i)=>b+' '+(i+1))].join(' | ')+' |';
const table=[col('الطريقة','الأسبوع'),'| '+'--- | '.repeat(14),col('الاختبار','الدرجة'),col('إعادة القراءة','الدرجة')].join('\n');
const run=async()=>{
 const browser=await webkit.connect("ws://[::1]:2800/");
 const context=await browser.newContext(phone?{viewport:{width:390,height:844},hasTouch:true,isMobile:true}:{viewport:{width:1280,height:800},deviceScaleFactor:2});
 try{
  const page=await context.newPage();page.setDefaultTimeout(8000);
  if(phone) {
   await page.addInitScript(()=>{window.__TAURI_INTERNALS__??={convertFileSrc:p=>'/library-file'+p,transformCallback:()=>0,invoke:()=>Promise.reject(new Error('no Tauri here'))}});
   await page.route('**/library.json',async r=>{
    const response=await r.fetch(), data=await response.json();
    for(const [k,v] of Object.entries(data))
     if(k.endsWith('doc.md')&&v?.includes(title))data[k]=v+'\n\n'+table+'\n';
    await r.fulfill({response,json:data});
   });
   await page.goto('http://localhost:2806/');
   await page.getByRole('navigation',{name:'Library'}).getByRole('button',{name:'Sources',exact:true}).tap();
   const rows=page.locator('.phone-sources li button');await rows.first().waitFor();
   const row=rows.filter({hasText:title}).first();
   if(!await row.count()) await page.locator('.phone-which button[aria-pressed=false]').tap();
   await row.tap();
  }else{
   await page.addInitScript(()=>{window.__ORE_BRIDGE=2805});
   await page.addInitScript({path:process.cwd()+'/apps/desktop/scripts/mock/tauri.js'});
   await page.addInitScript(table=>{window.__ORE_EDIT={show:r=>({...r,body:r.body+'\n\n'+table+'\n'})}},table);
   await page.goto('http://localhost:2804/');
   await page.getByRole('button',{name:/^All sources/}).click();
   await page.locator('main .row').filter({hasText:title}).first().locator('.row-main > :first-child').click({position:{x:20,y:8}});
  }
  await page.locator('.reader-scroll[data-whole]').first().waitFor();
  const el=page.locator('article.doc table').filter({hasText:'الأسبوع 13'}).last();
  await el.waitFor();await el.scrollIntoViewIfNeeded();await page.waitForTimeout(400);
  const measure=async()=>el.evaluate(t=>{
   const box=t.getBoundingClientRect(),head=t.tHead.rows[0].cells[0].getBoundingClientRect(),cell=t.tBodies[0].rows[0].cells[0].getBoundingClientRect();
   const visible=r=>Math.max(0,Math.min(r.right,box.right)-Math.max(r.left,box.left));
   return {direction:getComputedStyle(t).direction,across:t.scrollWidth-t.clientWidth,scrollLeft:t.scrollLeft,headShown:visible(head),rowShown:visible(cell),rowWidth:cell.width,rowOverrun:cell.right-box.right};
  });
  const start=await measure();
  if(start.direction!=='rtl'||start.across<120||!start.rowShown)throw new Error('bad fixture '+JSON.stringify(start));
  await el.evaluate(t=>t.scrollLeft=-t.scrollWidth);await page.waitForTimeout(150);
  const scrolled=await measure();
  await page.addStyleTag({content:'.doc table:dir(rtl) tr > :first-child { left:auto; right:0 }'});
  await page.waitForTimeout(140);
  const trial=await measure(); console.log({phone,start,scrolled,trial});
  if(scrolled.scrollLeft>=0) throw new Error('did not scroll');
  if(scrolled.rowShown<start.rowShown-1||scrolled.headShown<start.headShown-1)throw new Error('D305: Arabic table lost its row labels on horizontal scroll');
 }finally{await context.close();await browser.close()}
};
run().catch(e=>{console.error(e);process.exitCode=1});
