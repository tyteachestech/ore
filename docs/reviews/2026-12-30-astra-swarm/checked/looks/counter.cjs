const {run,log,pause,size,skill,theme,shot}=require('./kit.cjs');
const mode=process.argv[2], mac=mode==='mac';
const snap=async(p,what)=>log(what,await p.evaluate(()=>[...document.querySelectorAll('.home-acts,.home-cols,.home-go,.jump-title:first-child,.main,.tutor,.sidebar,.home-ask')].filter(e=>!e.matches('.jump-title')||e===document.querySelector('.jump-title')).map(e=>{
 const b=e.getBoundingClientRect();return [e.className,b.x,b.width,e.scrollWidth,b.right,getComputedStyle(e).opacity]})));
async function desktop(p){
 await pause(p,1100);await snap(p,'saved room due pending');
 log('waits',await p.evaluate(()=>[window.__ORE_INFLIGHT,document.querySelector('.home-said').style.minHeight]));
 await p.evaluate(()=>window.__ORE_RELEASE('due'));await p.locator('.home-ask').waitFor();
 await size(p,940,680);await pause(p,480);
 const btn=p.locator('.home-acts .settings-btn');const r=await btn.boundingBox();
 await p.mouse.click(r.x+r.width-3,r.y+14);await pause(p);
 log('clicked',await p.locator('.pick-all').allInnerTexts());await p.keyboard.press('Escape');await pause(p);
 await size(p,1100,680);await p.locator('.tutor-bubble').click();await pause(p,900);
 await p.addStyleTag({content:'.app.tutoring .home-cols[data-beside]{max-width:min(1040px,100%)}'});
 await snap(p,'1100 saved wide inset removed');
 await p.locator('.side-toggle').click(); await pause(p,650); await snap(p,'1100 folded');
 await size(p,720,480);await pause(p);
 await snap(p,'720 folded max dock');
 for(const t of ['light','dark']){
  await theme(p,t);await shot(p,'wide-'+t+'-before');
  const tag=await p.addStyleTag({content:'.app.tutoring.collapsed .home{padding-inline:16px}.app.tutoring .home-acts .bare{margin-left:0}'});
  await pause(p);await snap(p,'720 smaller padding');await shot(p,'wide-'+t+'-after');await tag.evaluate(e=>e.remove());
 }
}
async function phone(p){
 await skill(p);await size(p,375,667,true);
 await p.evaluate(()=>document.documentElement.style.setProperty('--bold','1'));await pause(p);
 const measure=()=>[...document.querySelectorAll('.sh-lead>button,.sh-lead .home-acts,.sh-lead .home-acts button,.sh-name,.sh-cover .t,.sh-first,.sh-verb,.shown-line')].map(e=>{
 const b=e.getBoundingClientRect(),s=getComputedStyle(e),r=document.createRange();r.selectNodeContents(e);
 return [e.textContent.slice(0,14),Math.round(b.right),Math.round(b.height),Math.round(r.getBoundingClientRect().height),e.clientWidth,e.scrollWidth,parseFloat(s.fontSize).toFixed(1),s.lineHeight]});
 log('original',await p.evaluate(measure));
 const css=await p.evaluate(async()=>{
  const file=[...document.querySelectorAll('style')].find(s=>s.dataset.viteDevId?.endsWith('skill-home.css'));
  if(!file)throw new Error('skill style missing');
  const {scaleFontSizes,boldFontWeights}=await import('/src/phone/dynamic-type.ts');
  const text=file.textContent;file.textContent=scaleFontSizes(boldFontWeights(text));return file.textContent.length;
 });
 log('transformed',css);await pause(p);log('all',await p.evaluate(measure));
 for(const t of ['light','dark']){
  await theme(p,t);await shot(p,'all-'+t+'-before');
  const tag=await p.addStyleTag({content:'.phone .sh-lead .home-acts{flex-wrap:wrap}.phone .sh-lead .home-acts>button{height:auto;min-height:48px;padding-block:6px}.phone .sh-lead .home-acts>.home-go{flex-basis:100%}.phone .sh-lead .home-title{line-height:1.23}.phone .skill-page.pocket .skill-shown{flex-wrap:wrap}'});
  await pause(p);if(t==='light')log('allow wrap',await p.evaluate(measure));await shot(p,'all-'+t+'-after');await tag.evaluate(e=>e.remove());
 }
}
run(!mac,mac?desktop:phone,mac?{storage:{'ore.tutor.fit':'dock','ore.tutorwidth':'800','ore.today-room':'92'},globals:{__ORE_SLOW:{due:16000}}}:{});
