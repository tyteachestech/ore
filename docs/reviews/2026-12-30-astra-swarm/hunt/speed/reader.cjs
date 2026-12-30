const {run,phone,trial}=require('./lab.cjs'),long=process.argv.includes("book");
const body=Array.from({length:8000},(_,i)=>(i%8?'':'## Chapter '+(1+i/8)+'\n\n')+'Paragraph '+i+'. Explain the cause of this event, and work through an example.').join('\n\n');
const route=async(p)=>{
 if(!long)return;
 if(process.argv.includes("outline"))await p.route(phone?'**/src/Outline.tsx*':'**/assets/index-*.js',async r=>{
  const res=await r.fetch(),s=await res.text();
  const src=phone?s.replace(/for \(const \[i, h\] of headings.entries\(\)\) \{[^}]+\}/,'for(let lo=0,hi=headings.length;lo<hi;){let m=(lo+hi)>>1;if(rectOf(headings[m].el).top>edge)hi=m;else{now=m;lo=m+1}}'):s.replace('o(fW);let r=t.getBoundingClientRect().top+X8e','u.length<2&&o(fW);let r=t.getBoundingClientRect().top+X8e').replace('for(let[e,t]of u.entries()){if(ZC(t.el).top>r)break;i=e}','for(let lo=0,hi=u.length;lo<hi;){let m=(lo+hi)>>1;if(ZC(u[m].el).top>r)hi=m;else{i=m;lo=m+1}}');
  if(src===s)console.log('no outline patch',s.match(/.{0,45}headings.entries.{0,48}/g));
  await r.fulfill({response:res,body:src})
 });
 if(phone){
  await p.route('**/library.json',async r=>{
   const res=await r.fetch(),data=await res.json();
   const k=Object.keys(data).find(x=>x.includes('retrieval-augmented-generation-explained-')&&x.endsWith('/doc.md'));
   data[k]=data[k].split('\n---\n')[0]+'\n---\n'+body;
   await r.fulfill({response:res,json:data})
  });
 }else await p.addInitScript(text=>{window.__ORE_REPLY={place:{}};window.__ORE_EDIT={ls:d=>d?.places?{...d,places:[]}:d,show:d=>({...d,body:text,annotations:[]})}},body);
};
run(async({fresh,record,wait,settle,dump})=>{
 const {p}=await fresh();await settle(360);
 console.log('text length',long?body.length:'seed');
 await p.evaluate(()=>by('.title.home-open',/^Retrieval-augmented/).click());
 await p.waitForSelector('.reader-scroll[data-whole] .doc p',{state:"attached",timeout:16000});await settle(610);
 await p.evaluate(()=>{$(".reader-scroll").scrollTop=0});await settle(400);if(!long){
  for(let i=0;i<5;i++){
   await p.evaluate(()=>{
    const el=all('.doc p')[mobile?0:1],t=document.createTreeWalker(el,4).nextNode();
    if(!vis(el,false))throw Error("word offscreen");
    if(mobile)document.dispatchEvent(new Event('touchstart'));
    getSelection().setBaseAndExtent(t,0,t,t.data.indexOf(' ',t.data.indexOf(' ')+1));
   });await wait(phone?550:70);
   const r=await p.evaluate(async()=>{
    if($('.touch-highlight,.popup')||getSelection().isCollapsed)throw Error('old bar, or lost selection');
    const sel=getSelection().toString(),x=getSelection().getRangeAt(0).getBoundingClientRect();
    let timers=0;const orig=window.setTimeout;
    const a=await measure('highlight',()=>{
      if(mobile){
       window.setTimeout=(f,t,...args)=>orig(f,t===300?(timers++,trial?0:t):t,...args);
       document.dispatchEvent(Object.assign(new Event('touchend'),{touches:[]}));window.setTimeout=orig;
      }else all('.doc p')[1].dispatchEvent(new MouseEvent('mouseup',{detail:1,bubbles:true,clientX:x.right,clientY:x.top+5}))
    },()=>vis(mobile?'.touch-highlight':'.popup',false));
    if(mobile&&(getSelection().toString()!==sel||timers!==1))throw Error('selection or timer mismatch');
    return {...a,sel,timers}
   });record(r,{i});
   await settle(150);
   if(phone)await p.evaluate(()=>getSelection().removeAllRanges());
   else {await p.keyboard.press('Escape');if(r.log.some(a=>a[0].startsWith("highlight ")))await p.keyboard.press('Meta+z')}
   await settle(240)
  }return
 }
 console.log(await p.evaluate(()=>[$('article.doc').querySelectorAll('p').length,all('.slab.away').length,all('.doc h2').length]));
 await p.evaluate(()=>{
  const doc=$('article.doc'),sc=$('.reader-scroll'),q=doc.querySelectorAll;
  window.sc=sc;window.doc=doc;window.hits=0;
  doc.querySelectorAll=function(s){
   if(s!=='p, li, h1, h2, h3, h4, h5, h6, pre, blockquote, td, th')return q.call(this,s);
   window.startWork=performance.now();
   const out=trial?[...q.call(this,'.slab:not(.away)')].flatMap(e=>[...q.call(e,s)]):q.call(this,s);
   window.blocks=out.length;return out;
  };
  const set=Storage.prototype.setItem;
  Storage.prototype.setItem=function(k,v){
   if(k.startsWith('ore.stopped.')){window.stopped=v;window.saveAt=performance.now();window.hits++}
   return set.call(this,k,v)
  }
 });
 for(let i=0;i<5;i++){
  const r=await p.evaluate(async i=>{
   window.stopped='';window.startWork=0;window.saveAt=0;const y=340+140*i;
   let before={...counts},n=hits;
   const r=await measure('scroll',()=>sc.scrollTop=y,()=>Math.abs(sc.scrollTop-y)<2);
   let start=performance.now();
   while(hits===n&&performance.now()-start<1300)await new Promise(requestAnimationFrame);
   if(!stopped||!startWork)throw Error('no save');
   return [r,{name:'savePosition',ms:Math.round(saveAt-startWork),stopped,blocks,...Object.fromEntries(Object.keys(counts).map(k=>[k,counts[k]-before[k]-r[k]]))}]
  },i);
  r.forEach(x=>record(x,{i}));await wait(115);
 }
 await p.evaluate(()=>{sc.scrollTop=Math.round(sc.scrollHeight*.8)});await wait(850);
 for(let i=0;i<5;i++){
  record(await p.evaluate(async()=>{
   const v=sc.scrollTop;let last=performance.now(),gaps=[];let start={...counts};
   const r=await measure('deepScroll',()=>sc.scrollTop+=24,()=>sc.scrollTop>v);
   const first={...counts};
   for(let j=0;j<10;j++){const t=performance.now();sc.scrollTop+=9;await new Promise(requestAnimationFrame);gaps.push(Math.round(performance.now()-t))}
   return {...r,gaps,series:Object.fromEntries(Object.keys(counts).map(k=>[k,counts[k]-first[k]])),heading:$('.outline-panel .on')?.textContent}
  }),{i});await wait(350)
 }
},{route})
