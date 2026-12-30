const {run,phone,mode,wait,scheme,assert}=require('./kit.cjs');
run(async p=>{
 await scheme(p,mode||'light');
 if(phone)await p.getByRole('button',{name:'Find in source',exact:true}).tap();else await p.keyboard.press('Meta+f');
 const input=p.locator('.find-bar input');
 const take=async q=>{
   await input.fill(q);
   await p.waitForFunction(q=>[...(CSS.highlights.get('find-on')||[])][0]?.toString()===q,q);await wait(p,240);
   return p.evaluate(()=>{
     const r=[...CSS.highlights.get('find-on')][0],el=r.startContainer.parentElement;
     const clip=el.closest('.katex-mathml'),visible=document.querySelector('.katex-html');
     return {status:document.querySelector('.find-count').textContent,word:r.toString(),visibleMath:visible.innerText,visibleWidth:visible.getBoundingClientRect().width,clip:clip&&getComputedStyle(clip).clipPath,clipWidth:clip?.offsetWidth,visibleMatch:r.intersectsNode(visible),hidden:!!clip};
   });
 };
 const text=await take('Recall'),formula=await take('730491');
 console.log({phone,mode,text,formula});
 assert.ok(!text.hidden);
 assert.ok(formula.visibleMatch&&!formula.hidden,'Find painted only the clipped accessibility copy');
},{body:'Recall the number $$730491$$.\n\nNext line.'});
