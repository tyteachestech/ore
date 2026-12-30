// A fully rendered long source. Compare the visible paragraph before and after round trips.
const {run,wait,phone,mode,titleJP,assert}=require('./kit.cjs');
const body=Array.from({length:80},(_,i)=>'## Part '+i+'\n\n'+Array.from({length:40},(_,j)=>'Line '+i+'.'+j+' 記憶の仕組みと忘却曲線。 練習を振り返る。 القدرة على التذكّر. Looking back at what we learned yesterday, what will we apply today?').join('\n\n')).join('\n\n');
run(async p=>{
 const pane=p.locator('.reader-scroll[data-whole]');
 await pane.waitFor({timeout:16000});
 const report=()=>pane.evaluate(el=>{
 const v=el.getBoundingClientRect();
 const ps=[...el.querySelectorAll('.slab:not(.away) p')].filter(x=>x.textContent.startsWith('Line ')&&x.getBoundingClientRect().bottom>=v.top+60&&x.getBoundingClientRect().top<v.bottom-70);
 return {scroll:Math.round(el.scrollTop),lines:ps.slice(0,3).map(x=>x.textContent.split(' ')[1]),left:Math.round(ps[0]?.getBoundingClientRect().top-v.top),back:!!document.querySelector('.way-back')};
 });
 for(let i=0;i<4;i++){
 if(!phone){await p.mouse.move(500,445);await p.mouse.wheel(0,300)}else await pane.evaluate(e=>e.scrollTop+=295);
 await wait(p,900);
 }
 const start=await report();
 console.log({bytes:Buffer.byteLength(body),start});
 const section=async n=>{
  if(phone){
   const menu=p.locator('.read-sections');
   if(!await menu.isVisible()){await pane.evaluate(e=>e.scrollTop-=90);await wait(p)}
   await menu.tap();await p.getByRole('button',{name:'Part '+n,exact:true}).tap();
  }else{
   await p.locator('nav.outline').hover();await p.locator('.outline.open').waitFor();
   await p.locator('.outline-panel button').filter({hasText:new RegExp('Part '+n+'$')}).click({delay:75});await p.mouse.move(530,465)
  }
  await wait(p,900);
 };
 await section(66);const far=await report();console.log({far});
 assert.ok(far.lines[0]?.startsWith('66.'));
 const chip=p.locator('.way-back');
 await chip[phone?'tap':'click']();await wait(p,940);const returned=await report();console.log({returned});
 if(!returned.lines.some(x=>start.lines.includes(x)))process.exitCode=1;
 await pane.evaluate(e=>e.scrollTop+=222);await wait(p,1100);
 const before=await report();
 if(phone){
   await pane.evaluate(e=>e.scrollTop-=80);await wait(p,530);
   Object.assign(before,await report());
   await p.locator('.phone-source .phone-back').tap();
 }else await p.keyboard.press('Escape');
 await pane.waitFor({state:'detached'});await wait(p,520);
 const row=p.locator(phone?'.phone-sources li button':'main .row').filter({hasText:titleJP}).first();
 await row[phone?'tap':'click']();await pane.waitFor({timeout:15500});await wait(p,730);
 const after=await report();console.log({before,after});
 if(!after.lines.some(x=>before.lines.includes(x)))process.exitCode=1;
},{body});
