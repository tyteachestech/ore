// Intercept each write. Model the actual 'had' reply seen on extension (cmd-items.ts:434-437).
const {run,wait,mode,assert}=require('./kit.cjs');
const note=mode==='pending';
run(async p=>{
 const phrase=note?'القصير: لأننا لم نحاول استرجاعه':'out of memory, the memory gets stronger';
 const hit=await p.evaluate(({phrase,note})=>{
   const w=document.createTreeWalker(document.querySelector('.doc'),NodeFilter.SHOW_TEXT);
   for(let n;n=w.nextNode();){
     const off=n.data.indexOf(phrase);if(off<0)continue;
     const r=new Range();r.setStart(n,off+3);r.setEnd(n,off+4);
     const b=r.getBoundingClientRect();
     getSelection().setBaseAndExtent(n,off,n,off+phrase.length);
     n.parentElement.dispatchEvent(new MouseEvent('mouseup',{detail:1,bubbles:true,clientX:b.left,clientY:b.top+4}));
     return {x:b.left+b.width/2,y:b.top+b.height/2};
   }
 },{phrase,note});
 await p.waitForFunction(()=>!!window.candidate);
 await p.locator('.popup').waitFor();await wait(p);
 await p.mouse.click(hit.x,hit.y,{button:'right'});
 await p.getByRole('menuitem',{name:/^Play from here/}).click();
 if(note)await p.evaluate(()=>window.release());
 await wait(p,700);
 const state=await p.evaluate(()=>({before:window.candidate.had.exact,note:window.candidate.had.note,exact:window.candidate.exact,id:window.candidate.id,deletes:window.edits,time:document.querySelector('.player .time')?.textContent}));
 console.log(state);
 assert.ok(phrase.includes(state.before));
 assert.ok(!state.deletes.some(a=>a[1]===state.id&&a.includes('deleted')),'Play requests deletion of the existing highlight');
},{title:note?'بودكاست التعلّم':'Lecture 4',init:p=>p.addInitScript(note=>{
 const api=window.__TAURI_INTERNALS__,base=api.invoke;window.edits=[];
 api.invoke=async(cmd,o)=>{
   if(cmd==='ore'&&o.args[0]==='annotate'){window.edits.push(o.args);return {...window.candidate,status:'deleted'}}
   if(cmd==='ore'&&o.args[0]==='highlight'){
    const exact=o.args.find(s=>s.startsWith('--exact=')).slice(8);
    const had=window.original.annotations.find(a=>exact.includes(a.exact));
    if(!had)throw Error('No overlap');
    const start=window.original.body.indexOf(exact);
    window.candidate={...had,rev:had.rev+1,start,end:start+exact.length,exact,had};
    if(note)await new Promise(res=>window.release=res);
    return window.candidate;
   }
   return base(cmd,o);
 };
},note)});
