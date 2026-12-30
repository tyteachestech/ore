const assert=require('node:assert/strict')
require('./run.cjs')(async({p,phone,act,key,l,get,ev,wait,shot})=>{
 if(phone)await act(get('Skills'))
 await act(get('Learning'),610)
 const go='.sh-try .sh-first', editor=p.locator('.forge-add textarea'), first=editor.first(), second=editor.nth(1)
 const focus=()=>ev(()=>{const a=document.activeElement;return [a.tagName,a.className,a.getAttribute('aria-label'),a.getClientRects().length]})
 const invoke=async()=>{if(phone)await act(go,500);else{await l(go).focus();await key('Enter',480)}}
 await invoke()
 assert.equal(await editor.count(),0)
 await act('.desk-none button')
 await first.fill('explain the testing effect from memory')
 await key('Tab');await second.fill('I teach the first lesson on Monday')
 console.log('current When', await focus())
 await key('Tab');console.log('current Tab after When',await focus())
 await second.focus();await key('Escape',540);console.log('current Esc',await focus())
 await act(phone?'.phone-back':'.desk-home',520)
 await ev(()=>{
  const obs=new MutationObserver(()=>{const b=document.querySelector('.desk-none button');if(b){obs.disconnect();b.click()}})
  obs.observe(document.body,{subtree:true,childList:true})
 })
 await invoke();await first.waitFor()
 console.log('B initial focus',await focus())
 assert.equal(await first.inputValue(),'explain the testing effect from memory')
 const style=await p.addStyleTag({content:`
 .desk-split:has(.forge-add) {display:block;max-width:660px;margin-inline:auto}
 .desk-split:has(.forge-add) .desk-list {margin:0;padding:0;max-height:none;width:100%;position:static}
 .desk-split:has(.forge-add) .forge-head {padding:0}
 .desk-split:has(.forge-add) .forge-head button, .desk-split:has(.forge-add) .forge-head:not(:has(h2)){display:none}
 .desk-list .forge-add {display:grid;grid-template-columns:minmax(0,1fr);gap:12px;padding:0;margin:0}
 .desk-recall.pill-btn {background:var(--bg-raised);color:var(--muted)}
 .forge-add>button{justify-self:end;background:var(--paper);color:var(--ink);min-height:32px;padding-inline:16px}
 .phone .forge-add>button{min-height:44px}
 .desk-split .forge-add>label{font:500 13px var(--font);color:var(--muted);margin-bottom:-6px}
 `})
 await ev(()=>{
  const f=document.querySelector('.forge-add'),q=document.createElement('p')
  q.textContent='What will you do differently next time?';q.style.cssText='font:600 20px/1.35 var(--font);margin:16px 0 10px;text-wrap:balance';f.prepend(q)
  f.querySelectorAll('textarea').forEach((t,i)=>{const label=document.createElement('label');label.textContent=t.getAttribute('aria-label').replace('…','');t.id='test'+i;label.htmlFor=t.id;t.before(label);t.placeholder=''})
  if(document.documentElement.classList.contains('phone'))document.documentElement.style.setProperty('--type',String(28/17))
  window.__ORE_FAIL={try:'Test save failure'}
 })
 await key('Tab',250);assert(await second.evaluate(el=>el===document.activeElement))
 await key('Tab');console.log('B Tab after When',await focus())
 await second.focus();await key('Enter',900)
 console.log('blocked save, values',await editor.evaluateAll(es=>es.map(x=>x.value)), 'feedback',await ev(()=>document.body.innerText.includes('Test save failure')))
 assert.equal(await second.inputValue(),'I teach the first lesson on Monday')
 await shot('B-fail')
 await second.focus();await key('Escape',540)
 console.log('B Esc with add control restored',await focus(),'prompt',await l('.desk-none').isVisible())
 await style.evaluate(x=>x.remove())
 await act('.desk-none button')
 console.log('Reopen',await editor.evaluateAll(es=>es.map(x=>x.value)))
 assert.equal(await first.inputValue(),'explain the testing effect from memory')
 assert.equal(await second.inputValue(),'I teach the first lesson on Monday')
})
