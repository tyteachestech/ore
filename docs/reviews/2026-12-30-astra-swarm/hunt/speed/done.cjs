const {run}=require('./lab.cjs');
run(async({fresh,record,wait,settle,trial})=>{
 const {p}=await fresh();await settle(400);
 for(let i=0;i<5;i++){
  await p.evaluate(()=>$('.home .home-go').click());await settle(440);
  await p.evaluate(()=>$('.review-pick .home-go').click());await p.waitForSelector('.review-q');await settle(260);
  await p.evaluate(()=>by('.review button',/^No idea/).click());await settle(350);
  await p.evaluate(()=>{window.oldId=id();$('.rate-2').click()});await p.waitForFunction(()=>id()&&id()!==oldId);await settle(240);
  await p.evaluate(()=>$('[aria-label="Leave review"]').click());await p.waitForSelector('.review-end .quiz-go');await settle(340);
  const r=await p.evaluate(async()=>{
    const T=window.__TAURI_INTERNALS__,orig=T.invoke;
    let first,reads=0;const ix=commands.length,at=performance.now();
    T.invoke=function(c,o){
     if(c==='ore'&&o.args[0]==='today'){
       reads++;
       if(trial&&first)return first;
       first=orig(c,o);first.finally(()=>first=null);return first
     }
     return orig(c,o)
    };
    const frame=await measure('done',()=>by('.review-end button',/^Done/).click(),()=>!$('.review-end')&&vis('.home .home-go'));
    while(window.__ORE_PENDING&&performance.now()-at<3000)await new Promise(requestAnimationFrame);
    T.invoke=orig;
    return {...frame,requests:reads,tail:commands.slice(ix).map(x=>[x.cmd,Math.round(x.s-at),Math.round(x.e-at)])}
  });record(r,{i});
  await settle(280);await p.keyboard.press('Meta+z');await settle(425);
  if(!await p.evaluate(()=>commands.slice(-15).some(x=>x.cmd.includes(oldId+' --undo'))))throw Error("check undo")
 }
})
