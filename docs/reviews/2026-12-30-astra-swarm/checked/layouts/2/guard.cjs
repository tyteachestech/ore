// node codex-out/check-layouts/2/guard.cjs p [partial|blank] or m [partial|blank]
// Current app, no visual override. Ends red on wrong comparison.
const assert=require('node:assert/strict')
require('./run.cjs')(async({act,p,phone,ev,get,l,wait})=>{
 await act('.home-go',600)
 const field=l('.review-card[data-kind=card] .quiz-answer-line')
 await field.waitFor()
 const text=process.argv[3]==='blank'?'':'A record of what'
 await field.fill(text)
 await ev(()=>{window.called=[];window.__ORE_FAIL=new Proxy({},{get(_,k){window.called.push(k);return undefined}})})
 await act(get('No idea'),760)
 await l('.review-rate .rate-1.suggested').waitFor()
 const shown=await p.locator('.review .quiz-yours').allTextContents()
 const calls=await ev(()=>window.called)
 console.log({phone,text,shown,calls})
 assert(!calls.includes('review'))
 assert.equal(await p.locator('.review-rate button').count(),4)
 assert((await l('.review-answer').innerText()).trim())
 assert.deepEqual(shown,text?[text]:[])
})
