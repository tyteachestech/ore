const {run,trial}=require('./lab.cjs');
const route=async p=>{
 await p.addInitScript(()=>{window.__ORE_REPLY={notes:{text:'An example',dir:''},diagram:{rev:null,scene:null}}});
 await p.route('**/assets/pieces-*.js',async r=>{
  const res=await r.fetch(),s=await res.text();
  const target="return ni(b.map(n=>e.has(n.id)?ii(n,t):n)).map(t=>e.has(t.id)||n.has(t.id)?t:b.find(e=>e.id===t.id)??t)";
  if(!s.includes(target))console.error('patch not found');
  await r.fulfill({response:res,body:s.replace(target,'window.syncs++;if(window.trial){let updated=pr(ni(b.filter(x=>e.has(x.id)||n.has(x.id)).map(x=>e.has(x.id)?ii(x,t):x)));return b.map(x=>updated.get(x.id)??x)}'+target)})
 })
};
run(async({fresh,settle,record,wait,dump})=>{
 const {p}=await fresh();await settle(360);
 await p.evaluate(()=>by('.sidebar .side-main',/^Learning/).click());await settle(590);
 const ed=p.locator('.skill-note .ProseMirror');await ed.click();await p.keyboard.press('Meta+ArrowDown');await p.keyboard.press('Enter');await p.keyboard.type('/diagram');
 await p.locator('.note-menu-row.on').filter({hasText:'Diagram'}).waitFor();
 await p.keyboard.press('Enter');await p.locator('.diagram .draw').focus();
 await p.evaluate(()=>{
   const dt=new DataTransfer();
   dt.setData('text/plain',Array.from({length:207},(_,i)=>'N'+Math.floor(i/3)+' -> N'+(i+1)).join('\n'));
   document.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}))
 });
 await p.waitForFunction(()=>all('.draw-canvas > g > *').length>400);await settle(430);
 await p.keyboard.press('Escape');await p.locator('[aria-label="Zoom to fit"]').click();await wait(440);for(let i=0;i<7;i++)await p.locator('[aria-label="Zoom in"]').click();await wait(160);await p.mouse.click(310,370);await wait(130);
 const dims=await p.evaluate(()=>{
  const p=CanvasRenderingContext2D.prototype,old=p.measureText;
  p.measureText=function(s){window.widths++;return old.call(this,s)};
  const allBoxes=all('.draw-canvas > g > rect').map(e=>e.getBoundingClientRect()).filter(r=>r.width&&r.left>100&&r.right<1040&&r.top>130&&r.bottom<740);
  const b=allBoxes.sort((a,b)=>b.x-a.x)[0];
  return [allBoxes.length,b&&[b.x+b.width*.88,b.y+b.height*.48],$('.draw-canvas')?.outerHTML.slice(0,490)]
 });console.log(dims);
 if(!dims[1])console.log(await p.evaluate(()=>[all(".draw-canvas rect").length,all(".draw-canvas rect").slice(0,4).map(x=>x.getBoundingClientRect().toJSON()),$(".draw-canvas > g").outerHTML.slice(0,450)]));const [x,y]=dims[1];await p.mouse.move(x,y);await p.mouse.down();await wait(100);
 for(let i=0;i<5;i++){
  await p.evaluate(()=>{
    window.syncs=window.widths=0;window.timing=null;
    const view=()=>$('.draw-lift:not(.draw-over)')?.style.transform,t=view();
    addEventListener('pointermove',e=>{window.timing=measure('dragBox',()=>{},()=>view()&&view()!==t).then(r=>({...r,widths,syncs,lift:all('.draw-lift:not(.draw-over) > g > *').length,svg:$('.draw-lift:not(.draw-over)').outerHTML.slice(0,260),pos:view(),paths:all('.draw-canvas path').map(p=>p.getAttribute('d')).join('').length}))},{capture:true,once:true})
  });await p.mouse.move(x+13+i*12,y+19+i*10);const r=await p.evaluate(()=>window.timing);record(r,{i});await wait(95)
 }
 await p.keyboard.press('Escape');await p.mouse.up();await wait(180)
},{route})
