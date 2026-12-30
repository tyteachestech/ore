const assert=require('node:assert/strict')
require('./run.cjs')(async({p,phone,act,key,l,get,ev,wait,shot})=>{
 await act('.home-go',690)
 const field=l('.review-card[data-kind=card] .quiz-answer-line')
 await field.waitFor()
 const attempt='A record of what a system learned last time, the decisions it made, and how to use them on the next task.'
 await ev(()=>{if(document.documentElement.classList.contains('phone'))document.documentElement.style.setProperty('--type',String(28/17))})
 await act(field)
 await field.fill(attempt)
 assert.equal(await p.locator('.review .review-answer').count(),0)
 await act(get('Sure'))
 await ev(()=>{window.called=[];window.__ORE_FAIL=new Proxy({},{get(_,k){window.called.push(k);return undefined}})})
 await act(get('No idea'),1000)
 await l('.review-rate .rate-1.suggested').waitFor()
 const state=await ev(()=>{
  const v=JSON.parse(localStorage.getItem('ore.review-checked')||'[]').at(-1)?.[1]?.v?.shown
  return {actual:document.querySelector('.quiz-yours').innerText,called,conf:v?.conf,answer:v?.answer,kept:v?.skippedFact}
 })
 console.log(state)
 assert.equal(state.answer,'')
 assert.equal(state.conf,1)
 assert(!state.called.includes("review"))
 if(phone) assert.equal(state.actual,'No idea')
 else assert.equal(state.actual,attempt)
 await shot('normal-long');console.log('Before',await ev(()=>['.review-q','.quiz-yours','.review-answer','.review-passage','.review-body'].map(s=>{let r=document.querySelector(s).getBoundingClientRect();return [s,r.top,r.bottom]})))
 if(phone)await ev(text=>{document.querySelector('.quiz-yours').textContent=text},attempt)
 console.log('A',await ev(()=>{
  const q=s=>document.querySelector(s),b=s=>q(s).getBoundingClientRect()
  return {xOverflow:document.documentElement.scrollWidth-innerWidth,attemptExcess:q('.quiz-yours').scrollWidth-q('.quiz-yours').clientWidth,answerBottom:b('.review-answer').bottom,bodyBottom:b('.review-body').bottom,rateTop:b('.review-rate').top,ratings:document.querySelectorAll('.review-rate button').length}
 }))
 if(phone)await shot('normal-long-A')
 const measure=()=>ev(()=>['.review-q','.quiz-yours','.review-answer','.review-passage','.review-body'].map(s=>{let r=document.querySelector(s).getBoundingClientRect();return [s,r.top,r.bottom]}))
 console.log('A after',await measure())
 await ev(()=>document.querySelector('.review-passage').scrollIntoView({block:'nearest'}))
 await wait(290)
 console.log('After scrolling to source',await measure())
 await shot('normal-long-scrolled')
})
