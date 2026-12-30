const assert=require('node:assert/strict')
require('./run.cjs')(async({p,l,ev,key,act,get,wait,shot})=>{
 await act(get('Skills'));await act(get('Learning'),620)
 await act('.sh-try .sh-first',550)
 const prompt=await l('.desk-none p').innerText()
 await act('.desk-none button')
 const a=p.locator('.forge-add textarea'),first=a.first(),cue=a.nth(1),b=l('.forge-add button')
 await p.addStyleTag({content:'.phone .skill-page.sub{max-height:428px;overflow-y:auto}'})
 async function test(mode){
  const plan='explain the testing effect from memory',when='I teach the first lesson on Monday'
  const longPlan=plan+', ask everyone for one example from their own work, and wait until they have all answered before opening the book to compare our examples'
  const longWhen=when+' and the class is ready for the practice round after lunch'
  const metrics=()=>ev(()=>{
    const area=document.querySelector('.skill-page.sub')
    return {height:area.getBoundingClientRect().bottom,scrollTop:area.scrollTop, horizontal:area.scrollWidth-area.clientWidth, controls:[...document.querySelectorAll('.forge-add textarea,.forge-add button')].map(e=>{
      const b=e.getBoundingClientRect()
      return [Math.round(b.width),Math.round(b.top),Math.round(b.bottom),e.contains(document.elementFromPoint(b.x+12,b.y+12)),e.contains(document.elementFromPoint(b.x+12,b.bottom-10))]
    })}
  })
  for(const [size,huge] of [[1,false],[1,true],[28/17,false]]){
    await ev(s=>{document.documentElement.style.setProperty('--type',String(s));document.querySelector('.skill-page.sub').scrollTop=0},size)
    await first.fill(huge?longPlan:plan);await key('Tab',210);await cue.fill(huge?longWhen:when);await wait(470)
    const name='plan-'+mode+(huge?'-long':size>1?'-large':'-short')
    console.log(name,JSON.stringify(await metrics()))
    await shot(name)
    await b.scrollIntoViewIfNeeded()
    console.log(name,'after scrolling',JSON.stringify(await metrics()))
  }
 }
 await test('current')
 await ev(()=>document.documentElement.style.setProperty('--type','1'))
 await p.addStyleTag({content:`
 .desk-split {display:block;max-width:660px;margin-inline:auto}
 .desk-split .desk-list {margin:0;padding:0;max-height:none;width:100%;position:static}
 .desk-split .forge-head {padding:0}
 .desk-split .forge-head button, .desk-split .forge-head:not(:has(h2)){display:none}
 .desk-list .forge-add {display:grid;grid-template-columns:minmax(0,1fr);gap:12px;padding:0;margin:0}
 .desk-recall.pill-btn {background:var(--bg-raised);color:var(--muted)}
 .forge-add>button{justify-self:end;background:var(--paper);color:var(--ink);min-height:32px;padding-inline:16px}
 .phone .forge-add>button{min-height:44px}
 .desk-split .forge-add>label{font:500 13px var(--font);color:var(--muted);margin-bottom:-6px}
 .phone .skill-page.sub {max-height:428px;overflow-y:auto}
 `})
 await ev(()=>{
  const f=document.querySelector('.forge-add'),q=document.createElement('p')
  q.textContent='What will you do differently next time?';q.style.cssText='font:600 20px/1.35 var(--font);margin:16px 0 22px;text-wrap:balance';f.before(q)
  f.querySelectorAll('textarea').forEach((t,i)=>{const label=document.createElement('label');label.textContent=t.getAttribute('aria-label').replace('…','');t.id='edge'+i;label.htmlFor=t.id;t.before(label);t.placeholder=''})
 })
 await test('B')
})
