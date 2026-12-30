// node codex-out/check-layouts/1/fact.cjs p [partial|long] or m [partial]
const run=require('./run.cjs'),assert=require('node:assert/strict')
run(async({p,device,phone,act,wait,shot,get,ev,fs,path,l})=>{
 const name=process.argv[3]||'blank',typed=name==='blank'?'':name==='partial'?'A record of what':'A record of what a system learned last time, the decisions it made, and how to use them on the next task.'
 await act('.home-go',700)
 const field=l('.review-card[data-kind=card] .quiz-answer-line')
 await field.waitFor()
 assert.equal(await l('.review-card .review-answer').count(),0)
 assert(await get('Hint').isVisible())
 if(typed)await field.fill(typed)
 const words=await field.inputValue()
 await shot('fact-'+name+'-attempt')
 await act(get('No idea'),700);await l('.review-passage').waitFor()
 const metrics=()=>ev(()=>{
  const q=s=>document.querySelector('.review '+s),box=s=>q(s)?.getBoundingClientRect(),y=s=>Math.round(box(s)?.top)
  return {question:q('.review-q').innerText,yours:q('.quiz-yours')?.innerText,answer:q('.review-answer').innerText,answerY:y('.review-answer'),gap:Math.round(box('.review-answer').top-box('.review-q').bottom),sourceY:y('.review-passage'),ratingY:y('.review-rate'),scroll:q('.review-body').scrollHeight-q('.review-body').clientHeight,ratings:[...document.querySelectorAll('.review-rate button')].map(x=>x.innerText)}
 })
 const all={before:await metrics()};console.log(all.before)
 await shot('fact-'+name+'-before')
 if(!phone){assert.equal(all.before.yours,words||undefined);return}
 assert.equal(all.before.yours,'No idea')
 // Keep actual nodes attached for the source link, question and rating.
 await ev(()=>{
  const a=document.querySelector('.review-part[data-part=answer]'),y=document.querySelector('.review-part:not([data-part])')
  window.orig={a,y,heading:a.firstElementChild,meta:document.querySelector('.review-meta')}
 })
 for(const layout of ['B','C','A']){
  await ev(({words,layout})=>{
   const {a,y,heading,meta}=window.orig
   y.remove();a.before(y);a.prepend(heading);a.removeAttribute('style');a.removeAttribute('data-direct')
   y.querySelector('.quiz-yours').textContent=words||'No idea'
   if(layout==='B'){
    if(!words)y.remove()
    for(const e of [a,y])e.style.cssText='display:grid;grid-template-columns:70px minmax(0,1fr);gap:8px;align-items:baseline'
   }else{
    y.removeAttribute('style')
    if(layout==='C'){
     if(words)a.after(y)
     else{meta.append(y);y.style.cssText='margin:0 0 0 auto';y.firstElementChild.hidden=true}
    }else if(!words){y.remove();heading.remove();a.dataset.direct='true'}
   }
  },{words,layout})
  await wait(130);const x=all[layout]=await metrics()
  console.log(layout,x.gap,x.answerY,x.sourceY,x.ratingY,x.scroll)
  assert.deepEqual(x.ratings,all.before.ratings);assert.equal(x.answer,all.before.answer)
  if(layout==='A'){assert.equal(x.yours,words||undefined);assert.equal(x.ratingY,all.before.ratingY)}
  await shot('fact-'+name+'-'+layout)
 }
 fs.writeFileSync(path.join(__dirname,device+'-fact-'+name+'.json'),JSON.stringify(all,null,2))
 await act(get('Open in source'),800);await l('.doc').waitFor();console.log('Source opened')
})
