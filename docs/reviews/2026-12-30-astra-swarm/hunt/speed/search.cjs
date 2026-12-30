const {run,phone,trial}=require('./lab.cjs'),batch=process.argv.includes('batch');
const route=async p=>{if(phone&&batch) await p.route('**/src/Palette.tsx*',async r=>{
 const res=await r.fetch(),body=await res.text();
 const next=body.replace('const inText =','const [full,setFull]=useState(null); useEffect(()=>{ if(!matches||matches.length<=16)return;const id=requestAnimationFrame(()=>requestAnimationFrame(()=>setFull(matches)));return ()=>cancelAnimationFrame(id)},[matches]); const inText =').replace('inText.flatMap(', '(matches===full?inText:inText.slice(0,16)).flatMap(');
 if(next===body)console.error('no slice');
 await r.fulfill({response:res,body:next})
})};
run(async({fresh,record,wait,settle,dump})=>{
 const setup=async()=>{const {p}=await fresh();await settle(420);
 await p.evaluate(()=>{
  window.readPos=0;const get=Storage.prototype.getItem;
  Storage.prototype.getItem=function(k){if(k.startsWith('ore.pos.'))readPos++;return get.call(this,k)};
  window.btn=rx=>by(mobile?'nav button':'.sidebar .side-main',rx);
  window.insert=(el,str,kind='insertText')=>{el.focus();Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,str);el.dispatchEvent(new InputEvent('input',{inputType:kind,data:str,bubbles:true}))};
  window.hit='[cmdk-item][data-value^="text "]';
  const f=window.setTimeout;window.removed=[];
  window.setTimeout=(cb,ms,...a)=>{
   if(trial&&window.pasting&&ms===window.pasting&&String(cb).includes('search')){removed.push(String(cb).slice(0,120));ms=0}
   return f(cb,ms,...a)
  };
  window.arm=()=>{
   const el=$(mobile?'.phone-sources ul':'main .row');
   let u=el?.[Object.keys(el||{}).find(k=>k.startsWith('__reactFiber$'))];
   for(;u;u=u.return)if(u.type?.compare){
    const d=u.memoizedProps,old=u.type.compare;
    if(mobile&&d.row&&d.lines){u.type.compare=(a,b)=>window.freeze||old(a,b);return 'phone'}
    if(!mobile&&d.deps?.length===14){u.type.compare=(a,b)=>a.deps.every((v,i)=>i===3&&!a.deps[2]&&!b.deps[2]||Object.is(v,b.deps[i]));return 'mac'}
   }
  }
 });
 return p};let p;
 for(let i=0;i<(process.argv.includes("one")?1:5);i++){
  if(!phone||!p)p=await setup();
  const rec=row=>record(row,{i,batch});
  rec(await p.evaluate(()=>measure('sources',()=>btn(mobile?/^Sources/:/^All sources/).click(),()=>vis(mobile?'.phone-sources li button':'main .row'))));
  await settle(300);
  if(trial&&(!phone||i===0))console.log('armed',await p.evaluate(()=>arm()));
  if(!phone){
    rec(await p.evaluate(async()=>{
      const f=$('.filter input');f.focus();readPos=0;
      const n=all('main .row').length;
      return {...await measure('filterKey',()=>insert(f,'a'),()=>f.value==='a'&&all('main .row').length<n),n,b:all('main .row').length,readPos}
    }));await settle(240);
    rec(await p.evaluate(async()=>{
     readPos=0;removed=[];pasting=120;
     const r=await measure('filterPaste',()=>insert($('.filter input'),'durability','insertFromPaste'),()=>vis($('main .snip'),false)&&$('main .snip').textContent.toLowerCase().includes('durability'));pasting=0;
     return {...r,readPos,removed,n:all('main .row').length}
    }));await settle(240);
    await p.evaluate(()=>insert($('.filter input'),''));await settle(200)
  }
  rec(await p.evaluate(async()=>{
   readPos=0;window.freeze=trial;
   const b=btn(/^Search/)||by('.sidebar button',/^Search/);
   if(!b)throw Error('no search button');
   const r=await measure('palette',()=>b.click(),()=>vis('[cmdk-input]')&&document.activeElement===$('[cmdk-input]'));freeze=false;
   return {...r,readPos}
  }));await settle(200);
  rec(await p.evaluate(()=>measure('searchKey',()=>insert($('[cmdk-input]'),'a'),()=>vis(by('[cmdk-item]',/^AI/),false)||vis('[cmdk-item] mark',false))));
  await wait(100);
  rec(await p.evaluate(async()=>{
   removed=[];pasting=150;
   const r=await measure('paste',()=>insert($('[cmdk-input]'),'durability','insertFromPaste'),()=>vis(hit,false)&&$(hit).textContent.toLowerCase().includes('durability'));
   pasting=0;return {...r,removed,n:all(hit).length,visible:all(hit).filter(el=>vis(el,false)).length,top:all(hit).slice(0,16).map(x=>x.dataset.value)}
  }));
  await settle(200);
  if(batch)console.log("complete",await p.evaluate(()=>all(hit).length));
  if(phone)await p.evaluate(()=>$('.palette-close').click());else await p.keyboard.press('Escape');
  await settle(230);
  await p.evaluate(()=>btn(mobile?/^Today/:/^Home/).click());
  await settle(250);
 }
},{route})
