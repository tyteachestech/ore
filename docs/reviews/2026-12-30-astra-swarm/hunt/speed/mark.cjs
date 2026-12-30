const {run}=require('./lab.cjs');
run(async({fresh,wait,settle,record})=>{
 for(let i=0;i<5;i++){
  const {p}=await fresh();await settle(310);
  await p.evaluate(()=>by('.title.home-open',/^Retrieval-augmented/).click());await settle(580);
  await p.evaluate(i=>{
   const t=document.createTreeWalker(all('.doc p')[1],4).nextNode();
   if(!vis(t.parentElement,false))throw Error('offscreen');
   document.dispatchEvent(new Event('touchstart'));
   const word=['simplest','often','enough','complexity','earned'][i],start=t.data.indexOf(word);getSelection().setBaseAndExtent(t,start,t,start+word.length)
  },i);await wait(540);
  const row=await p.evaluate(async()=>{
   const orig=window.setTimeout;let timers=0;
   if($('.touch-highlight'))throw Error('bar appeared while held');
   const words=getSelection().toString();
   const r=await measure('newSelection',()=>{
    window.setTimeout=(f,t,...a)=>orig(f,t===300?(timers++,trial?0:t):t,...a);
    document.dispatchEvent(Object.assign(new Event('touchend'),{touches:[]}));window.setTimeout=orig
   },()=>vis('.touch-highlight button.keep'));
   if(getSelection().toString()!==words||timers!==1)throw Error('selection changed');
   return {...r,words,timers}
  });record(row,{i});
  await wait(180);
  await p.evaluate(()=>{window.timing=null;addEventListener('pointerdown',()=>{window.timing=measure('keepTap',()=>{},()=>vis('.popup .field'))},{capture:true,once:true})});
  await p.locator('.touch-highlight button.keep').tap();record(await p.evaluate(()=>window.timing),{i});await settle(350)
 }
})
