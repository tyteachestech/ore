const {run,centre,sleep}=require('./web.cjs'),{trial,capture,guard,frame,strip}=require('./frames.cjs');
run(async open=>{
 const p=await open(),frames=[];
 await p.locator('.home-open:has-text("Retrieval")').first().click();
 await p.locator('.doc').first().waitFor();await sleep(850);
 if(await p.locator('.mynotes').count()){await p.locator('.panel-toggle').first().click();await sleep(480)}
 if(process.argv.includes("still"))await p.emulateMedia({reducedMotion:"reduce"});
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
 await p.evaluate(()=>{
   const o=new MutationObserver(()=>{if(document.querySelector('.collected-chip.pop')){
    window.born=performance.now();o.disconnect()
   }});
   o.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class']})
 });
 await p.locator('.popup .intent.card').first().click();
 await p.locator('.collected-chip.card.pop').waitFor();await p.keyboard.press('Escape');await sleep(240);
 const compact=process.argv.includes('compact');
 if(compact){
   // Force a narrow Reader inside the 1280px window. The existing fit algorithm chooses its single count.
   const width=await p.evaluate(()=>{
     const tools=document.querySelector('.reader-tools'), box=tools.getBoundingClientRect();
     const pane=tools.offsetParent.getBoundingClientRect();
     return Math.floor(box.width+pane.right-box.right+8)-6;
   });
   await p.addStyleTag({content:'.reader-pane{flex:0 0 '+width+'px !important}'});
   console.log({width});
   await p.locator('.collected-chip.all.pop').waitFor();await sleep(120)
 }
 const chip=p.locator(compact?'.collected-chip.all':'.collected-chip.card');
 const [cx,cy]=await centre(chip);
 const clip={x:cx-125,y:0,width:262,height:130};const snap=()=>frame(p,clip,frames);
 await snap();
 await p.evaluate(trial=>{
  window.oldBtn=document.querySelector('.collected-chip.pop');
  window.pressLog=[];
  for(const event of ['mousedown','mouseup','click'])document.addEventListener(event,e=>{const b=e.target.closest('button');pressLog.push([event,Math.round(performance.now()-window.born),e.clientX,e.clientY,b?.className,b===oldBtn])},true);
 },trial);
 await p.mouse.move(cx,cy);await sleep(530);await snap();
 await p.waitForFunction(ms=>performance.now()-window.born>=ms, Number(process.argv[4]));
 await p.mouse.down();await snap();await sleep(100);await snap();
 await p.mouse.up();await sleep(115);await snap();await sleep(340);await snap();
 const state=await p.evaluate(()=>({pressLog,old:oldBtn.isConnected,panel:document.querySelector('.mynotes')?.innerText.slice(0,75)}));
 console.log(state);strip('quick-collect',frames);guard(!!state.panel&&state.pressLog.some(e=>e[0]==='click'))
});

