// node codex-out/check-layouts/2/sources.cjs m or p
const run=require('./run.cjs'),assert=require('node:assert/strict')
run(async({p,phone,device,fs,path,act,wait,get,ev,key,l,shot})=>{
 const states=[],results={}
 if(phone){
  await ev(()=>window.pinExample=document.querySelector('.jump-pin').cloneNode(true))
  await act(get('Sources'))
  const rows=p.locator('.phone-sources li > button')
  for(let i=0;i<9;i++){
   const row=rows.nth(i)
   await row.dispatchEvent('contextmenu',{bubbles:true,cancelable:true,clientX:32,clientY:140})
   const item=p.getByRole('menuitem',{name:/^(Unpin|Pin to top)$/}).first()
   await item.waitFor();states.push((await item.innerText()).trim())
   if(process.argv.includes('--check'))assert.equal(await row.locator('[aria-label=Pinned]').count(),states.at(-1)==='Unpin'?1:0,'Pinned row '+i+' must be marked')
   await key('Escape',220)
  }
  console.log(states)
  await ev(states=>{
    window.testRows=[...document.querySelectorAll('.phone-sources li > button')].slice(0,states.length)
    window.points=testRows.flatMap((r,i)=>states[i]==='Unpin'?[{r,m:pinExample.cloneNode(true)}]:[])
    for(const {m} of points){m.removeAttribute('class');m.setAttribute('role','img');m.style.cssText='width:14px;height:14px;flex:none;vertical-align:-2px;color:var(--muted)'}
  },states)
 }else{
  await act(get('All sources'))
  const titles=await ev(()=>[...document.querySelectorAll('.list .row .title')].slice(0,10).map(x=>x.innerText))
  const chosen=['incubation','constraints and creativity','notification hygiene'].map(k=>titles.find(t=>t.includes(k)))
  for(const [i,t] of chosen.entries()){
   assert(t);await act(get(t),850)
   await ev(f=>{const r=document.querySelector('.reader-scroll');r.scrollTop=(r.scrollHeight-r.clientHeight)*f},[.65,.24,.88][i]);await wait(900);await key('Escape',750)
  }
  const saved=await ev(()=>{
   window.testRows=[...document.querySelectorAll('.list .row')].slice(0,10)
   window.points=testRows.flatMap(r=>[...r.querySelectorAll('.thumb-at:has(.thumb.none) .thumb-line')].map(m=>({r,m})))
   return points.map(({r,m})=>[r.innerText.slice(0,46),m.style.getPropertyValue('--at'),getComputedStyle(m).display])
  })
  console.log(saved);states.push(...saved)
  assert(saved.length>=2)
  if(process.argv.includes('--check'))assert(saved.every(x=>x[2]!=='none'),'Saved reading progress must be visible')
 }
 if(process.argv.includes("--check"))return
 const dims=async()=>ev(()=>({height:testRows.map(x=>x.offsetHeight),mark:points.map(({m})=>{let {x,y,width:w,height:h}=m.getBoundingClientRect();return [x,y,w,h].map(Math.round)}),clipped:testRows.map(r=>{const t=r.querySelector('.title,.phone-lined>span');return t.scrollWidth>t.clientWidth||t.scrollHeight>t.clientHeight+1})}))
 results.before=await dims();await shot('sources-before')
 if(!phone)await p.addStyleTag({content:`
 .list .row .thumb-line {display:block!important;height:2px;border-radius:2px;background:var(--track);overflow:hidden;bottom:1px}
 .list .row .thumb-line::before{background:none}
 .list .row .thumb-line::after{background:var(--muted)}
 `})
 for(const mode of ['A','B','C']){
  await ev(([phone,mode])=>{
   for(const {r,m} of points){
    const thumb=r.querySelector('.thumb-at'),meta=r.querySelector('.row-meta,.phone-lined small')
    for(const k of ['position','bottom','right','margin','marginRight','marginLeft'])m.style[k]=''
    if(mode==='A'){
      if(phone){r.querySelector('.phone-row-skills').before(m)}
      else {thumb.append(m);m.style.width=''}
    }
    if(mode==='B'){
      if(phone){meta.prepend(m);m.style.marginRight='5px'}
      else {meta.append(m);Object.assign(m.style,{position:'relative',width:'60px',marginLeft:'8px',bottom:'0'})}
    }
    if(mode==='C'){
      if(phone){thumb.append(m);Object.assign(m.style,{position:'absolute',right:'0',bottom:'0'})}
      else {r.querySelector('.row-main').after(m);Object.assign(m.style,{position:'relative',width:'60px',marginRight:'8px',bottom:'0'})}
    }
   }
  },[phone,mode])
  await wait(200);results[mode]=await dims();await shot('sources-'+mode)
 }
 console.log(results)
 fs.writeFileSync(path.join(__dirname,device+'-sources.json'),JSON.stringify({states,results},null,2))
})
