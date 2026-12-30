const {run,log,shot,skill,rects,trial,pause,size}=require('./kit.cjs');
const many=process.argv[2]==='progress';
const wire=async p=>{if(many)await p.route('**/src/phone/core.ts*',async route=>{
 const r=await route.fetch(),src=await r.text();let body=src.replace(/return out;\s*}\s*finally/,'if(args[0]==="stats" && args.some(a=>a.startsWith("--skill")) && out?.[0])out[0].shown={explained:28,applied:12,used:7,habit:3,history:[{date:"2026-11-15",total:4},{date:"2026-12-15",total:40}]};return out; } finally');
 log("mock",body!==src);await route.fulfill({response:r,body})
})};
run(true,async p=>{
 await skill(p);
 const sel='.skill-name,.skill-shown,.shown-count,.shown-line,.sh-lead .home-title,.sh-try .sh-name,.sh-verb,.sh-cover .t,.sh-open .t';
 log('default',await p.evaluate(rects,sel));
 await size(p,375,667,true);await pause(p);
 log('large',await p.evaluate(rects,sel));
 await shot(p,many?'progress-max':'skill-max');
 if(many){
 await trial(p,'progress','.phone .skill-page.pocket .skill-shown{flex-wrap:wrap}.phone .skill-page.pocket .shown-counts{display:flex;flex-wrap:wrap}',{x:0,y:98,width:375,height:320},()=>[...document.querySelectorAll('.skill-shown,.shown-counts,.shown-line')].map(e=>{const b=e.getBoundingClientRect();return [e.className.baseVal||e.className,b.left,b.right,b.width,e.textContent]}));return
 }
 await p.evaluate(()=>document.documentElement.style.setProperty('--bold','1'));
 const prep=async p=>{await p.locator('.sh-read').evaluate(e=>e.scrollIntoView({block:'start'}));await pause(p)};
 await trial(p,'type',`.phone .sh-name{font-size:calc(18px * var(--type,1));font-weight:calc(600 + var(--bold,0)*100)} .phone .sh-cover .t,.phone .sh-open .t{font-size:calc(16px * var(--type,1));line-height:calc(21px * var(--type,1));font-weight:calc(500 + var(--bold,0)*200)} .phone .sh-cover .s,.phone .sh-open .s{font-size:calc(14px * var(--type,1));line-height:calc(19px * var(--type,1))}`,async p=>({x:0,y:Math.max(0,Math.floor((await p.locator('.sh-read').boundingBox()).y)),width:375,height:357}),()=>['.skill-name','.sh-read .sh-name','.sh-cover .t','.sh-cover .s','.sh-open .t'].map(k=>{let e=document.querySelector(k);if(e){let s=getComputedStyle(e);return [k,s.fontSize,s.fontWeight,s.lineHeight]}}),prep);
 await p.evaluate(()=>document.documentElement.style.removeProperty('--bold'));
 await p.locator('.sh-name[data-to=Questions]').tap();await pause(p,600);
 for(const w of [430,390,375,320]){
 await size(p,w,w===320?568:667,true);
 log(w,await p.evaluate(rects,'.sheet-head,.sheet-head h2,.sheet-head button,.sheet-close,.sheet-grab'));
 await shot(p,'sheet-'+w)
 }
},{wire})
