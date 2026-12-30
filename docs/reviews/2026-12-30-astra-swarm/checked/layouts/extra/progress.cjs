const assert=require('node:assert/strict')
require('./run.cjs')(async({p,act,get,l,ev,shot,wait})=>{
 await act(get('All sources'),650)
 const targets=await ev(()=>{
   const rows=[...document.querySelectorAll('.list .row:not(.lesson)')].slice(0,6)
   return rows.map(r=>[r.id.slice(4),r.querySelector('.title').innerText])
 })
 const pos=[.019,.020,.05,.24,.88,0]
 await ev(({targets,pos})=>targets.forEach(([id],i)=>localStorage.setItem('ore.pos.'+id,String(pos[i]))),{targets,pos})
 // Trigger a React render by entering and leaving the list. No Reader or source write.
 await act(get('Learning'),520)
 await act(get('All sources'),700)
 const measure=()=>ev((targets)=>targets.map(([id])=>{
   const r=document.getElementById('row-'+id),a=r.querySelector('.thumb-at'),b=r.querySelector('.thumb-line')
   const css=getComputedStyle(a)
   return [localStorage.getItem('ore.pos.'+id),b?.style.getPropertyValue('--at')??null, a.offsetWidth,css.borderRadius,css.overflow, b?getComputedStyle(b).display:null,b?getComputedStyle(b,'::after').width:null]
 }),targets)
 const before=await measure()
 console.log('position, rendered share, icon width, radius, clip, line display, fill',before)
 assert.deepEqual(before.map(r=>r[1]),[null,'0.02','0.05','0.24','0.88',null])
 assert(before.every(r=>!r[1] || r[5]==='none'))
 await p.addStyleTag({content:`
 :root:not(.phone) .list .row .thumb-at:has(.thumb.none) .thumb-line{display:block;height:2px;border-radius:2px;background:var(--track);overflow:hidden;bottom:1px}
 :root:not(.phone) .list .row .thumb-at:has(.thumb.none) .thumb-line::before{background:none}
 :root:not(.phone) .list .row .thumb-at:has(.thumb.none) .thumb-line::after{background:var(--muted)}
 `})
 await shot('threshold')
 console.log('A',await measure())
 const crop=()=>ev(id=>{let b=document.getElementById('row-'+id).querySelector('.thumb-line').getBoundingClientRect();return [b.x,b.y,b.width,b.height].map(x=>2*x)},targets[1][0])
 console.log('2% crop at 2x',await crop())
 await p.addStyleTag({content:`
 :root:not(.phone) .list .row .thumb-at:has(.thumb.none){border-radius:0}
 :root:not(.phone) .list .row .thumb-at:has(.thumb.none) .thumb-line::after{min-width:1px}
 `})
 await shot('square')
 console.log('safe start',await measure())
 await ev(id=>{const b=document.getElementById('row-'+id).querySelector('.thumb.none'), img=document.createElement('img');img.className='thumb';img.src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='96' height='54'%3E%3Crect fill='gray' width='96' height='54'/%3E%3C/svg%3E";b.replaceWith(img)},targets[4][0])
 await wait(280)
 console.log('synthetic mixed',await measure())
 await shot('mixed')
})
