// Submit a final answer while the skill's note is still opening. Add "control" for an ordinary read.
require('./maple-run.cjs')(async (p,tap)=>{
  const assert=require('node:assert/strict')
  const control=process.argv[2]==='control'
  const words='Retrieving the answer makes retrieval easier later.'
  await tap(p.locator('.phone-tabs button').filter({hasText:'Skills'}))
  if(!control) await p.evaluate(()=>{window.__ORE_SLOW={notes:new Promise(resolve=>{window.releaseNote=resolve})}})
  await tap(p.locator('.phone-skills section button').filter({hasText:/^Learning$/}))
  if(control) await p.locator('.phone-skill .sh-ask').waitFor()
  await tap(p.locator('.phone-skill .sh-open').first())
  const sheet=p.locator('.phone-sheet[aria-label="Questions"]')
  await sheet.locator('.desk-write textarea').fill(words)
  await tap(sheet.locator('.desk-acts .pill-btn'))
  try {
    await sheet.locator('.desk-answer .now').filter({hasText:words}).waitFor()
  } finally {
    if(!control) await p.evaluate(()=>{window.__ORE_SLOW={}; window.releaseNote()})
  }
  await sheet.locator('.desk-earned button').filter({hasText:/Add to your note|In your note/}).waitFor()
  const label=await sheet.locator('.desk-earned').innerText()
  if(!control){await tap(sheet.locator(".desk-earned button").filter({hasText:"Add to your note"})); await sheet.locator(".desk-earned button").filter({hasText:"In your note"}).waitFor()}
  await p.screenshot({path:__dirname+"/answer-recover-"+(control?"control":"held")+"-"+(process.env.THEME||"light")+".png"})
  await tap(sheet.locator('.sheet-close'))
  await tap(p.locator('.phone-skill .sh-name[data-to=Note]'))
  const note=await p.locator('.phone-skill-note .ProseMirror').innerText()
  console.log({control,answerSaved:true,label,note:note.slice(0,220)})
  assert.ok(note.includes(words),'That’s my answer must add a line even when note loading lags behind the question')
}).catch(e=>{console.error(e);process.exitCode=1})
