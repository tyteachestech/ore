const {run,log,pause,size,shot}=require('./kit.cjs');
const box=async(p,s)=>p.evaluate(s=>[...document.querySelectorAll(s)].map(e=>{const {x,y,width,height}=e.getBoundingClientRect();return [e.className,x,y,width,height,e.clientWidth,e.scrollWidth, e.innerText.slice(0,18)]}),s)
run(false,async p=>{
 for(const theme of ['light','dark']){
 await size(p,940,680,null,theme);await require('./kit.cjs').theme(p,theme);
 await p.locator('.home-acts .bare').hover();await pause(p,240);
 const b=await p.locator('.home-acts .settings-btn').boundingBox();
 const clip={x:Math.floor(b.x-11),y:b.y-12,width:250,height:68};
 for(const v of ['before','after']){
 const style=v==='after'?await p.addStyleTag({content:'[data-beside] .home-acts .bare{margin-left:0}'}):null;
 await p.locator('.home-acts .bare').hover();await pause(p,420);
 log(theme,v,await p.evaluate(()=>{const a=document.querySelector('.home-acts .settings-btn').getBoundingClientRect(), b=document.querySelector('.home-acts .bare').getBoundingClientRect();return [b.x-a.right,b.y-a.y,document.elementFromPoint(a.right-3,a.y+14)?.closest('button')?.innerText]}))
 await shot(p,'choose-'+theme+'-'+v,clip);
 if(style)await style.evaluate(e=>e.remove())
 }
 await p.mouse.move(15,15);
 }
 await size(p,720,480);await p.locator('.tutor-bubble').click();await pause(p,780);
 for(const theme of ['light','dark']){
 await size(p,720,480,null,theme);await require('./kit.cjs').theme(p,theme);
 for(const v of ['before','after']){
 if(v==='after')await p.locator('.side-toggle').click();
 const style=v==='after'?await p.addStyleTag({content:'.app.tutoring .home-cols[data-beside]{max-width:100%}'}):null;
 await p.mouse.move(480,135);
 await pause(p);log(theme,v,await box(p,'.sidebar,.home,.home-room,.main,.home-cols,.home-ask,.home-go,.tutor,.jump-title:first-child'))
 await shot(p,'dock-'+theme+'-'+v,{x:0,y:0,width:448,height:480});
 if(style){await style.evaluate(e=>e.remove());await p.locator('.side-toggle').click();await pause(p)}
 }}
},{storage:{'ore.tutor.fit':'dock'}})
