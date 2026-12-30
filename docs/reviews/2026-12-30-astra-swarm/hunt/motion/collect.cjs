const {run,centre,sleep}=require('./web.cjs'),{trial,capture,guard,frame,strip}=require('./frames.cjs');
run(async open=>{
 const p=await open(),frames=[];
 await p.locator('.home-open:has-text("Retrieval")').first().click();
 await p.locator('.doc').first().waitFor();await sleep(850);
 if(await p.locator('.mynotes').count()){await p.locator('.panel-toggle').first().click();await sleep(480)}
 const info=await p.evaluate(()=>{
  const doc=document.querySelector('.doc'),w=document.createTreeWalker(doc,NodeFilter.SHOW_TEXT);
  const exact='Space the tests out, mix topics together';
  for(let node=w.nextNode();node;node=w.nextNode()){
   const idx=node.data.indexOf(exact);if(idx<0)continue;
   node.parentElement.scrollIntoView({block:'center'});
   const range=new Range();range.setStart(node,idx);range.setEnd(node,idx+exact.length);
   const rr=range.getClientRects(),a=rr[0],z=rr[rr.length-1];
   const start=doc.textContent.indexOf(exact);
   const mark={id:'trialmark',ts:new Date().toISOString(),rev:1,item:document.querySelector('[data-item]')?.dataset.item||'motion',intent:'keep',exact,prefix:'',suffix:'',start,end:start+exact.length,status:'open'};
   window.__ORE_REPLY={highlight:mark,annotate:{...mark,intent:'card',rev:2}};
   return [a.left+1,a.top+a.height/2,z.right-1,z.top+z.height/2];
  }
 });
 if(!info)throw Error('missing phrase');
 await sleep(100);
 const [x,y,z,w]=info;
 await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(z,w,{steps:6});await p.mouse.up();
 await p.evaluate(trial=>{
   const original=window.setTimeout;
   window.setTimeout=function(fn,d,...args){
    if(d!==1760)return original(fn,d,...args);
    window.setTimeout=original;
    return original(()=>{
     window.popExpired=true;
     // In-page trial: hold only removal while pressed. A stable button key avoids a timer hook in source.
     const button=document.querySelector('.collected-chip.card.pop');
     if(trial&&button?.matches(':active')){
      window.addEventListener('mouseup',()=>requestAnimationFrame(()=>fn(...args)),{once:true});
      return;
     }
     fn(...args);
    },d);
   };
 },trial);
 await p.locator('.popup .intent.card').first().click();
 const chip=p.locator('.collected-chip.card');
 await p.locator('.collected-chip.card.pop').waitFor();await p.keyboard.press('Escape');await sleep(240);
 const [cx,cy]=await centre(chip);
 const clip={x:cx-125,y:0,width:262,height:130};const snap=()=>frame(p,clip,frames);
 await snap();
 await p.evaluate(trial=>{
  const btn=document.querySelector('.collected-chip.card');window.oldBtn=btn;
  window.pressLog=[];
  for(const event of ['mousedown','mouseup','click'])document.addEventListener(event,e=>{const b=e.target.closest('button');pressLog.push([event,b?.className,b===oldBtn])},true);
 },trial);
 await p.mouse.move(cx,cy);await sleep(530);await snap();
 await p.waitForFunction(()=>oldBtn.querySelector('.plus')?.getAnimations()[0]?.currentTime>=1410);
 await p.mouse.down();await snap();await p.waitForFunction(()=>window.popExpired);await sleep(30);await snap();
 await p.mouse.up();await sleep(115);await snap();await sleep(340);await snap();
 const state=await p.evaluate(()=>({pressLog,old:oldBtn.isConnected,panel:document.querySelector('.mynotes')?.innerText.slice(0,75)}));
 console.log(state);strip('collect',frames);guard(!!state.panel&&state.pressLog.some(e=>e[0]==='click'))
});

