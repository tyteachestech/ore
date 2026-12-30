const {run,wait,scheme,phone,mode,titleAR,assert}=require('./kit.cjs');
run(async p=>{
 const para=p.locator('.doc p').filter({hasText:'ممارسة الاسترجاع'}).first();
 await para.evaluate(el=>el.scrollIntoView({block:'center'}));await wait(p);
 const hit=await para.evaluate(el=>{
   const node=el.firstChild;
   const r=new Range(); r.setStart(node,3);r.setEnd(node,5);
   const a=r.getBoundingClientRect();return {x:a.left+a.width/2,y:a.top+a.height/2}
 });
 if(phone)await p.touchscreen.tap(hit.x,hit.y);else await p.mouse.click(hit.x,hit.y);
 await p.locator('.grab-edge.start').waitFor();await wait(p);
 const result=await para.evaluate(el=>{
   const start=document.querySelector('.grab-edge.start'),end=document.querySelector('.grab-edge.end');
   const passage=start.getAttribute('aria-valuetext'),node=el.firstChild;
   const letter=i=>{const r=new Range();r.setStart(node,i);r.setEnd(node,i+1);return r.getBoundingClientRect()};
   const mid=e=>{const a=e.getBoundingClientRect();return [a.left+a.width/2,a.top+a.height/2]};
   const a=letter(0),z=letter(passage.length-1);
   return {passage,start:mid(start),end:mid(end),expectedStart:[a.right,a.top+a.height/2],expectedEnd:[z.left,z.top+z.height/2],note:document.querySelector('.popup textarea')?.value};
 });
 console.log(result);
 assert.equal(result.passage,'ممارسة الاسترجاع هي سحب المعلومة من الذاكرة بدل إعادتها إليها.');
 assert.ok(Math.abs(result.start[0]-result.expectedStart[0])<2&&Math.abs(result.end[0]-result.expectedEnd[0])<2,'Wrong end of RTL line');
},{title:titleAR});
