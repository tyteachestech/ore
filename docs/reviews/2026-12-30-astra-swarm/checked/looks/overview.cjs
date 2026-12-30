const {run,log,skill,pause,trial,size,shot,rects}=require('./kit.cjs');
const phone=process.argv[2]==='phone';
run(phone,async p=>{
 if(phone){
  await skill(p,'Habits')
 }else{
  await p.evaluate(()=>window.__ORE_EDIT={notes:j=>({...j,text:['Intro','Spaced retrieval practice','Recall','Evidence','Examples','Checklist'].map(h=>'## '+h+'\n\nI should leave a gap between reviews.').join('\n\n')})});
  await p.locator('.side-main').filter({hasText:'Habits'}).first().click();
  await p.waitForSelector('.sh-head');await pause(p,800)
 }
 log(await p.locator('.sh').innerText());
 const a=p.locator('.sh-asks');
 const center=async locator=>{await locator.evaluate(e=>e.scrollIntoView({block:'center'}));await pause(p)};
 await center(a);
 const b=await a.boundingBox();
 await trial(p,phone?'doublephone':'doublemac','.sh-asks:has(.sh-first>svg) .sh-head .icon-btn{display:none}',{x:Math.max(0,Math.floor(b.x-11)),y:Math.floor(b.y-5),width:Math.ceil(b.width+19),height:138},()=>[...document.querySelectorAll('.sh-asks button')].filter(e=>e.offsetWidth).map(e=>[e.ariaLabel||e.innerText,e.tabIndex]));
 if(!phone){
   if(!await p.locator('.sh-part').count())return;
   const page=p.locator('.sh-page'),item=p.locator('.sh-part').nth(1);await center(page);
   const area=await page.boundingBox();let before=[];
   const region={x:Math.floor(area.x),y:Math.floor(area.y),width:Math.ceil(area.width),height:Math.ceil(area.height+26)};await trial(p,'recall',':root:not(.phone) .sh-part:has(>span) b{max-width:calc(100% - 64px)}',region,()=>[...document.querySelectorAll('.sh-part')].slice(0,4).map(e=>[e.querySelector('b').innerText,e.getBoundingClientRect().y,e.querySelector('b').offsetHeight]),async(p,phase)=>{await p.mouse.move(20,20);await pause(p,480);const t=await p.evaluate(()=>document.documentElement.dataset.theme);await shot(p,'rest-'+t+'-'+phase,region);const base=await p.locator('.sh-part').nth(2).boundingBox();const init=await item.boundingBox();await p.mouse.move(init.x+18,init.y+15);await pause(p,115);log('shift',base.y,(await p.locator('.sh-part').nth(2).boundingBox()).y-base.y)});
   return
 }
 await size(p,375,667,true);
 await p.locator('.sh-name[data-to=Questions]').tap();await pause(p,600);
 const measure=()=>{const s=document.querySelector('.phone-sheet').getBoundingClientRect();return [s.right,...[...document.querySelectorAll('.sheet-head button')].map(e=>{const r=e.getBoundingClientRect();return [e.className,r.x,r.right,[-20,0,20].map(dx=>[-20,0,20].filter(dy=>e.contains(document.elementFromPoint(r.x+r.width/2+dx,r.y+r.height/2+dy))).length)]})]};
 for(let [w,h] of [[390,844],[375,667],[320,568]]){await size(p,w,h,true);log(w,JSON.stringify(await p.evaluate(measure)))}
 await p.evaluate(()=>document.documentElement.style.setProperty('--bold','1'));
 for(let [w,h] of [[390,844],[375,667],[320,568]]){await size(p,w,h,true);log('bold',w,JSON.stringify(await p.evaluate(measure)))}
 await p.evaluate(()=>document.documentElement.style.removeProperty('--bold'));await pause(p);
 await trial(p,'sheet','.phone .phone-skill-sheet .sheet-head:has(.phone-icon) h2{min-width:0;overflow-wrap:anywhere;hyphens:auto;-webkit-hyphens:auto;line-height:1.15}.phone .phone-skill-sheet .sheet-head:has(.phone-icon) button{flex-shrink:0}.phone .phone-skill-sheet .sheet-top:has(.phone-icon){padding-top:38px}',{x:0,y:225,width:320,height:180},measure);
},{storage:{'ore.size':'26'}})
