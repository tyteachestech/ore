// Focus and reach in the proposed first-plan layout. Test a longer input in a 480px scroll area, not native keyboard emulation.
const run=require('./run.cjs'),assert=require('node:assert/strict')
run(async({p,phone,device,ev,act,l,get,key,wait,shot,fs,path})=>{
 if(phone)await act(get('Skills'))
 await act(get('Learning'),600)
 const go=l('.sh-try .sh-first')
 await ev(()=>{
   const mo=new MutationObserver(()=>{const b=document.querySelector('.desk-none button');if(b){mo.disconnect();b.click()}})
   mo.observe(document.body,{subtree:true,childList:true})
 })
 if(phone)await go.tap();else{await go.focus();await key('Enter')}
 const f=l('.forge-add textarea'),w=p.locator('.forge-add textarea').nth(1)
 await f.waitFor()
 await wait(440)
 assert(await f.evaluate(x=>document.activeElement===x))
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
 const plan='explain the testing effect from memory, ask everyone for one example from their own work, and wait until they have all answered before opening the book to compare our examples'
 const cue='I teach the first lesson on Monday and the class is ready for the practice round after lunch'
 await f.fill(plan);await key('Tab');assert(await w.evaluate(x=>document.activeElement===x))
 await w.fill(cue);await wait();await shot('try-long')
 const button=l('.forge-add button')
 const metrics=async()=>ev(()=>{const b=document.querySelector('.forge-add button'),box=b.getBoundingClientRect();return [box.top,box.bottom,b.contains(document.elementFromPoint(box.x+12,box.y+16))]})
 const before=await metrics()
 await button.scrollIntoViewIfNeeded()
 await wait();const after=await metrics();console.log({before,after})
 assert(after[2]);await shot('try-long-visible')
 await key('Escape',480)
 console.log('Esc, open forms',await p.locator('.forge-add').count(),'prompt',await l('.desk-none').isVisible())
})
