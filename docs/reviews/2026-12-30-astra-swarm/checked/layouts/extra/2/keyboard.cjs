const assert=require('node:assert/strict')
require('./run.cjs')(async({p,act,l,get,key,wait,ev,shot})=>{
 await act(get('Skills'));await act(get('Learning'),610)
 await act('.sh-try .sh-first',520)
 await act('.desk-none button')
 const editor=p.locator('.forge-add textarea'), when=editor.nth(1)
 const plan='explain the testing effect from memory, ask everyone for one example from their own work, and wait until they have all answered before opening the book to compare our examples'
 const cue='I teach the first lesson on Monday and the class is ready for the practice round after lunch'
 await p.addStyleTag({content:`
 :root.phone{--keyboard:364px!important}
 .phone body::after{content:"";display:block;position:fixed;z-index:99999;background:var(--bg-raised);inset:480px 0 0}
 `})
 const info=()=>ev(()=>{
  const page=document.querySelector('.phone-page.phone-skill')
  return {space:getComputedStyle(page).paddingBottom,maxScroll:page.scrollHeight-page.clientHeight,y:page.scrollTop,controls:[...document.querySelectorAll('.forge-add textarea,.forge-add button')].map(x=>{const b=x.getBoundingClientRect();return [b.top,b.bottom,x.contains(document.elementFromPoint(b.x+12,b.bottom-8))]})}
 })
 await editor.first().fill(plan);await key('Tab',260);await when.fill(cue);await wait(480)
 console.log('Current',await info());await shot('kbd-current')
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
 `})
 await ev(()=>{
  const f=document.querySelector('.forge-add'),q=document.createElement('p')
  q.textContent='What will you do differently next time?';q.style.cssText='font:600 20px/1.35 var(--font);margin:16px 0 22px;text-wrap:balance';f.before(q)
  f.querySelectorAll('textarea').forEach((t,i)=>{const label=document.createElement('label');label.textContent=t.getAttribute('aria-label').replace('…','');t.id='edge'+i;label.htmlFor=t.id;t.before(label);t.placeholder=''})
 })
 await wait(490)
 await when.evaluate(f=>f.scrollIntoView({block:'nearest'}))
 await wait(250)
 console.log('B existing focused-field scroll',await info());await shot('kbd-B')
 await l('.forge-add button').evaluate(b=>b.scrollIntoView({block:'nearest'}))
 await wait(250);console.log('B reveal Add',await info());await shot('kbd-reach')
})
