const {run,phone}=require('./lab.cjs');
const diagram=process.argv.includes('diagram');
const route=async p=>{
 if(diagram)await p.addInitScript(()=>{window.__ORE_REPLY={notes:{text:'An example',dir:''},diagram:{rev:null,scene:null}}});
 await p.addInitScript(()=>addEventListener("keydown",e=>{const f=window.timeKey;window.timeKey=null;f?.(e)},true))
};
run(async({fresh,wait,record,settle})=>{
 const {p}=await fresh();await settle(360);
 if(diagram){
 await p.evaluate(()=>by('.sidebar .side-main',/^Learning/).click());await settle(590);
 const ed=p.locator('.skill-note .ProseMirror');await ed.click();await p.keyboard.press('Meta+ArrowDown');await p.keyboard.press('Enter');await p.keyboard.type('/diagram');
 await p.locator('.note-menu-row.on').filter({hasText:'Diagram'}).waitFor();
 await p.keyboard.press('Enter');await p.locator('.diagram .draw').focus();
 await p.keyboard.press("Shift+Meta+Enter");
 await p.locator(".diagram-scrim.full").waitFor();await p.locator(".diagram .draw").focus();
 const c=await p.locator(".diagram .draw-canvas").boundingBox();
 await p.keyboard.press("r");await p.mouse.click(c.x+500,c.y+300);await p.keyboard.press("Enter");await p.locator(".draw-text").waitFor();
 }else{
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
 }
 const sel=diagram?'.draw-text':'.popup .field';
 await p.locator(sel).first().focus();await wait(160);
 const original=await p.evaluate(sel=>$(sel).value,sel);
 if(original)throw Error('nonempty');
 for(const key of 'learn'){
   await p.evaluate(({key,sel,diagram})=>{
    const el=$(sel),before=el.value;
    window.timeKey=()=>{window.timing=measure(diagram?'diagramKey':'markKey',()=>{},()=>vis(el)&&el.value===before+key)}
   },{key,sel,diagram});
   await p.keyboard.press(key);record(await p.evaluate(()=>timing),{key});await wait(80)
 }
 await p.locator(sel).first().fill('');await wait(200);await p.keyboard.press('Escape');await wait(290);
 if(!diagram&&!phone){await p.keyboard.press('Meta+z');await settle(300)}
},{route})

