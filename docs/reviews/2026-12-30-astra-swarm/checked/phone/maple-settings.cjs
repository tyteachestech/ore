// Choose a second setting before the first one loads. Only the last choice should jump.
require('./maple-run.cjs')(async (p,tap)=>{
  const assert=require('node:assert/strict')
  await p.evaluate(()=>{
    document.documentElement.style.setProperty('--type','1.647')
    window.__ORE_SLOW={settings:new Promise(resolve=>{window.done=resolve})}
  })
  await tap(p.getByRole('button',{name:'Settings',exact:true}))
  const page=p.locator('.phone-settings')
  async function choose(q,label){
    await page.getByRole('searchbox').fill(q)
    await tap(page.locator('.phone-settings-result').filter({hasText:label}).first())
  }
  await choose('minutes','Minutes a day')
  await choose('shake','Take a change back')
  const position=()=>page.evaluate(el=>({
    target:el.querySelector('[data-setting="take-a-change-back"]').getBoundingClientRect().top,
    top:el.scrollTop,
    highlighted:[...el.querySelectorAll('.settings-found')].map(e=>e.dataset.setting)
  }))
  const before=await position()
  assert.ok(before.highlighted.includes('take-a-change-back'))
  await p.evaluate(()=>{window.__ORE_SLOW={};window.done()})
  await page.locator('[data-setting="minutes-a-day"]').waitFor()
  await p.waitForTimeout(160)
  const after=await position()
  await p.screenshot({path:__dirname+"/settings-jump-"+(process.env.THEME||"light")+".png"})
  console.log({before,after})
  assert.ok(!after.highlighted.includes('minutes-a-day'),'An earlier Settings search overrode a newer selection')
}).catch(e=>{console.error(e);process.exitCode=1})
