const assert = require('node:assert/strict')
const mode=process.argv[2] || "light"
require('./run.cjs')(async({p,tap,loc,sleep,shot})=>{
  if(mode==="dark")await p.emulateMedia({reducedMotion:'reduce'})
  await tap('Add a source')
  await loc('.add-link .field').fill('Better examples\n\nDraw an example from yesterday’s discussion, then decide what you will try before your next meeting.')
  await tap(loc('.add-link button[type=submit]'),0)
  const para=loc('.doc p').filter({hasText:'Draw an example'}).first()
  await para.waitFor()
  await p.evaluate(()=>document.documentElement.style.setProperty('--type','1.647'))
  await sleep(470)
  await para.evaluate(el=>{const n=document.createTreeWalker(el,NodeFilter.SHOW_TEXT).nextNode();getSelection().setBaseAndExtent(n,0,n,15)})
  const bar=loc('.touch-highlight')
  await bar.waitFor()
  const check=async name=>{
    const data=await bar.evaluate(el=>{
      const tb=el.getBoundingClientRect(),toast=document.querySelector('.toast')?.getBoundingClientRect()
      const buttons=[...el.querySelectorAll('button')].map(b=>{
        const r=document.createRange();r.selectNodeContents([...b.childNodes].find(n=>n.nodeType===3&&n.textContent.trim()))
        const a=r.getBoundingClientRect(), icon=b.querySelector('svg').getBoundingClientRect(), rect=b.getBoundingClientRect()
        const xs=[a.left+1,(rect.left+rect.right)/2,a.right-1],y=(a.top+a.bottom)/2
        const hit=xs.map(x=>document.elementFromPoint(x,y)?.closest('button,.toast')?.innerText)
        return {label:b.innerText, size:getComputedStyle(b).fontSize, width:rect.width,height:rect.height,icon:icon.width, left:icon.left-rect.left,right:rect.right-a.right, hit,ok:hit.every(v=>v===b.innerText)&&rect.height>=44&&rect.width>=44&&icon.left>=rect.left&&a.right<=rect.right&&icon.width>=17}
      })
      return {gap:tb.top-toast?.bottom,buttons}
    })
    console.log(name,JSON.stringify(data))
    return data.gap>=0&&data.buttons.every(b=>b.ok)
  }
  await shot('joint-before')
  await check('before')
  await p.addStyleTag({content:`
   .phone .phone-app:has(.touch-highlight) .toasts { bottom:calc(env(safe-area-inset-bottom,0px) + max(136px,12px + var(--tools-lift) + var(--audio-bar))) !important }
   .phone .touch-highlight { width:calc(100vw - 16px) }
   .phone .touch-highlight button {font-size:min(calc(13px * var(--type,1)),3.45vw);padding-inline:2px;gap:2px}
   .phone .touch-highlight button svg {flex:none}
  `})
  await shot('joint-after')
  const good=await check('combined')
  await p.evaluate(()=>document.documentElement.style.setProperty('--bold','1'))
  await shot('joint-bold')
  const bold=await check('bold')
  const hit=await bar.locator('.card').evaluate(b=>{
    const r=document.createRange();r.selectNodeContents([...b.childNodes].find(n=>n.nodeType===3&&n.textContent.trim()))
    const a=r.getBoundingClientRect()
    return [Math.floor(a.right-.5),Math.round((a.top+a.bottom)/2)]
  })
  await p.touchscreen.tap(...hit)
  await sleep(350)
  const selected=await loc('.popup [aria-pressed=true]').allInnerTexts()
  console.log({good,bold,hit,selected})
  assert.ok(good&&bold&&selected.some(s=>s.includes('Key point')))
},mode)
