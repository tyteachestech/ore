const {run,phone,trial}=require('./lab.cjs'),N=process.argv.includes('short')?67:800;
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
   let pattern=phone?'read = () => keepUnedited(original, b, markdownOf(e))':'a=()=>aU(l,o,BH(n))';
   const read=phone?'keepUnedited(original, b, markdownOf(e))':'aU(l,o,BH(n))';
   const doc=phone?'e.action(ctx=>ctx.get(editorViewCtx).state.doc)':'n.action(ctx=>ctx.get(jF).state.doc)';
   if(!s.includes(pattern))console.log('missing pull',s.match(/.{0,60}pull\.current.{0,90}/g)?.slice(0,6));
   s=s.replace(pattern,(phone?'read':'a')+'=(()=>{let prev,result;return ()=>{window.pulls++;const doc='+doc+';if(window.trial&&prev===doc)return result;window.serial++;result='+read+';prev=doc;return result}})()');
   await r.fulfill({response:res,body:s})
 })
}
run(async({fresh,record,wait,settle,dump})=>{
 for(let i=0;i<(process.argv.includes('one')?1:N===67?2:5);i++){
 let {p}=await fresh();await settle(240);
 if(phone){await p.evaluate(()=>by('nav button',/^Skills/).click());await settle(260)}
 await p.evaluate(N=>{
  const ar=Array.from;
  Array.from=function(a,...args){if(a?.length===N+1&&a.constructor===Object)window.mats++;return ar.call(this,a,...args)};
 },N);
  const rec=r=>record(r,{i,N});
  await p.evaluate(()=>{window.pulls=window.serial=window.mats=0;localStorage.removeItem('ore.skillnote.scroll.learning');by(mobile?'.phone-skills button':'.sidebar .side-main',/^Learning/).click()});
  await p.locator('.sh-name[data-to="Note"]').click();
  await p.waitForFunction(N=>all('.skill-note .ProseMirror > p').length===N,N);
  await settle(300);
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
   const r=await measure('noteLeave',()=>b.click(),()=>mobile?!$('.phone-skill-note')&&all('.phone-skill .sh-name').some(el=>vis(el)):vis('.home .home-go'));
   return {...r,serial,pulls,mats,prior,len:window.savedText?.length,writes:window.writes}
  });rec(leave);await settle(115)
 }
},{route})
