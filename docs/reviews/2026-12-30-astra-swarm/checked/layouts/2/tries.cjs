// node codex-out/check-layouts/2/tries.cjs m (or p). DOM layout trials only, no Add.
const run=require('./run.cjs'), assert=require('node:assert/strict')
run(async({p,phone,device,fs,path,ev,act,get,l,shot,key,wait})=>{
 if(phone)await act(get('Skills'))
 await act(get('Learning'),600)
 const go='.sh-try .sh-first',form='.forge-add',first=l(form+' textarea'),second=p.locator(form+' textarea').nth(1),out=[]
 await l(go).waitFor()
 const plan='explain the testing effect from memory',cue='I teach the first lesson on Monday'
 const inspect=async (mode)=>{
  await wait(250)
  const info=await ev(()=>{
   const f=document.querySelector('.forge-add'),r=x=>{let {x:a,y:b,width:w,height:h}=x.getBoundingClientRect();return [a,b,w,h].map(Math.round)}
   return {boxes:[...f.children].map(r),lines:[...f.querySelectorAll('textarea')].map(x=>{const c=getComputedStyle(x);return Math.round((x.scrollHeight-parseFloat(c.paddingTop)-parseFloat(c.paddingBottom))/parseFloat(c.lineHeight))}),focus:document.activeElement.getAttribute('aria-label'),xOverflow:document.documentElement.scrollWidth-innerWidth,visible:f.getBoundingClientRect().bottom<innerHeight}
  })
  out.push({mode,...info});console.log(mode,JSON.stringify(info));await shot('try-'+mode)
 }
 // Save the existing overview for an inline mock. Check actual empty route and focus first.
 await ev(()=>{const b=document.querySelector('.sh-try .sh-first');window.before=b.closest('.sh-try').parentElement.parentElement.cloneNode(true)})
 await act(go,530)
 if(process.argv.includes("--check")){assert.equal(await first.count(),1,"Plan something to try should open the first field");assert(await first.evaluate(x=>x===document.activeElement));return}
 assert.equal(await l(form).count(),0)
 const prompt=await l('.desk-none p').innerText()
 await shot('try-before')
 await act('.desk-none button')
 assert(await first.evaluate(x=>document.activeElement===x))
 await first.fill(plan);await second.fill(cue);await inspect('current')
 await key('Escape'); assert.equal(await l(form).count(),0)
 await act(phone?'.phone-back':'.desk-home',500)
 // Forward the explicit action into the built-in AddTry. This models a single React state change.
 await ev(()=>{
  const obs=new MutationObserver(()=>{const b=document.querySelector('.desk-none button');if(b){obs.disconnect(); b.click()}})
  obs.observe(document.body,{subtree:true,childList:true})
 })
 await act(go,620);await first.waitFor()
 assert(await first.evaluate(x=>document.activeElement===x))
 assert.equal(await first.inputValue(),plan);assert.equal(await second.inputValue(),cue)
 await p.addStyleTag({content:`
 .desk-split:has(.forge-add) .forge-head button {display:none}
 .desk-pane:has(.forge-add) .desk-list .forge-head:empty{display:none}
 .desk-split .forge-add, .sh-try .forge-add {display:grid;grid-template-columns:minmax(0,1fr);gap:12px}
 .forge-add > button {justify-self:end}
 .forge-add textarea {width:100%}
 .desk-recall.pill-btn {background:var(--bg-raised);color:var(--muted)}
 .desk-split .forge-add>label{font:500 13px var(--font);color:var(--muted);margin-bottom:-6px}
 .desk-split .forge-add>button {background:var(--paper);color:var(--ink);padding:0 16px;min-height:32px}
 .phone .desk-split .forge-add>button {min-height:44px}
 `})
 await inspect('A')
 // B: keep the question where typing starts. Preserve the two field names when filled.
 await ev(prompt=>{
   const split=document.querySelector('.desk-split'),nav=split.querySelector('.desk-list'),f=nav.querySelector('.forge-add')
   split.style.cssText='display:block;max-width:660px;margin-inline:auto;'
   nav.style.cssText='width:100%;margin:0;max-height:none;padding:0;position:static'
   const q=document.createElement('p');q.textContent=prompt;q.style.cssText='font:600 20px/1.35 var(--font);color:var(--text);margin:16px 0 22px;text-wrap:balance'
   f.before(q);f.style.cssText='padding:0;margin:0'
   const head=nav.querySelector('.forge-head')
   if(head.querySelector('h2'))head.style.padding='0';else head.style.display='none'
   f.querySelectorAll('textarea').forEach((x,i)=>{let lab=document.createElement('label');lab.textContent=x.getAttribute('aria-label').replace('…','');x.placeholder='';x.id='trial'+i;lab.htmlFor=x.id;x.before(lab)})
   f.querySelector('textarea').focus({preventScroll:true})
 },prompt)
 await inspect('B')
 await key('Tab');assert(await second.evaluate(x=>document.activeElement===x))
 await key("Tab",80);console.log("after cue",await ev(()=>document.activeElement.outerHTML.slice(0,95)))
 await first.fill('');await second.fill('');await first.focus();await shot('try-B-empty')
 await first.fill(plan);await second.fill(cue)
 // C is a visual mock. Keep the real form, transplant a snapshot of surrounding overview.
 await ev(()=>{
  const s=document.querySelector('.desk-split'),f=s.querySelector('.forge-add')
  f.querySelectorAll('label').forEach(x=>x.remove());f.querySelectorAll('textarea').forEach(x=>x.placeholder=x.getAttribute('aria-label'))
  const shell=s.parentElement;const ov=window.before
  s.style.display='none';shell.prepend(ov);ov.querySelector('.sh-try .sh-first').replaceWith(f)
  document.querySelectorAll('.desk-home,.desk-recall.pill-btn').forEach(b=>b.style.display='none')
  f.querySelector('textarea').focus({preventScroll:true})
 })
 await inspect('C')
 fs.writeFileSync(path.join(__dirname,device+'-tries.json'),JSON.stringify(out,null,2))
})
