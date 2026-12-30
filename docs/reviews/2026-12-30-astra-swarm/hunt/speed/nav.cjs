const {run,phone,trial}=require('./lab.cjs');
async function route(p){
 const sub=async(pattern,fn)=>p.route(pattern,async r=>{
  const res=await r.fetch(), body=await res.text(),newBody=fn(body);
  if(body===newBody)console.error('unchanged',r.request().url());
  await r.fulfill({response:res,body:newBody});
 });
 if(!phone){
  await sub('**/assets/index-*.js',s=>s.replace('e.run(\x60opened\x60,n).catch', '(window.trial&&t.status!=="inbox"&&t.opened_at&&Date.now()-Date.parse(t.opened_at)<600000?(window.skips++,Promise.resolve()):e.run(\x60opened\x60,n)).catch'));
 }else{
  await sub('**/src/reader-source.ts*',s=>s.replace(/void io\.run\("opened", id\)/,'void (window.trial&&d.status!=="inbox"&&d.opened_at&&Date.now()-Date.parse(d.opened_at)<600000?(window.skips++,Promise.resolve()):io.run("opened",id))'));
  await sub('**/packages/core/src/catalog.ts*',s=>s.replace(/function sourceCatalog\(lib, unavailable = \[\]\) \{/, 'function sourceCatalog(lib,unavailable=[]){const o=window.oneSkill;if(!o)return actual(lib,unavailable);o.calls++;if(window.trial&&o.result){unavailable.push(...o.err);return o.result}o.scans++;o.err=[];o.result=actual(lib,o.err);unavailable.push(...o.err);return o.result} function actual(lib,unavailable=[]){'));
 }
}
run(async({fresh,record,wait,settle,dump})=>{
 const {p}=await fresh();await settle(360);
 await p.evaluate(()=>{
  window.home=()=>by('.sidebar .side-main',/^Home/);
  window.tab=r=>by('nav button',r);
  window.target=()=>by('.title.home-open',/^Retrieval-augmented/);
  window.skips=0;
  if(!mobile){
   const T=window.__TAURI_INTERNALS__,orig=T.invoke;
   T.invoke=(c,o)=>c==='ore'&&o.args[0]==='notes'&&o.args.includes('--stdin')?Promise.resolve({dir:'',text:JSON.parse(o.stdin)?.text||'',merged:false}):orig(c,o)
  }
 });
 for(let i=-1;i<(process.argv.includes('one')?1:5);i++){
  const rec=r=>i<0?console.log('prime',r.name,r.ms,r.tail,r.skips,r.scans):record(r,{i});
  const more=async(r)=>{await settle(420);rec({...r,...await p.evaluate(()=>({tail:commands.slice(ix).map(c=>c.cmd),skips,scans:window.oneSkill?.scans,catalogCalls:window.oneSkill?.calls}))})};
  if(i>=0){
   if(phone){rec(await p.evaluate(()=>measure('skills',()=>tab(/^Skills/).click(),()=>vis('.phone-skills button'))));await settle(210)}
   await more(await p.evaluate(()=>{
    const b=by(mobile?'.phone-skills button':'.sidebar .side-main',/^Learning/);
    window.ix=commands.length;window.oneSkill={calls:0,scans:0};
    return measure('skill',()=>b.click(),()=>vis('.skill-note .ProseMirror')&&(mobile||$('.desk-cell .t')))
   }));
   const row=await p.evaluate(async()=>{
    window.oneSkill=null;const el=$('.skill-note .ProseMirror');
    el.focus();getSelection().collapse(el.querySelector("p")||el,0);
    const base=el.textContent;
    const r=await measure('noteKey',()=>document.execCommand('insertText',false,'Z'),()=>el.textContent!==base&&el.textContent.includes('Z'));
    document.execCommand("undo");
    return {...r,restored:base===el.textContent}
   });rec(row);await settle(200);
   if(phone){
    await p.evaluate(()=>$('.phone-full .phone-back').click());await settle(450)
   }
   rec(await p.evaluate(()=>measure('home',()=>mobile?tab(/^Today/).click():home().click(),()=>vis('.home .home-go'))));
   await settle(350);
  }
  await more(await p.evaluate(()=>{
   window.ix=commands.length;window.skips=0;
   const b=target();if(!b)throw Error('source missing');
   return measure('article',()=>b.click(),()=>vis('.doc p'))
  }));
  await p.evaluate(()=>mobile?$('.phone-reader .phone-back').click():home().click());await settle(460);
 }
},{route})
