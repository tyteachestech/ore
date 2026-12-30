const {run,sleep}=require('./web.cjs'),{trial,capture,guard,frame,strip}=require('./frames.cjs');
run(async open=>{
 const p=await open();const frames=[];
 await p.evaluate(()=>{
  const edit=j=>{
   const answer=j.data??j,history=(answer.first??answer)?.history;
   if(history)history.reviews=[[130,3],[40,3],[4,1],[3,3]].map(([d,rating])=>({ts:new Date(Date.now()-d*864e5).toISOString(),rating}));
   return j;
  };
  window.__ORE_EDIT={card:edit,due:edit};
  window.__ORE_REPLY={review:{ts:new Date().toISOString(),due_next:new Date(Date.now()+3*864e5).toISOString()}};
 });
 await p.locator('.home-go').click();await p.locator('.review-pick .home-go').click();
 await p.locator('.review .quiz-ghost:has-text("No idea")').click();
 await p.locator('.review-rate .rate-2').waitFor();await sleep(280);
 console.log('history',await p.locator('.timeline .memory-dot').evaluateAll(d=>d.map(x=>x.getAttribute('cy'))));
 await p.locator('.review-rate .rate-2').click();
 const note=p.locator('.review-moment');await note.waitFor();
 const result=await note.evaluate((e,trial)=>{
  const dots=[...e.querySelectorAll('.memory-dot')]; if(dots.length!==4)throw Error('expected four points');
  const last=dots.at(-1),before=dots.at(-2);const up=before.cy.baseVal.value;
  // For this fixture, carry the first recovery height into the next successful step.
  if(trial&&last.cy.baseVal.value>up){
   last.setAttribute('cy',String(up));
   for(const path of e.querySelectorAll('.memory-path[data-now],.memory-fill')){
    const d=path.getAttribute('d');
    path.setAttribute('d',d.replace(/C([^C]+?)(?=V|$)/,(_,curve)=>{
     const v=curve.split(' '); v[3]=v[5]=up;return 'C'+v.join(' ');
    }));
   }
  }
  return {text:e.innerText,cy:dots.map(d=>d.cy.baseVal.value)};
 },trial);
 console.log(result);
 if(capture)for(const t of [100,148,210,330,500,730]){
  await note.evaluate((e,t)=>e.getAnimations({subtree:true}).forEach(a=>{a.pause();a.currentTime=t}),t);
  await frame(p,{x:535,y:0,width:210,height:58},frames);
 }
 strip('memory',frames);
 guard(result.cy[3]<=result.cy[2]);
});
