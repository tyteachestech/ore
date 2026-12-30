const run=require('./run.cjs'),assert=require('node:assert/strict')
run(async({p,loc,tab,tap,sleep,shot,mode,key})=>{
 await tab('Skills');await tap(loc('.phone-skills section button').filter({hasText:/^Learning/}).first());
 await p.evaluate(()=>{
   window.events=[]
   for(const n of ['focusin','focusout'])document.addEventListener(n,e=>window.events.push([n,e.target.getAttribute("aria-label"),e.target.className]),true)
 })
 await p.evaluate(()=>{const original=HTMLElement.prototype.focus;HTMLElement.prototype.focus=function(...args){if(this.matches(".phone-sheet")&&this.contains(document.activeElement))return;return original.apply(this,args)}});
 await tap('Ask a question')
 await shot('focus-ask1')
 const answer=loc('.q-ask input')
 const state=()=>p.evaluate(()=>({events:window.events,focused:document.activeElement.getAttribute('aria-label'),asks:document.querySelectorAll('.q-ask input').length}))
 const first=await state();console.log("initial",first)
 if(!first.asks)await tap(loc('.sheet-head [aria-label="Ask a question"]'))
 await shot('focus-ask2');const second=await state();console.log("second",second)
 await key(330);await shot('focus-ask-key')
 console.log('body',await answer.boundingBox(), 'vv.height',await p.evaluate(()=>visualViewport.height))
 assert.equal(first.focused,'New question','First tap on + should leave an editable question')
},process.argv[2])
