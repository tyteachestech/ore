// node codex-out/reader/cedar/look.cjs [mac|phone]
// No fixture edits. Seek Lecture 4 to 0:15. Look up "The gap only shows" and leave without Play.
const {webkit}=require('playwright');
const phone=process.argv[2]==='phone';
(async()=>{
 const browser=await webkit.connect('ws://[::1]:2800/');
 const context=await browser.newContext(phone?{viewport:{width:390,height:844},hasTouch:true,isMobile:true}:{viewport:{width:1280,height:800},deviceScaleFactor:2});
 try{
  const page=await context.newPage();page.setDefaultTimeout(5000);
  const act=async el=>phone?el.tap():el.click();
  if(phone){
   await page.addInitScript(()=>{window.__TAURI_INTERNALS__??={convertFileSrc:p=>'/library-file'+p,transformCallback:()=>0,invoke:()=>Promise.reject(new Error('no Tauri here'))}});
   await page.goto('http://localhost:2806/');
   await page.getByRole('navigation',{name:'Library'}).getByRole('button',{name:'Sources',exact:true}).tap();
   const rows=page.locator('.phone-sources li button');await rows.first().waitFor();
   const row=rows.filter({hasText:'Lecture 4'}).first();
   if(!await row.count()) await page.locator('.phone-which button[aria-pressed=false]').tap();
   await row.tap();
  }else{
   await page.addInitScript(()=>{window.__ORE_BRIDGE=2805});
   await page.addInitScript({path:process.cwd()+'/apps/desktop/scripts/mock/tauri.js'});
   await page.goto('http://localhost:2804/');
   await page.getByRole('button',{name:/^All sources/}).click();
   await page.locator('main .row').filter({hasText:'Lecture 4'}).first().locator('.row-main > :first-child').click({position:{x:20,y:8}});
  }
  const player=page.locator('.player.audio'), time=player.locator('.time');
  const saved=async()=>page.evaluate(()=>Object.entries(localStorage).find(([k])=>/^ore\.video\.[0-9A-Z]{26}$/i.test(k))?.[1]);
  const leave=async()=>{
    if(phone)await page.locator('.phone-reader').getByRole('button',{name:'Back',exact:true}).first().tap();
    else await page.keyboard.press('Escape');
    await player.waitFor({state:'detached'});await page.waitForTimeout(500);
  };
  await player.waitFor();
  await act(player.getByRole('button',{name:'Forward 30 seconds'}));await page.waitForTimeout(500);
  await act(player.getByRole('button',{name:'Back 15 seconds'}));await page.waitForTimeout(500);
  await time.filter({hasText:'0:15'}).waitFor();
  await leave();const before=await saved();console.log({before});
  if(before!=='15')throw new Error('Control seek was not saved');
  if(phone)await page.getByRole('button',{name:'Search',exact:true}).first().tap();
  else await page.keyboard.press('Meta+k');
  await page.locator('[cmdk-input],input[placeholder*=Search]').filter({visible:true}).first().fill('the gap only');
  const lecture=page.locator('[cmdk-item]').filter({hasText:'Lecture 4'}).first();await lecture.waitFor();
  const ann=page.locator('[cmdk-item][data-value^="text annotation "]').filter({hasText:/the gap only/i}).first();
  if(!await ann.count())await act(lecture.locator('.palette-more'));
  await act(ann.locator('.palette-hit'));
  await page.locator('.popup').waitFor();
  await time.filter({hasText:'0:30'}).waitFor();await page.waitForTimeout(500);
  await player.getByRole('button',{name:'Play',exact:true}).waitFor();
  const preview=await time.innerText(),during=await saved();
  await page.keyboard.press('Escape');await page.locator('.popup').waitFor({state:'detached'});
  await leave();const after=await saved();
  console.log({phone,before,preview,during,after});
  if(after!==before)throw new Error('Closing a paused search preview replaced the listening position');
 }finally{await context.close();await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
