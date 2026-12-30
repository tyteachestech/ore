const {run,log,rects,pause,trial,size,shot,tab,theme}=require('./kit.cjs');
const mode=process.argv[2]||'finish';
async function hold(p,el){
 await el.evaluate(e=>e.scrollIntoView({block:'center'}));await pause(p);
 const {x,y,width,height}=await el.boundingBox();
 for(const kind of ['touchstart','touchend']){
 await p.evaluate(([x,y,kind])=>{const target=document.elementFromPoint(x,y),t={clientX:x,clientY:y,target,identifier:1};target.dispatchEvent(Object.assign(new Event(kind,{bubbles:true,cancelable:true}),{touches:kind==='touchstart'?[t]:[],changedTouches:[t]}))},[x+width/2,y+height/2,kind]);await pause(p,700)
 }
}
run(true,async p=>{
 await size(p,375,667,true);
 await p.waitForSelector('.home-ask');await pause(p);
 if(mode==='finish'){
  const title=p.locator('.jump-title').first();
  await title.tap();await p.waitForSelector('.phone-reader');await pause(p,700);
  for(let [w,h,t] of [[430,932,'dark'],[375,667,'light']]){await size(p,w,h,true);await theme(p,t);await shot(p,'reader-'+w)}
  await p.getByRole('button',{name:'Source actions'}).tap();await pause(p);await p.locator('.action-sheet button').filter({hasText:/^Finish/}).first().tap();await pause(p);
  log('normal',await p.evaluate(rects,'.quiz,.quiz-foot,.quiz-foot button'));
  await p.getByLabel('Free recall').fill('Review by explaining it from memory.');
  await p.evaluate(()=>window.__ORE_FAIL={recall:'Disk is full.'});await p.locator('.quiz-foot .quiz-go').tap();await p.locator('.quiz-foot .quiz-ghost').waitFor();await p.locator('.toast').first().waitFor({state:'hidden',timeout:12000});await pause(p,480);
  const prepare=async p=>{await p.locator('.quiz-foot').evaluate(e=>e.scrollIntoView({block:'end'}));await pause(p,350)};
  await trial(p,'finish','.phone .quiz-foot{flex-wrap:wrap}.phone .quiz-foot .quiz-ghost{height:auto;white-space:normal;overflow-wrap:anywhere}',{x:0,y:410,width:375,height:257},()=>[...document.querySelectorAll('.quiz,.quiz-foot,.quiz-foot button')].map(e=>{let b=e.getBoundingClientRect();return [e.tagName==='BUTTON'?e.innerText:e.className,b.x,b.y,b.right,b.bottom]}),prepare);return
 }
 if(mode==='sources')await tab(p,'Sources');
 await hold(p,p.locator(mode==='sources'?'.phone-sources li button':'.jump-title').first());
 await p.getByRole('menuitem',{name:'Rename…'}).tap();await pause(p,560);
 const input=p.locator('.phone-row-rename input,.home-source .row-rename').first();const b=await input.boundingBox();
 await trial(p,mode,'.phone-sources .phone-row-rename input{height:44px;margin-right:0}.phone .home-source .row-rename{height:44px;width:calc(100% + 10px);min-width:0}',{x:0,y:Math.max(0,Math.floor(b.y-62)),width:375,height:160},()=>{
 const e=document.querySelector('.phone-row-rename input,.home-source .row-rename'),b=e.getBoundingClientRect();return {box:[b.x,b.right,b.height],row:e.parentElement.getBoundingClientRect().right,hits:[0,-21,21].map(off=>document.elementFromPoint(b.x+b.width/2,b.y+b.height/2+off)===e),value:e.value.slice(0,30)}
 });
 await size(p,375,667,false);log('normal',await p.evaluate(rects,'.phone-row-rename input,.home-source .row-rename'));
 await size(p,375,667,true);await input.fill('a'.repeat(50)); await input.press('End');await pause(p);
 log('end',await input.evaluate(e=>[e.selectionEnd,e.scrollWidth,e.scrollLeft,e.clientWidth,e.getBoundingClientRect().right]));
 await input.press('Escape')
},{storage:{'ore.size':'26'}})
