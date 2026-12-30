const assert=require('node:assert/strict')
const large=process.argv[3]==="large", trial=process.argv[4]==="trial";
require('./run.cjs')(async({p,loc,tap,size,sleep,shot})=>{
 await tap('Add a source')
 await loc('.add-link .field').fill('Better examples\n\nDraw an example from yesterday’s discussion, then decide what you will try before your next meeting.')
 await tap(loc('.add-link button[type=submit]'),0)
 const para=loc('.doc p').filter({hasText:'Draw an example'}).first()
 await para.waitFor();await sleep(540)
 if(large){await size(1.647);await loc('.toast').filter({hasText:'Added'}).first().waitFor({state:'hidden',timeout:6000});await sleep(400)}
 if(trial)await p.addStyleTag({content:large?'.phone .touch-highlight { width:calc(100vw - 16px) } .phone .touch-highlight button { font-size:min(calc(13px * var(--type,1)),3.45vw); padding-inline:2px; gap:2px } .phone .touch-highlight button svg { flex:none }':'.phone .phone-app:has(.touch-highlight) .toasts { bottom: calc(env(safe-area-inset-bottom,0px) + 136px) !important; }'})
 await para.evaluate(el=>{const t=document.createTreeWalker(el,NodeFilter.SHOW_TEXT).nextNode();getSelection().setBaseAndExtent(t,0,t,15)})
 const label=loc('.touch-highlight button.card')
 await label.waitFor()
 const name='mark-'+(large?'large':'toast')+(trial?'-trial':'')
 await shot(name)
 const hit=await label.evaluate((el,large)=>{
   const r=document.createRange(); r.selectNodeContents([...el.childNodes].find(n=>n.nodeType===Node.TEXT_NODE&&n.textContent.trim()))
   const bounds=r.getBoundingClientRect(),b=el.getBoundingClientRect()
   const x=large?Math.floor(bounds.right-0.5):Math.round(b.x+b.width/2), y=Math.round(bounds.y+bounds.height/2)
   const target=document.elementFromPoint(x,y)
   return {x,y,wordEnd:bounds.right,buttonEnd:b.right,iconWidth:el.querySelector('svg').getBoundingClientRect().width,hit:target?.closest('button,.toast')?.innerText||target.className,at:!!el.contains(target)}
 },large)
 console.log(hit)
 await p.touchscreen.tap(hit.x,hit.y);await sleep(400);
 const result=await p.evaluate(()=>({field:document.querySelector(".popup .field")?.getAttribute('placeholder'),popup:document.querySelector(".popup")?.innerText,selected:[...document.querySelectorAll('.popup [aria-pressed=true]')].map(e=>e.innerText)}))
 console.log(result);await shot(name+'-tap')
 assert.ok(hit.at,"Key point should receive a tap on its label")
},process.argv[2])
