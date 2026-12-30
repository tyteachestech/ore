const {run}=require('./lab.cjs');
run(async({fresh,wait,record,phone,settle})=>{
 const {p}=await fresh();await settle(330);
 await p.evaluate(()=>by('.title.home-open',/^Retrieval-augmented/).click());await settle(600);
 await p.evaluate(()=>{$(".reader-scroll").scrollTop=0});await settle(330);
 const hit=await p.evaluate(()=>{
  const t=document.createTreeWalker(all('.doc p')[1],4).nextNode();
  if(!vis(t.parentElement,false))throw Error('offscreen');
  if(mobile)document.dispatchEvent(new Event('touchstart'));
  getSelection().setBaseAndExtent(t,0,t,12);
  const b=getSelection().getRangeAt(0).getBoundingClientRect();
  return [b.right,b.top+5]
 });
 await wait(530);
 if(phone){
  await p.evaluate(()=>document.dispatchEvent(Object.assign(new Event('touchend'),{touches:[]})));
  await p.locator('.touch-highlight button.keep').tap()
 }else await p.evaluate(([x,y])=>all('.doc p')[1].dispatchEvent(new MouseEvent('mouseup',{detail:1,bubbles:true,clientX:x,clientY:y})),hit);
 await settle(470);await p.waitForSelector('.grab-edge.end');
 const points=await p.evaluate(()=>{
  const t=document.createTreeWalker(all('.doc p')[1],4).nextNode();
  const hits=[...t.data.matchAll(/\w+/g)].slice(2).filter(m=>!mobile||m[0].length>=4).slice(0,5).map(m=>{
   const r=document.createRange();r.setStart(t,m.index);r.setEnd(t,m.index+m[0].length);
   const b=r.getBoundingClientRect();return [b.left+b.width*.6,b.top+b.height*.5+6,m[0]]
  });if(hits.length!==5)throw Error(t.data);
  const knob=$('.grab-edge.end');window.fire=(type,x,y)=>knob.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerType:mobile?'touch':'mouse',pointerId:101,button:0,clientX:x,clientY:y}));
  knob.setPointerCapture=()=>{};const b=knob.getBoundingClientRect();fire('pointerdown',b.x+b.width/2,b.y+b.height/2);return hits
 });console.log(points);await wait(110);
 for(const [x,y,word] of points){
  record(await p.evaluate(async([x,y,word])=>{
   const knob=$('.grab-edge.end'),before=knob.style.cssText;
   const r=await measure('edge',()=>fire('pointermove',x,y),()=>knob.style.cssText!==before&&vis(knob,false)&&knob.getAttribute('aria-valuetext').includes(word));
   return {...r,word,result:knob.getAttribute('aria-valuetext')}
  },[x,y,word]));await wait(120)
 }
 await p.keyboard.press('Escape');await wait(170);
 if(!phone){await p.keyboard.press('Escape');await wait(350);await p.keyboard.press('Meta+z');await settle(340)}
})
