// Simulate the 336 pt keyboard the same way as apps/desktop/e2e/harness.ts:1205.
// Add --shots to save before and afters in both appearances. The band marks simulated keyboard area.
require('./maple-run.cjs')(async(p,tap)=>{
  const assert=require('node:assert/strict')
  const q="What helps me practise a difficult passage?"
  const answer="I can slow the passage down and practise only the bar where I stumble. Once it feels easy I can join the next bar, gradually raise the tempo, then try the whole piece from memory. I can also play hands separately until the fingering feels familiar, start the next rehearsal on the tricky passage without a warmup, and then put it back into the phrase. If that is still hard I can check whether I am lifting my wrist too late or misreading the note."
  if(process.argv.includes('--largest'))await p.evaluate(()=>document.documentElement.style.setProperty('--type','1.647'))
  await tap(p.locator('.phone-tabs button').filter({hasText:'Skills'}))
  await tap(p.locator('.phone-skills section button').filter({hasText:/^Piano$/}))
  await p.locator('.sh-ask').waitFor()
  await tap(p.locator('.sh-asks button[aria-label="Ask a question"]'))
  const sheet=p.locator('.phone-sheet[aria-label="Questions"]')
  const ask=sheet.getByLabel('New question')
  if(!await ask.count()) await tap(sheet.locator(".sheet-head button.phone-icon"))
  await ask.fill(q)
  await ask.press('Enter')
  await tap(sheet.locator('button.desk-row').filter({hasText:q}))
  const field=sheet.locator('.desk-write textarea')
  await tap(field)
  await p.evaluate(()=>{
    const vv=window.visualViewport, full=innerHeight
    Object.defineProperty(vv,'height',{configurable:true,get:()=>full-336})
    vv.dispatchEvent(new Event('resize'))
  })
  await field.fill(answer)
  await p.waitForTimeout(500)
  const measure=async(stage)=>{
    await sheet.locator('.sheet-body').evaluate(el=>{el.scrollTop=el.scrollHeight})
    await p.waitForTimeout(340)
    const info=await sheet.evaluate(el=>{
      const box=el.querySelector('.sheet-body'),btn=el.querySelector('.desk-acts .pill-btn')
      const {top,bottom}=btn.getBoundingClientRect()
      return {keyTop:visualViewport.height,focused:document.activeElement===el.querySelector('.desk-write textarea'),top,bottom,scrollTop:box.scrollTop,maxScroll:box.scrollHeight-box.clientHeight}
    })
    if(process.argv.includes('--shots')){
      const shade=await p.addStyleTag({content:'body::after{content:"Simulated keyboard area";display:grid;place-items:center;position:fixed;inset:auto 0 0;height:336px;color:#777;background:#ccc;z-index:10000;pointer-events:none}'})
      for(const colorScheme of ['light','dark']){
        await p.emulateMedia({colorScheme})
        await p.waitForTimeout(400)
        await p.screenshot({path:__dirname+'/maple-keyboard-'+colorScheme+'-'+stage+'.png'})
      }
      await shade.evaluate(e=>e.remove())
    }
    console.log(stage,info)
    return info
  }
  const before=await measure('before')
  await p.addStyleTag({content:'.phone-sheet-layer{bottom:var(--keyboard,0px)}'})
  await p.waitForTimeout(350)
  const after=await measure('after')
  assert.ok(before.focused && after.focused,'Keyboard test must keep focus')
  assert.ok(after.bottom<=after.keyTop,'Trial change must put the button in reach')
  assert.ok(before.bottom<=before.keyTop,'That’s my answer stays behind keyboard even at maximum scroll')
}).catch(e=>{console.error(e);process.exitCode=1})
