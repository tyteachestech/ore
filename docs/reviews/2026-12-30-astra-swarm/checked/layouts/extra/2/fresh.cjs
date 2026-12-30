const assert=require('node:assert/strict')
require('./run.cjs')(async({p,act,get,ev,wait,key,l})=>{
 await ev(()=>{
  window.__ORE_EDIT={ls:a=>a?.places?{...a,places:[]}:a}
  window.__ORE_REPLY={place:null}
  for(const k of Object.keys(localStorage))if(/^ore\.(pos|scroll|place|moved|stopped|talk|read)\./.test(k))localStorage.removeItem(k)
 })
 await act(get('All sources'),760)
 const choose=await ev(()=>['incubation','constraints and creativity','notification hygiene'].map(t=>[...document.querySelectorAll('.list .row')].slice(0,10).find(r=>r.querySelector('.title').innerText.includes(t)).id))
 const current=async()=>ev(keys=>keys.map(id=>{const el=document.getElementById(id),b=el.querySelector('.thumb-line');return [localStorage.getItem('ore.pos.'+id.slice(4)),b?getComputedStyle(b).display:null]}),choose)
 const start=await current()
 console.log('Before',start)
 assert(start.every(([pos,bar])=>!pos&&!bar))
 for(let i=0;i<3;i++){
  await act('#'+choose[i]+' .title',920)
  await l('.reader-scroll').waitFor()
  await ev(f=>{const r=document.querySelector('.reader-scroll');r.scrollTop=f*(r.scrollHeight-r.clientHeight)},[.65,.24,.88][i])
  await wait(900);await key('Escape',770)
 }
 const after=await current()
 console.log('After',after)
 assert(after.every(([pos])=>Number(pos)>.02))
 assert(after.every(([,d])=>d!=='none'),'Every saved position needs a visible progress mark')
})
