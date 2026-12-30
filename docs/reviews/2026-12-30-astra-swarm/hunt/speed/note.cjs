const {run,phone,trial}=require('./lab.cjs'),N=800;
const text=Array.from({length:N},(_,i)=>'Idea '+i+' has its own short paragraph about making examples.').join('\n\n')+'\n';
async function route(p){
 if(phone){
  await p.route('**/library.json',async r=>{
   let res=await r.fetch(),data=await res.json();data['skills/learning/notes.md']=text;await r.fulfill({response:res,json:data})
  });
 }else await p.addInitScript(text=>{
  window.__ORE_REPLY={notes:{dir:'',text}};
  const T=window.__TAURI_INTERNALS__,orig=T.invoke;window.writes=0;
  T.invoke=(cmd,o)=>{
   if(cmd==='ore'&&o.args[0]==='notes'&&o.args.includes('--stdin')){
    const t=JSON.parse(o.stdin).set;
    window.writes++;window.savedText=t;
    return Promise.resolve({dir:'',text:t,merged:false})
   }
   return orig(cmd,o)
  };
 },text);
 await p.route(phone?'**/src/editor/NoteEditor.tsx*':'**/assets/index-*.js',async r=>{
   const res=await r.fetch();let s=await res.text();
   let pattern=phone?'read = () => keepUnedited(original, b, markdownOf(e))':'a=()=>sU(l,o,HH(n))';
   const read=phone?'keepUnedited(original, b, markdownOf(e))':'sU(l,o,HH(n))';
   const doc=phone?'e.action(ctx=>ctx.get(editorViewCtx).state.doc)':'n.action(ctx=>ctx.get(PF).state.doc)';
   if(!s.includes(pattern))console.log('missing pull',s.match(/.{0,60}pull\.current.{0,90}/g)?.slice(0,6));
   s=s.replace(pattern,(phone?'read':'a')+'=(()=>{let prev,result;return ()=>{window.pulls++;const doc='+doc+';if(window.trial&&prev===doc)return result;prev=doc;window.serial++;return result='+read+'}})()');
   if(!phone){
    let part='v.scrollTop!==i&&(g(),_())';
    if(!s.includes(part))console.log('no edge patch');
    s=s.replace(part,'v.scrollTop!==i&&((window.trial?f.forEach(s=>s.y+=i-v.scrollTop):g()),_(),window.edgeRuns++)')
   }
   await r.fulfill({response:res,body:s})
 })
}
run(async({fresh,record,wait,settle,dump})=>{
 let {p}=await fresh();await settle(350);
 if(phone){await p.evaluate(()=>by('nav button',/^Skills/).click());await settle(260)}
 await p.evaluate(()=>{
  const ar=Array.from;
  Array.from=function(a,...args){if(a?.length===801&&a.constructor===Object)window.mats++;return ar.call(this,a,...args)};
 });
 for(let i=0;i<(process.argv.includes('one')?1:5);i++){
  const rec=r=>record(r,{i});
  await p.evaluate(()=>{window.pulls=window.serial=window.mats=0;localStorage.removeItem('ore.skillnote.scroll.learning');by(mobile?'.phone-skills button':'.sidebar .side-main',/^Learning/).click()});
  await p.waitForFunction(()=>all('.skill-note .ProseMirror > p').length===800);
  await settle(500);
  if(!phone){
   await p.evaluate(()=>$('.desk-note').scrollTop=0);await wait(160);
   const box=await p.locator('.skill-note .ProseMirror > p').nth(1).boundingBox();
   await p.mouse.move(box.x+25,box.y+box.height/2);
   await p.locator('.block-grip').waitFor();const g=await p.locator('.block-grip').boundingBox();
   await p.mouse.move(g.x+10,g.y+10,{steps:5});await p.mouse.down();
   const r=await p.evaluate(async()=>{
    const el=$('.desk-note'),rect=el.getBoundingClientRect();
    window.edgeRuns=0;
    const move=()=>window.dispatchEvent(new PointerEvent('pointermove',{clientX:rect.left+150,clientY:Math.min(rect.bottom,innerHeight)-10,pointerId:1,bubbles:true}));
    const start=await measure('noteDrag',move,()=>vis('.block-drop',false));
    const before={...counts},t=performance.now(),by=edgeRuns;let gaps=[],last=t;
    while(edgeRuns-by<10&&performance.now()-t<1400){await new Promise(requestAnimationFrame);let n=performance.now();gaps.push(Math.round(n-last));last=n}
    return [start,{name:'noteEdge10',ms:Math.round(performance.now()-t),gaps,by,frames:edgeRuns-by,...Object.fromEntries(Object.keys(counts).map(k=>[k,counts[k]-before[k]])),y:el.scrollTop,line:$('.block-drop')?.style.top}]
   });r.forEach(rec);
   await p.keyboard.press('Escape');await p.mouse.up();await wait(160)
  }
  await p.evaluate(()=>{const ed=$(".skill-note .ProseMirror");ed.focus();const para=ed.lastElementChild;getSelection().collapse(para.firstChild,para.firstChild.length);para.scrollIntoView({block:"center",behavior:"instant"})});await wait(240)
  rec(await p.evaluate(async()=>{
   const ed=$('.skill-note .ProseMirror'),para=ed.lastElementChild;
   getSelection().collapse(para.firstChild,para.firstChild.length);
   const was=para.textContent;
   return measure('longKey',()=>document.execCommand("insertText",false,"Z"),()=>ed.lastElementChild.textContent===was+'Z'&&vis(ed.lastElementChild,false))
  }));
  await settle(1290);
  const leave=await p.evaluate(async()=>{
   const prior={serial,pulls,mats};window.serial=window.pulls=window.mats=0;
   const b=mobile?$('.phone-full .phone-back'):by('.sidebar .side-main',/^Home/);
   if(!mobile&&!window.savedText?.trimEnd().endsWith('Z'))throw Error('no autosave');
   const r=await measure('noteLeave',()=>b.click(),()=>mobile?vis('.phone-skills button'):vis('.home .home-go'));
   return {...r,serial,pulls,mats,prior,len:window.savedText?.length,writes:window.writes}
  });rec(leave);await settle(435)
 }
},{route})
