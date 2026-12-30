// Hold or fail skills independently of titles and text in Search. Use "slow" to hold, default to fail.
require('./maple-run.cjs')(async(p,tap)=>{
  const assert=require('node:assert/strict')
  const slow=process.argv[2]==='slow'
  const query='Self-Regulation & Motivation'
  const open=async()=>{
    await tap(p.locator('.phone-tabs [aria-label="Search"]'))
    await p.locator('[cmdk-input]').fill(query)
    await p.waitForTimeout(750)
  }
  const inspect=()=>p.getByRole('dialog',{name:'Search'}).evaluate(el=>({
    first:el.querySelector('[cmdk-item]')?.dataset.value, text:el.innerText.slice(0,160),
    error:el.querySelector('[role=alert]')?.textContent, retry:el.innerText.includes("Try again")
  }))
  await p.locator('.phone-tabs').waitFor()
  await tap(p.locator('.phone-tabs button').filter({hasText:'Skills'}))
  await p.locator('.phone-skills section button').filter({hasText:query}).waitFor()
  await open()
  const control=await inspect()
  console.log({control})
  assert.equal(control.first,'Go to skill: '+query)
  await p.addInitScript(slow=>{
    if(slow)window.__ORE_SLOW={skills:new Promise(resolve=>{window.releaseSkills=resolve})}
    else window.__ORE_FAIL={skills:'Cannot read skill list.'}
  },slow)
  await p.reload()
  if(!slow) await p.locator('.phone-root .phone-error').filter({hasText:'Cannot read skill list.'}).first().waitFor()
  await open()
  const affected=await inspect()
  await p.screenshot({path:__dirname+"/search-"+(slow?"waiting":"failed")+"-"+(process.env.THEME||"light")+".png"})
  console.log({affected})
  if(slow){
    await p.evaluate(()=>{window.__ORE_SLOW={};window.releaseSkills()})
    await p.waitForTimeout(650)
    console.log({released:await inspect()})
    assert.ok(/Loading|Opening|Checking/.test(affected.text)||affected.first===control.first,'Incomplete skills search has no loading state')
  } else assert.ok(affected.retry || affected.first===control.first,'Skill search silently dropped the exact match and its retry')
}).catch(e=>{console.error(e);process.exitCode=1})
