const {run,sleep,centre}=require('./web.cjs'),{trial,capture,guard,frame,strip}=require('./frames.cjs');
run(async open=>{
 const p=await open(),frames=[];await p.locator('.home-open:has-text("Retrieval")').first().click();
 await p.locator('.doc').first().waitFor();await sleep(850);
 const panel=p.locator('.panel-toggle').first();
 if(await p.locator('.mynotes').count()){await panel.click();await sleep(490)}
 const control=p.locator('.reader-tools [aria-label="Source actions"]');
 const pt=await centre(control);const clip={x:998,y:0,width:282,height:65};
 const snap=()=>frame(p,clip,frames);
 console.log({before:pt});await snap();
 await p.evaluate(pt=>{
   const actions=document.querySelector('.reader-tools [aria-label="Source actions"]');
   window.record=[];
   const start=performance.now();
   function sample(){
     const r=actions.getBoundingClientRect();
     const hit=document.elementFromPoint(...pt)?.closest('button');
     const t=performance.now()-start;
     record.push([Math.round(t),Math.round(r.left+r.width/2),hit?.getAttribute('aria-label')||hit?.innerText]);
     if(t<750)requestAnimationFrame(sample)
   }
   document.addEventListener('click',()=>requestAnimationFrame(sample),{capture:true,once:true});
 },pt);
 if(process.argv.includes('right'))await panel.click();
 else await p.locator('.side-toggle:visible').first().click();
 await sleep(850);
 console.log(await p.evaluate(()=>record.filter(([t,x,hit],i)=>!i||record[i-1][1]!==x||record[i-1][2]!==hit)));
});
