const {run,log,pause,size,skill,theme,shot}=require('./kit.cjs');
run(true,async p=>{
 await skill(p,'Habits');await size(p,375,667,true);
 log('Ask count',await p.locator('.sh-asks').getByRole('button',{name:'Ask a question',exact:true}).count());
 await p.locator('.sh-name[data-to=Questions]').tap();await pause(p,620);
 const measure=()=>[...document.querySelectorAll('.sheet-head h2,.sheet-head button,.sheet-grab')].map(e=>{
  const r=e.getBoundingClientRect(); const owner=(x,y)=>{const el=document.elementFromPoint(r.x+r.width/2+x,r.y+r.height/2+y);return e.contains(el)?'self':el?.className};
  return [e.className,r.x,r.right,r.y,r.height,owner(-20,0),owner(0,0),owner(20,0),owner(-20,-20)]});
 await p.evaluate(()=>document.documentElement.style.setProperty('--bold',1));
 for(const [w,h] of [[390,844],[375,667],[320,568]]){
  await size(p,w,h,true);log('bold',w,await p.evaluate(measure));
  for(const t of ['light','dark']){
   await theme(p,t);
   const b=await p.locator('.phone-sheet').boundingBox();
   const clip={x:0,y:Math.floor(b.y-2),width:w,height:195};
   await shot(p,'head'+w+'-'+t+'-before',clip);
   const tag=await p.addStyleTag({content:`
    .phone .phone-skill-sheet .sheet-top:has(.sheet-head > .phone-icon):not(:has(.head-search input)){padding-top:38px}
    .phone .phone-skill-sheet .sheet-head:has(> .phone-icon):not(:has(.head-search input)){align-items:center}
    .phone .phone-skill-sheet .sheet-head:has(> .phone-icon):not(:has(.head-search input)) h2{font-size:min(calc(22px * var(--type,1)),calc((100vw - 196px) / 5.25));line-height:1.2}
    .phone .phone-skill-sheet .sheet-head:has(> .phone-icon):not(:has(.head-search input)) button{flex:none}
   `});
   await pause(p,130);if(t==='light')log('alt',w,await p.evaluate(measure));await shot(p,'head'+w+'-'+t+'-after',clip);await tag.evaluate(e=>e.remove());
  }
 }
})
