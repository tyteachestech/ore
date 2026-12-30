const assert=require('node:assert/strict'), theme=process.argv[2]
require('./run.cjs')(async({p,loc,tap,size,sleep,shot})=>{
  if(theme==='dark')await p.emulateMedia({reducedMotion:'reduce'})
  await tap('Add a source')
  await loc('.add-link .field').fill('Better examples\n\n'+'Draw an example from yesterday’s discussion, then decide what you will try before your next meeting. '.repeat(14))
  await tap(loc('.add-link button[type=submit]'),0)
  const para=loc('.doc p').filter({hasText:'Draw an example'}).first()
  await para.waitFor()
  await size(1.647)
  await sleep(280)
  const word=await para.evaluate(el=>{
    const walk=document.createTreeWalker(el,NodeFilter.SHOW_TEXT)
    const matches=[]
    for(let n; n=walk.nextNode();)for(const w of n.data.matchAll(/[a-z]{5,}/ig)){
      const r=new Range();r.setStart(n,w.index);r.setEnd(n,w.index+w[0].length)
      const box=r.getBoundingClientRect(),score=Math.abs(box.y+box.height/2-675)+Math.abs(box.x+box.width/2-195)*.2
      matches.push({n,start:w.index,end:w.index+w[0].length,score,word:w[0]})
    }
    const v=matches.sort((a,b)=>a.score-b.score)[0]
    getSelection().setBaseAndExtent(v.n,v.start,v.n,v.end)
    return v.word
  })
  await loc('.touch-highlight').waitFor()
  const measure=async stage=>{
    await shot('clearance-'+stage)
    const data=await p.evaluate(()=>{
      const r=window.getSelection().getRangeAt(0).getBoundingClientRect(), x=r.x+r.width/2,y=r.y+r.height/2
      const bar=document.querySelector('.touch-highlight'), toast=document.querySelector('.toast')
      const b=bar.getBoundingClientRect(),t=toast.getBoundingClientRect()
      return {x,y,bar:b.top,toast:[t.top,t.bottom],wordBlocked:!!document.elementFromPoint(x,y)?.closest('.toast'),keyBlocked:!!document.elementFromPoint(149,744)?.closest('.toast')}
    })
    console.log(stage,word,data)
    return data
  }
  const before=await measure('before')
  await p.addStyleTag({content:`
    .phone .phone-app:has(.touch-highlight) .toasts {bottom:calc(env(safe-area-inset-bottom,0px) + max(136px,12px + var(--tools-lift) + var(--audio-bar))) !important}
    .phone .touch-highlight {width:calc(100vw - 16px)}
    .phone .touch-highlight button {font-size:min(calc(13px * var(--type,1)),3.45vw);padding-inline:2px;gap:2px}
    .phone .touch-highlight button svg {flex:none}
  `})
  const trial=await measure('trial')
  // Probe the clearance calculation in Reader.tsx, substituting the toast top for the bar top.
  const by=await para.evaluate(el=>{
    const r=getSelection().getRangeAt(0).getBoundingClientRect()
    const scroller=el.closest('.reader-scroll')
    const limit=Math.min(document.querySelector('.touch-highlight').getBoundingClientRect().top,document.querySelector('.toast').getBoundingClientRect().top)
    const distance=Math.min(r.bottom+24-limit,scroller.scrollHeight-scroller.clientHeight-scroller.scrollTop,r.top-scroller.getBoundingClientRect().top-24)
    if(distance>0) scroller.scrollBy({top:distance,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
    return distance
  })
  console.log('extra clearance',by)
  await sleep(260)
  const other=await measure('clear')
  assert.ok(before.keyBlocked&&!before.wordBlocked&&!trial.keyBlocked&&trial.wordBlocked)
  assert.ok(!other.wordBlocked&&!other.keyBlocked)
  await p.touchscreen.tap(149,744)
  await sleep(330)
  const selected=await loc('.popup [aria-pressed=true]').allInnerTexts()
  console.log({selected})
  assert.ok(selected.some(s=>s.includes('Key point')))
},theme)
