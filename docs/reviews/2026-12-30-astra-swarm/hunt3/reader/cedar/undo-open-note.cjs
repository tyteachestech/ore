// node codex-out/reader/cedar/undo-open-note.cjs
// Same deletion and Undo as apps/desktop/e2e/journeys/phone-notes.ts:1257,
// with a second line written just before touching the bin.
const {webkit}=require("playwright");
(async()=>{
 const browser=await webkit.connect("ws://[::1]:2800/");
 const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
 try{
  const page=await context.newPage(); page.setDefaultTimeout(6500);
  await page.addInitScript(()=>{window.__TAURI_INTERNALS__??={convertFileSrc:p=>'/library-file'+p,transformCallback:()=>0,invoke:()=>Promise.reject(new Error('no Tauri here'))}});
  await page.goto('http://localhost:2806/');
  await page.getByRole('navigation',{name:'Library'}).getByRole('button',{name:'Sources',exact:true}).tap();
  const rows=page.locator('.phone-sources li button');await rows.first().waitFor();
  const row=rows.filter({hasText:'The Testing Effect: Why Retrieval Beats Rereading'}).first();
  if(!await row.count()) await page.locator('.phone-which button[aria-pressed=false]').tap();
  await row.tap();
  await page.locator('.phone-reader .reader-scroll[data-whole]').first().waitFor();
  const chip=page.locator('.phone-tools .collected-chip');
  const note=page.locator('.popup textarea[data-field=keep]');
  const open=async()=>{
    await chip.tap();
    await page.locator('aside.mynotes button').filter({hasText:/after one week|First line/}).first().tap();
    await note.waitFor();await page.waitForTimeout(450);
  };
  const first='First line انا أختبر نفسي',draft=first+'\nSecond line テストを一週間後にする';
  await open();await note.fill(first);await page.touchscreen.tap(195,120);
  await page.locator('.popup').waitFor({state:'detached'});await page.waitForTimeout(500);
  await open();
  const saved=await note.inputValue();
  if(saved!==first)throw new Error('Control note did not save: '+saved);
  await note.fill(draft);await page.waitForTimeout(500);
  await page.locator('.popup').getByRole('button',{name:'Remove highlight'}).tap();
  const before=await note.inputValue();
  if(before!==draft)throw new Error('Draft was not displayed');
  await page.locator('.popup').getByRole('button',{name:'Remove it and its note'}).tap();
  await page.locator('.popup').waitFor({state:'detached'});await page.waitForTimeout(500);
  await page.keyboard.press('Meta+z');
  const toast=page.locator('.toast').filter({hasText:'Undone'});await toast.waitFor();
  const message=await toast.innerText();await page.waitForTimeout(450);
  await open();const after=await note.inputValue();
  console.log({saved,before,message,after});
  if(after!==before)throw new Error('Undo lost the note edited in the still-open popup');
 }finally{await context.close();await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
