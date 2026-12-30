const {run,sleep,phone,centre}=require('./web.cjs');
run(async open=>{
 const p=await open();
 const press=async (selector,desc)=>{
   const item=p.locator(selector).first();await item.waitFor();await item.scrollIntoViewIfNeeded();await sleep(180);
   if(phone){await item.tap();console.log(desc,'tapped');return}
   await p.mouse.move(...await centre(item));await p.mouse.down();await sleep(145);
   console.log(desc,await item.evaluate(e=>({active:e.matches(':active'),scale:getComputedStyle(e).scale})));
   await p.mouse.up();
 };
 if(!phone){
  await p.keyboard.press('Meta+k');
  await p.locator('.palette-field input').waitFor();
  console.log('palette',await p.evaluate(()=>({focused:document.activeElement?.matches('.palette-field input'),anims:document.getAnimations().filter(a=>a.effect.target.closest('.palette,.palette-field')).map(a=>a.animationName??a.transitionProperty)})));
  await p.keyboard.press('Escape');await p.locator('.palette-field input').waitFor({state:'hidden'});
  await press('button:has-text("+ Add")','Add');await sleep(330);
  console.log('Add focus',await p.evaluate(()=>[document.activeElement.tagName,document.activeElement.placeholder,document.querySelector('[role=dialog]')?.innerText.slice(0,120)]));
  await p.keyboard.press('Escape');await sleep(180);
 }
 await p.evaluate(()=>{
  window.__ORE_REPLY={status:{},enrich:{skipped:'motion'},'key-points':{prequestions:[]}};
  window.rings=[];window.announced=[];
  document.addEventListener('animationstart',e=>{if(e.animationName==='done-ring')rings.push(e.target.closest('.quiz-done')?.className)});
  new MutationObserver(()=>{const el=document.querySelector('.quiz-done.moment[role=status]');if(el&&!announced.length)announced.push(el.innerText)}).observe(document.body,{childList:true,subtree:true});
 });
 await press('.home-open:has-text("A very long title")','open');
 await p.locator('.doc').first().waitFor();await sleep(650);
 console.log('title',await p.locator('.doc-head h1').first().innerText());
 await press('button:text-is("Finish")','Finish');await p.locator('.quiz-go').first().waitFor();
 console.log('quiz',await p.locator('.quiz').first().innerText());
 await press('.quiz-go','Skip');await p.locator('#quiz-use').waitFor();
 await press('.quiz-go','Done');await p.locator('.quiz-done.moment').waitFor();await sleep(360);
 const result=await p.evaluate(()=>({rings,announced}));console.log(result);
 await p.locator('.quiz').waitFor({state:'hidden'});
 console.log({reader:await p.locator('.reader').count()});
 if(result.rings.length!==1||result.announced.length!==1)process.exitCode=1;
});
