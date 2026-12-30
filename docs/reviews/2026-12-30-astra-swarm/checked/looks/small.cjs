const {run,log,pause,size,skill,theme,shot}=require('./kit.cjs');
async function phone(p){
 await skill(p);await size(p,320,568,true);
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
 const center=async()=>{await p.locator('.sh-lead .home-acts').evaluate(e=>e.scrollIntoView({block:'center'}));await pause(p,420)};
 for(const t of ['light','dark']){
  await theme(p,t);await center();await shot(p,'small-'+t+'-before');
  const tag=await p.addStyleTag({content:'.phone .sh-lead .home-acts{flex-wrap:wrap}.phone .sh-lead .home-acts>button{height:auto;min-height:48px;padding-block:6px}.phone .sh-lead .home-acts>.home-go{flex-basis:100%}.phone .sh-lead .home-title{line-height:1.23}.phone .skill-page.pocket .skill-shown{flex-wrap:wrap}'});
  await pause(p);if(t==='light')log('allow wrap',await p.evaluate(measure));await center();await shot(p,'small-'+t+'-after');await tag.evaluate(e=>e.remove());
 }
}
run(true,phone);
